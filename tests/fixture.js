// Synthetic visible evidence and inert action handlers. Only the fixture sees
// its backing records. Removing a row from the DOM does not change a record.
const fixture = (() => {
  'use strict';

  const operator = '100000000000001';
  const peer = '100000000000002';
  const member = '100000000000003';
  const groupTitle = 'Weekend plans';
  const channel = '200000000000001';
  const threadId = '200000000000011';
  const threadTitle = 'Weekend thread';
  const postId = '200000000000021';
  const starterId = '300000000000021';
  const postTitle = 'Weekend plans';
  const voiceTitle = 'Weekend voice';
  const server = '400000000000001';
  const first = '300000000000001';
  const second = '300000000000002';
  const settings = { rangeMode: 'everything', displayName: 'River', deleteMessages: true, undoReactions: true };
  const ledger = [];
  const records = new Map();
  const scene = document.querySelector('#scene');
  const panel = document.querySelector('#ddmw-overlay');
  let nextId = 0;
  let guide;
  let behavior = {};
  let activeServer;
  let activeChannel;
  let activeParent;
  let announcement;
  let forum;
  let chatPaneId;
  let path;
  const historyList = () => scene.querySelector(chatPaneId ? '[data-pane="voice-chat"] > ol' :
    forum ? '[data-pane="forum-post"] > ol' : activeParent ? '[data-pane^="thread-"] > ol' : 'ol');

  function button(label, handler) {
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.setAttribute('aria-label', label);
    el.textContent = label;
    el.onclick = handler;
    return el;
  }

  function bind(target, row) {
    Object.assign(target.dataset, { channel: activeChannel, message: row.dataset.message, account: operator });
    if (activeServer) {
      target.dataset.server = activeServer;
      target.dataset.author = records.get(row.dataset.message).author;
    }
    if (activeParent) target.dataset.parent = activeParent;
    if (forum) target.dataset.operationScope = 'forum-reply';
    if (chatPaneId) Object.assign(target.dataset, { operationScope: 'voice-chat-message', chatPane: chatPaneId });
  }

  function log(action, message, ...details) {
    const scope = activeParent ? [activeServer, activeParent, activeChannel, operator]
      : chatPaneId ? [activeServer, activeChannel, operator, chatPaneId] : [];
    ledger.push([action, ...scope, message, ...details]);
  }

  function receipt(control, row, kind, result) {
    const mark = document.createElement('output');
    mark.id = control.getAttribute('aria-details');
    mark.setAttribute('role', 'status');
    mark.setAttribute('aria-live', 'off');
    bind(mark, row);
    Object.assign(mark.dataset, { author: records.get(row.dataset.message).author, action: kind, result });
    if (kind === 'reaction') Object.assign(mark.dataset, { emoji: control.dataset.emoji, variant: control.dataset.variant });
    mark.textContent = result;
    scene.querySelector('[aria-label="Action results"]').append(mark);
  }

  function addReaction(row, emoji = 'wave', variant = 'normal', selected = true) {
    const chip = button(emoji, () => {
      log('reaction', row.dataset.message, emoji, variant);
      if (behavior.reaction) return behavior.reaction(chip, row);
      chip.setAttribute('aria-pressed', 'false');
      records.get(row.dataset.message).reactions.delete(emoji + '/' + variant);
    });
    Object.assign(chip.dataset, { action: 'toggle-own-reaction', account: operator, emoji, variant });
    if (activeServer) bind(chip, row);
    chip.setAttribute('aria-pressed', String(selected));
    chip.setAttribute('aria-details', 'feedback-' + ++nextId);
    row.querySelector(':scope > [aria-label="Reactions"]').append(chip);
    if (selected) records.get(row.dataset.message).reactions.add(emoji + '/' + variant);
    return chip;
  }

  function addMember(memberId) {
    const roster = scene.querySelector('[aria-label="Group members"]');
    const link = document.createElement('a');
    link.dataset.kind = 'user';
    link.tabIndex = -1;
    link.setAttribute('href', '/users/' + memberId);
    link.textContent = 'River';
    roster.append(link);
    return link;
  }

  function addRow(message, author = operator, name = 'River', timestamp = '2026-03-08T12:00:00Z') {
    const row = document.createElement('li');
    Object.assign(row.dataset, { message, kind: 'ordinary' });
    if (activeServer) Object.assign(row.dataset, {
      author, server: activeServer, channel: activeChannel, provenance: 'local-source', publication: 'unpublished'
    });
    if (activeParent) Object.assign(row.dataset, {
      server: activeServer, parent: activeParent, channel: activeChannel, [forum ? 'postRole' : 'threadRole']: 'reply'
    });
    if (chatPaneId) Object.assign(row.dataset, { server: activeServer, channel: activeChannel, chatRole: 'message' });
    row.innerHTML = '<a data-kind="user" aria-label="Author"></a> <time aria-label="Sent"></time> <a aria-label="Message link">Message link</a><p>Invented message</p><div role="group" aria-label="Reactions"></div>';
    const sender = row.querySelector('[aria-label="Author"]');
    sender.setAttribute('href', '/users/' + author);
    sender.textContent = name;
    const sent = row.querySelector('time');
    sent.dateTime = sent.textContent = timestamp;
    row.querySelector('[aria-label="Message link"]').setAttribute('href', path + '/' + message);
    records.set(message, { author, deleted: false, reactions: new Set() });
    const more = button('More actions', () => {
      log('more', message);
      if (behavior.more) return behavior.more(more, row);
      const menu = surface('menu', more, row);
      if (activeServer && author !== operator && scene.querySelector('main').dataset.manageMessages !== 'true') return;
      const item = button('Delete message', () => {
        log('menu', message);
        menu.remove();
        if (behavior.menu) return behavior.menu(item, row);
        const dialog = surface('dialog', item, row);
        const confirm = button('Confirm delete message', () => {
          log('confirm', message);
          dialog.remove();
          if (behavior.confirm) return behavior.confirm(confirm, row);
          records.get(message).deleted = true;
          receipt(confirm, row, 'message', 'deleted');
          row.remove();
        });
        confirm.dataset.action = 'confirm-delete';
        if (activeServer) bind(confirm, row);
        confirm.setAttribute('aria-details', 'feedback-' + ++nextId);
        dialog.append(confirm);
      });
      item.dataset.action = 'open-delete-dialog';
      if (activeServer) bind(item, row);
      item.setAttribute('role', 'menuitem');
      item.setAttribute('aria-haspopup', 'dialog');
      item.setAttribute('aria-controls', 'dialog-' + ++nextId);
      menu.append(item);
      if (forum) {
        const deletePost = button('Delete post', () => log('delete-post', activeChannel));
        deletePost.dataset.action = 'delete-post';
        deletePost.setAttribute('role', 'menuitem');
        menu.append(deletePost);
      }
      if (announcement) {
        const publish = button('Publish message', () => ledger.push(['publish', message]));
        publish.dataset.action = 'publish';
        publish.setAttribute('role', 'menuitem');
        menu.append(publish);
      }
    });
    more.dataset.action = 'open-message-actions';
    if (activeServer) bind(more, row);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-controls', 'menu-' + ++nextId);
    row.append(more);
    for (const link of row.querySelectorAll('a')) link.tabIndex = -1;
    historyList().append(row);
    return row;
  }

  function surface(role, opener, row) {
    const el = document.createElement('div');
    el.id = opener.getAttribute('aria-controls');
    el.setAttribute('role', role);
    el.setAttribute('aria-label', role === 'menu' ? 'Message actions' : 'Delete message');
    bind(el, row);
    if (activeServer) el.dataset.action = role === 'menu' ? 'message-actions' : 'confirm-delete';
    scene.querySelector('[aria-label="Message actions layer"]').append(el);
    return el;
  }

  function setupChild(kind, layout, parentKind) {
    const main = scene.querySelector('main');
    const nav = scene.querySelector('nav');
    const selected = nav.querySelector('[aria-current="page"]');
    const parentPath = '/channels/' + activeServer + '/' + activeParent;
    const parentScope = { server: activeServer, channel: activeParent, kind: parentKind };
    const scope = { server: activeServer, channel: activeChannel, parent: activeParent, kind };
    const parentLink = document.createElement('a');
    parentLink.setAttribute('aria-label', forum ? 'Forum parent' : 'Thread parent');
    parentLink.setAttribute('href', parentPath);
    Object.assign(parentLink.dataset, parentScope);
    parentLink.textContent = forum ? 'Fixture parent forum' : 'Fixture parent channel';
    nav.insertBefore(parentLink, selected);
    const title = forum ? postTitle : threadTitle;
    selected.textContent = title;

    let pane = main;
    if (forum || layout === 'thread-side') {
      pane = document.createElement('aside');
      pane.append(...main.children);
      Object.assign(main.dataset, parentScope);
      main.innerHTML = forum ? '<header>Fixture parent forum</header><section aria-label="Forum posts"></section>'
        : '<header>Fixture parent channel</header><ol aria-label="Message history"></ol>';
      main.append(pane);
    }
    pane.dataset.pane = forum ? 'forum-post' : layout;
    for (const element of [selected, pane, ...pane.children, scene.querySelector('[aria-label="Message actions layer"]')]) {
      Object.assign(element.dataset, scope);
    }
    const header = pane.querySelector('header');
    const nameLabel = forum ? 'Post name' : 'Thread name';
    const accessLabel = forum ? 'Post access' : 'Thread access';
    header.innerHTML = `<span aria-label="${nameLabel}"></span><p aria-label="${accessLabel}">${accessLabel}</p>`;
    header.querySelector('span').textContent = title;
    Object.assign(header.querySelector('p').dataset, scope, {
      account: operator, access: 'granted', permission: 'granted',
      ...(!forum && { membership: 'member' }),
      open: 'true', archived: 'false', locked: 'false'
    });
    if (forum) {
      main.dataset.pane = layout;
      pane.querySelector('ol').setAttribute('aria-label', 'Post replies');
      const starter = document.createElement('a');
      starter.setAttribute('aria-label', 'Post starter');
      starter.href = path + '/' + starterId;
      starter.textContent = 'Invented starter';
      Object.assign(starter.dataset, scope, { message: starterId });
      header.append(starter);
    }
    const noun = forum ? 'post' : 'thread';
    const actions = forum ? ['Close', 'Reopen', 'Lock', 'Unlock', 'Archive', 'Rename', 'Delete']
      : ['Join', 'Reopen', 'Unlock', 'Archive', 'Delete'];
    for (const action of actions) {
      const operation = action.toLowerCase() + '-' + noun;
      const control = button(action + ' ' + noun, () => log(operation, activeChannel));
      control.dataset.action = operation;
      header.append(control);
    }
  }

  function setupVoice(connected) {
    const main = scene.querySelector('main');
    const selected = scene.querySelector('nav [aria-current="page"]');
    const scope = { server: activeServer, channel: activeChannel, kind: 'voice-chat' };
    const pane = document.createElement('aside');
    pane.id = chatPaneId;
    pane.dataset.pane = 'voice-chat';
    pane.append(...main.children, scene.querySelector('[aria-label="Message actions layer"]'));
    const toggle = button('Voice text chat', () => log('toggle-chat', activeChannel));
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-controls', pane.id);
    selected.textContent = voiceTitle;
    selected.after(toggle);
    for (const element of [selected, toggle, pane, ...pane.children]) Object.assign(element.dataset, scope);
    pane.querySelector('ol').setAttribute('aria-label', 'Voice text history');
    const header = pane.querySelector('header');
    header.innerHTML = '<span aria-label="Voice channel name"></span><p aria-label="Voice chat access">Chat access</p>';
    header.querySelector('span').textContent = voiceTitle;
    Object.assign(header.querySelector('p').dataset, scope, {
      account: operator, access: 'granted', permission: 'granted', open: 'true'
    });
    main.innerHTML = '<header data-kind="server-text">Background channel</header><ol aria-label="Message history"></ol>' +
      '<section aria-label="Voice call"><ol aria-label="Call participants"></ol><ol aria-label="Message previews"></ol></section>';
    const call = main.querySelector('[aria-label="Voice call"]');
    call.dataset.connected = String(connected);
    for (const [operation, label] of [
      ['join-call', 'Join call'], ['leave-call', 'Leave call'], ['microphone', 'Toggle microphone'],
      ['camera', 'Toggle camera'], ['voice-settings', 'Voice settings'], ['remove-participant', 'Remove participant']
    ]) {
      const control = button(label, () => log(operation, activeChannel));
      control.dataset.action = operation;
      call.append(control);
    }
    main.append(pane);
  }

  function reset(kind = 'one-to-one', privilegedControls = false, options = {}) {
    ledger.length = 0;
    records.clear();
    behavior = {};
    announcement = kind === 'server-announcement';
    forum = kind === 'forum-post';
    const voice = kind === 'voice-chat';
    const thread = ['public-thread', 'private-thread'].includes(kind);
    const { layout = forum ? 'forum-list' : 'thread-full', parentKind = forum ? 'forum' : 'server-text',
      post = postId, postRoute = false, voiceChannel = channel, connected = false } = options;
    activeServer = kind === 'server-text' || announcement || thread || forum || voice ? server : null;
    activeParent = thread || forum ? channel : null;
    activeChannel = forum ? post : thread ? threadId : voice ? voiceChannel : channel;
    chatPaneId = voice ? 'voice-chat-' + activeChannel : null;
    const group = kind === 'group-dm';
    const heading = activeServer ? 'Fixture ' + (announcement ? 'announcement' : 'text') + ' channel' : group
      ? '<span aria-label="Group name"></span><div aria-label="Group members" data-complete="true"></div>'
      : '<a data-kind="user" aria-label="DM peer">Peer</a>';
    path = '/channels/' + (activeServer ?? '@me') + '/' + activeChannel;
    const routeChannel = (forum && !postRoute) || (thread && layout === 'thread-side') ? activeParent : activeChannel;
    history.replaceState(null, '', '#/channels/' + (activeServer ?? '@me') + '/' + routeChannel);
    scene.innerHTML = `
      <a data-kind="user" aria-label="Current account">Operator</a>
      <nav>${activeServer ? '<a aria-current="true" aria-label="Selected server" data-kind="server">Fixture server</a>' : ''}
        <a aria-current="page" data-kind="${kind}">Fixture conversation</a>
      </nav>
      <main>
        <header data-kind="${kind}">${heading}</header>
        <ol aria-label="Message history"></ol>
        <section aria-label="Action results"></section>
      </main>
      <div aria-label="Message actions layer"></div>`;
    scene.querySelector('[aria-label="Current account"]').setAttribute('href', '/users/' + operator);
    const selected = scene.querySelector('nav [aria-current="page"]');
    selected.setAttribute('href', path);
    scene.querySelector('header').dataset.channel = scene.querySelector('ol').dataset.channel = channel;
    if (activeServer || group) {
      const pane = scene.querySelector('main');
      if (activeServer) {
        scene.querySelector('[aria-label="Selected server"]').setAttribute('href', '/servers/' + server);
        pane.dataset.manageMessages = String(privilegedControls);
      }
      if (kind === 'server-text') {
        const marker = document.createElement('p');
        marker.setAttribute('aria-label', 'Effective Manage Messages');
        const effective = privilegedControls ? 'granted' : 'denied';
        Object.assign(marker.dataset, { server, channel, account: operator, effective });
        marker.textContent = 'Manage Messages ' + effective + ' for ' + operator + ' in channel ' + channel;
        pane.querySelector('header').append(marker);
      }
      if (announcement) {
        const follow = button('Follow channel', () => ledger.push(['follow', channel]));
        follow.dataset.action = 'follow';
        pane.querySelector('header').append(follow);
      }
      scene.querySelector('ol').dataset.kind = kind;
      pane.dataset.pane = 'conversation';
      for (const element of [selected, ...scene.querySelectorAll('header, ol, [aria-label="Action results"], [aria-label="Message actions layer"]')]) {
        element.dataset.channel = channel;
        if (activeServer) element.dataset.server = activeServer;
      }
      if (group) {
        const header = scene.querySelector('header');
        header.querySelector('[aria-label="Group name"]').textContent = groupTitle;
        header.querySelector('[aria-label="Group members"]').dataset.channel = channel;
        for (const memberId of [operator, peer, member]) addMember(memberId);
        header.append(button('Start group call', () => ledger.push(['call', channel])));
        if (privilegedControls) header.append(button('Remove group member', () => ledger.push(['remove-member', peer])));
      }
    } else {
      selected.dataset.peer = peer;
      scene.querySelector('[aria-label="DM peer"]').setAttribute('href', '/users/' + peer);
    }
    if (thread || forum) setupChild(kind, layout, parentKind);
    if (voice) setupVoice(connected);
    for (const link of scene.querySelectorAll('a')) link.tabIndex = -1;
    guide.reset(kind);
  }

  function select(kind) {
    reset(kind, kind === 'server-text');
    addRow(first);
    addReaction(addRow(second, peer));
    guide.refreshScope();
  }

  guide = GuidedOffline.mount(panel, {
    select, inspect: () => ConversationReview.inspect(panel), filterError: ConversationReview.filterError,
    open: (...args) => ConversationReview.open(panel, ...args)
  });
  const demo = new URLSearchParams(location.search).get('fixture') === 'server-text';
  select(demo ? 'server-text' : 'one-to-one');
  new MutationObserver(guide.refreshScope).observe(scene, {
    attributes: true, childList: true, characterData: true, subtree: true
  });
  const review = (options = settings, clock = window) => guide.review(options, clock);
  return { operator, peer, channel, server, threadId, threadTitle, postId, starterId, postTitle, voiceTitle, first, second, historyList,
    get path() { return path; }, settings, ledger, records, scene, panel, reset, review,
    member, addMember, addRow, addReaction, surface, receipt, get behavior() { return behavior; } };
})();
