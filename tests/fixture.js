// Synthetic visible evidence and inert action handlers. Only the fixture sees
// its backing records. Removing a row from the DOM does not change a record.
const fixture = (() => {
  'use strict';

  const operator = '100000000000001';
  const peer = '100000000000002';
  const channel = '200000000000001';
  const first = '300000000000001';
  const second = '300000000000002';
  const path = '/channels/@me/' + channel;
  const settings = { rangeMode: 'everything', displayName: 'River', deleteMessages: true, undoReactions: true };
  const ledger = [];
  const records = new Map();
  const scene = document.querySelector('#scene');
  const panel = document.querySelector('#ddmw-overlay');
  let nextId = 0;
  let run;
  let behavior = {};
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
    row.querySelector('[aria-label="Reactions"]').append(chip);
    if (selected) records.get(row.dataset.message).reactions.add(emoji + '/' + variant);
    return chip;
  }

  function addRow(message, author = operator, name = 'River', timestamp = '2026-03-08T12:00:00Z') {
    const row = document.createElement('li');
    Object.assign(row.dataset, { message, kind: 'ordinary' });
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
        confirm.setAttribute('aria-details', 'feedback-' + ++nextId);
        dialog.append(confirm);
      });
      item.setAttribute('role', 'menuitem');
      item.setAttribute('aria-haspopup', 'dialog');
      item.setAttribute('aria-controls', 'dialog-' + ++nextId);
      menu.append(item);
    });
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

  function reset() {
    run?.stop();
    ledger.length = 0;
    records.clear();
    behavior = {};
    history.replaceState(null, '', '#' + path);
    scene.innerHTML = `
      <a data-kind="user" aria-label="Current account">Operator</a>
      <nav><a aria-current="page" data-kind="one-to-one">Fixture DM</a></nav>
      <main>
        <header data-kind="one-to-one"><a data-kind="user" aria-label="DM peer">Peer</a></header>
        <ol aria-label="Message history"></ol>
        <section aria-label="Action results"></section>
      </main>
      <div aria-label="Message actions layer"></div>`;
    scene.querySelector('[aria-label="Current account"]').setAttribute('href', '/users/' + operator);
    scene.querySelector('nav a').setAttribute('href', path);
    scene.querySelector('nav a').dataset.peer = peer;
    scene.querySelector('header').dataset.channel = scene.querySelector('ol').dataset.channel = channel;
    scene.querySelector('[aria-label="DM peer"]').setAttribute('href', '/users/' + peer);
  }

  function review(options = settings, clock = window) {
    run = DmReview.open(panel, options, render, clock);
    get('irreversible').checked = get('dm').checked = false;
    get('typed').value = '';
    get('plan').textContent = run ? [
      'Fixture DM ' + run.conversation.channel,
      'Peer ' + run.conversation.peer + ' · operator ' + run.conversation.operator,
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
      get('irreversible').checked && get('dm').checked && get('typed').value === 'DELETE');
  }

  function reviewForm() {
    return review({
      displayName: get('name').value, deleteMessages: get('messages').checked, undoReactions: get('reactions').checked,
      rangeMode: get('all').checked ? 'everything' : 'date', fromDate: get('from').value, toDate: get('to').value
    });
  }

  for (const id of ['irreversible', 'dm', 'typed']) get(id).oninput = render;
  for (const id of ['name', 'messages', 'reactions', 'all', 'from', 'to']) get(id).oninput = () => run?.stop('Filters changed. Review again.');
  for (const id of ['pause', 'resume', 'skip', 'stop']) get(id).onclick = () => run?.[id]();
  get('review').onclick = reviewForm;
  get('confirm').onclick = () => run?.confirm(get('irreversible').checked, get('dm').checked, get('typed').value);
  get('close').onclick = () => { run?.stop('Closed'); panel.remove(); };

  reset();
  addRow(first);
  addReaction(addRow(second, peer));
  reviewForm();
  return { operator, peer, channel, first, second, path, settings, ledger, records, scene, panel, reset, review,
    addRow, addReaction, surface, receipt, get behavior() { return behavior; } };
})();
