// Synthetic visible evidence and inert action handlers. Only the fixture sees
// its backing records. Removing a row from the DOM does not change a record.
const fixture = (() => {
  'use strict';

  const operator = '100000000000001';
  const peer = '100000000000002';
  const member = '100000000000003';
  const groupTitle = 'Weekend plans';
  const channel = '200000000000001';
  const server = '400000000000001';
  const first = '300000000000001';
  const second = '300000000000002';
  const settings = { rangeMode: 'everything', displayName: 'River', deleteMessages: true, undoReactions: true };
  const ledger = [];
  const records = new Map();
  const scene = document.querySelector('#scene');
  const panel = document.querySelector('#ddmw-overlay');
  let nextId = 0;
  let run;
  let behavior = {};
  let activeServer;
  let announcement;
  let path;
  const get = id => document.getElementById(id);

  function button(label, handler) {
    const el = document.createElement('button');
    el.type = 'button';
    el.setAttribute('aria-label', label);
    el.textContent = label;
    el.onclick = handler;
    return el;
  }

  function bind(target, row) {
    Object.assign(target.dataset, { channel, message: row.dataset.message, account: operator });
    if (activeServer) target.dataset.server = activeServer;
  }

  function receipt(control, row, kind, result) {
    const mark = document.createElement('output');
    mark.id = control.getAttribute('aria-details');
    mark.setAttribute('role', 'status');
    bind(mark, row);
    Object.assign(mark.dataset, { author: records.get(row.dataset.message).author, action: kind, result });
    if (kind === 'reaction') Object.assign(mark.dataset, { emoji: control.dataset.emoji, variant: control.dataset.variant });
    mark.textContent = result;
    scene.querySelector('[aria-label="Action results"]').append(mark);
  }

  function addReaction(row, emoji = 'wave', variant = 'normal', selected = true) {
    const chip = button(emoji, () => {
      ledger.push(['reaction', row.dataset.message, emoji, variant]);
      if (behavior.reaction) return behavior.reaction(chip, row);
      chip.setAttribute('aria-pressed', 'false');
      records.get(row.dataset.message).reactions.delete(emoji + '/' + variant);
    });
    Object.assign(chip.dataset, { action: 'toggle-own-reaction', account: operator, emoji, variant });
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
    link.setAttribute('href', '/users/' + memberId);
    link.textContent = 'River';
    roster.append(link);
    return link;
  }

  function addRow(message, author = operator, name = 'River', timestamp = '2026-03-08T12:00:00Z') {
    const row = document.createElement('li');
    Object.assign(row.dataset, { message, kind: 'ordinary' });
    if (activeServer) Object.assign(row.dataset, { provenance: 'local-source', publication: 'unpublished' });
    row.innerHTML = '<a data-kind="user" aria-label="Author"></a> <time aria-label="Sent"></time> <a aria-label="Message link">Message link</a><p>Invented message</p><div role="group" aria-label="Reactions"></div>';
    const sender = row.querySelector('[aria-label="Author"]');
    sender.setAttribute('href', '/users/' + author);
    sender.textContent = name;
    const sent = row.querySelector('time');
    sent.dateTime = sent.textContent = timestamp;
    row.querySelector('[aria-label="Message link"]').setAttribute('href', path + '/' + message);
    records.set(message, { author, deleted: false, reactions: new Set() });
    const more = button('More actions', () => {
      ledger.push(['more', message]);
      if (behavior.more) return behavior.more(more, row);
      const menu = surface('menu', more, row);
      if (activeServer && author !== operator && scene.querySelector('main').dataset.manageMessages !== 'true') return;
      const item = button('Delete message', () => {
        ledger.push(['menu', message]);
        menu.remove();
        if (behavior.menu) return behavior.menu(item, row);
        const dialog = surface('dialog', item, row);
        const confirm = button('Confirm delete message', () => {
          ledger.push(['confirm', message]);
          dialog.remove();
          if (behavior.confirm) return behavior.confirm(confirm, row);
          records.get(message).deleted = true;
          receipt(confirm, row, 'message', 'deleted');
          row.remove();
        });
        confirm.dataset.action = 'confirm-delete';
        confirm.setAttribute('aria-details', 'feedback-' + ++nextId);
        dialog.append(confirm);
      });
      item.dataset.action = 'open-delete-dialog';
      item.setAttribute('role', 'menuitem');
      item.setAttribute('aria-haspopup', 'dialog');
      item.setAttribute('aria-controls', 'dialog-' + ++nextId);
      menu.append(item);
      if (announcement) {
        const publish = button('Publish message', () => ledger.push(['publish', message]));
        publish.dataset.action = 'publish';
        publish.setAttribute('role', 'menuitem');
        menu.append(publish);
      }
    });
    more.dataset.action = 'open-message-actions';
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-controls', 'menu-' + ++nextId);
    row.append(more);
    scene.querySelector('ol').append(row);
    return row;
  }

  function surface(role, opener, row) {
    const el = document.createElement('div');
    el.id = opener.getAttribute('aria-controls');
    el.setAttribute('role', role);
    el.setAttribute('aria-label', role === 'menu' ? 'Message actions' : 'Delete message');
    bind(el, row);
    scene.querySelector('[aria-label="Message actions layer"]').append(el);
    return el;
  }

  function reset(kind = 'one-to-one', privilegedControls = false) {
    run?.stop();
    ledger.length = 0;
    records.clear();
    behavior = {};
    announcement = kind === 'server-announcement';
    activeServer = kind === 'server-text' || announcement ? server : null;
    const group = kind === 'group-dm';
    const heading = activeServer ? 'Fixture ' + (announcement ? 'announcement' : 'text') + ' channel' : group
      ? '<span aria-label="Group name"></span><div aria-label="Group members" data-complete="true"></div>'
      : '<a data-kind="user" aria-label="DM peer">Peer</a>';
    path = '/channels/' + (activeServer ?? '@me') + '/' + channel;
    history.replaceState(null, '', '#' + path);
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
  }

  function review(options = settings, clock = window) {
    run = ConversationReview.open(panel, options, render, clock);
    get('irreversible').checked = get('selected-conversation').checked = false;
    get('typed').value = '';
    const channelType = run?.conversation.kind === 'server-announcement' ? 'announcement' : 'text';
    get('conversation-ack').textContent = run?.conversation.server
      ? 'I confirm this is the selected server ' + channelType + ' channel.'
      : run?.conversation.kind === 'group-dm'
        ? 'I confirm this is the selected group DM.'
        : 'I confirm this is a one-on-one DM.';
    const conversation = run?.conversation;
    get('plan').textContent = run ? [
      conversation.server ? 'Fixture server ' + conversation.server + ' · ' + channelType + ' channel ' + conversation.channel
        : conversation.kind === 'group-dm' ? 'Fixture group DM ' + conversation.channel + ' · ' + conversation.title +
          ' · members ' + conversation.members.join(', ')
        : 'Fixture DM ' + conversation.channel + ' · peer ' + conversation.peer,
      'Operator ' + conversation.operator,
      'Display name ' + options.displayName,
      options.rangeMode === 'date' ? options.fromDate + ' through ' + options.toDate : 'All loaded dates',
      run.targets.filter(t => t.kind === 'message').length + ' messages · ' +
        run.targets.filter(t => t.kind === 'reaction').length + ' standalone reactions',
      ...run.targets.map(t => [t.kind, t.message, t.name, t.author, new Date(t.time).toLocaleString(), t.emoji, t.variant]
        .filter(Boolean).join(' '))
    ].join('\n') : 'Context or filters could not be verified.';
    render();
    return run;
  }

  function render() {
    if (!panel.isConnected) return;
    const state = run?.state;
    get('pause').disabled = state?.mode !== 'running';
    get('resume').disabled = !state?.canResume;
    get('skip').disabled = !state?.canSkip;
    get('stop').disabled = !state || ['stopped', 'complete'].includes(state.mode);
    const counts = ['confirmed', 'skipped', 'failed', 'pending', 'unknown'].map(
      label => label + ' ' + (state?.outcomes.filter(s => s === label).length || 0));
    get('progress').textContent = state ? [state.mode, state.reason, ...counts].filter(Boolean).join(' · ') : '';
    get('confirm').disabled = !(state?.mode === 'review' && run.targets.length &&
      get('irreversible').checked && get('selected-conversation').checked && get('typed').value === 'DELETE');
  }

  function reviewForm() {
    return review({
      displayName: get('name').value, deleteMessages: get('messages').checked, undoReactions: get('reactions').checked,
      rangeMode: get('all').checked ? 'everything' : 'date', fromDate: get('from').value, toDate: get('to').value
    });
  }

  for (const id of ['irreversible', 'selected-conversation', 'typed']) get(id).oninput = render;
  for (const id of ['name', 'messages', 'reactions', 'all', 'from', 'to']) get(id).oninput = () => run?.stop('Filters changed. Review again.');
  for (const id of ['pause', 'resume', 'skip', 'stop']) get(id).onclick = () => run?.[id]();
  get('review').onclick = reviewForm;
  get('confirm').onclick = () => run?.confirm(get('irreversible').checked, get('selected-conversation').checked, get('typed').value);
  get('close').onclick = () => { run?.stop('Closed'); panel.remove(); };

  reset();
  addRow(first);
  addReaction(addRow(second, peer));
  reviewForm();
  return { operator, peer, channel, server, first, second, get path() { return path; }, settings, ledger, records, scene, panel, reset, review,
    member, addMember, addRow, addReaction, surface, receipt, get behavior() { return behavior; } };
})();
