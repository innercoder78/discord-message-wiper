// Evaluated inside the inert fixture page by run.py.
(async () => {
  'use strict';
  const f = fixture;
  const results = [];
  let clock;
  let run;

  class ManualClock {
    constructor() { this.waiting = new Map(); this.cancelled = []; this.sequence = 0; this.time = 0; }

    now() { return this.time; }

    setTimeout(callback, delay) {
      const id = ++this.sequence;
      this.waiting.set(id, { callback, delay });
      return id;
    }

    clearTimeout(id) {
      if (this.waiting.has(id)) this.cancelled.push(this.waiting.get(id).callback);
      this.waiting.delete(id);
    }

    step() {
      equal(this.waiting.size, 1);
      const [id, task] = this.waiting.entries().next().value;
      this.waiting.delete(id);
      this.time += task.delay;
      task.callback();
    }

    drain() {
      for (let i = 0; this.waiting.size && i < 200; i++) this.step();
      equal(this.waiting.size, 0);
    }

    fireCancelled() {
      for (const callback of this.cancelled.splice(0)) callback();
    }
  }

  function equal(actual, expected) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw Error('Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
    }
  }

  async function test(label, body) {
    try {
      f.reset();
      clock = new ManualClock();
      await body();
      results.push([label, null]);
    } catch (e) {
      results.push([label, String(e.stack || e)]);
    }
  }

  function review(settings = f.settings) {
    run = f.review(settings, clock);
    return run;
  }

  function confirm() { equal(run.confirm(true, true, 'DELETE'), true); }

  function stage(phase, kind = 'message') {
    const row = f.addRow(f.first, kind === 'message' ? f.operator : f.peer);
    if (kind === 'reaction') f.addReaction(row);
    review();
    confirm();
    while (run.state.phase !== phase && run.state.mode === 'running') clock.step();
    equal([run.state.mode, run.state.phase], ['running', phase]);
    return row;
  }

  function states(mode, ...outcomes) {
    const state = run.state;
    // Legacy pending assertions also describe the untouched tail after a halt.
    const expected = outcomes.map(outcome => outcome === 'blocked' || outcome === 'pending'
      ? (state.terminal ? 'unattempted' : 'pending') : outcome);
    equal([state.mode, ...state.outcomes], [mode, ...expected]);
    if (outcomes.includes('blocked')) equal([state.canResume, Boolean(state.items[state.index].reason)], [true, true]);
  }
  function clicks() { return f.ledger.map(event => event[0]); }
  function targets() { return run.targets.map(t => [t.message, t.kind, t.emoji || '', t.variant || '']); }

  await test('research 1 · fresh guild route', () => {
    history.replaceState(null, '', '#/channels/400000000000001/' + f.channel);
    equal(review(), null);
  });
  await test('research 2 · group DM with a one-on-one route', () => {
    f.scene.querySelector('header').dataset.kind = 'group';
    equal(review(), null);
  });
  await test('research 3 · duplicate names without independent account evidence', () => {
    f.addRow(f.first);
    f.addRow(f.second, f.peer);
    f.scene.querySelector('[aria-label="Current account"]').removeAttribute('href');
    equal(review(), null);
  });
  await test('research 4 · guild navigation and list replacement expire the review', () => {
    f.addRow(f.first);
    review();
    history.replaceState(null, '', '#/channels/400000000000001/' + f.channel);
    const root = f.scene.querySelector('ol');
    root.replaceWith(root.cloneNode());
    f.addRow(f.second);
    equal(run.confirm(true, true, 'DELETE'), false);
    states('stopped', 'pending');
    equal(run.targets[0].message, f.first);
  });
  await test('research 5 · unrelated pressed button cannot unload host or count as a reaction', () => {
    const row = f.addRow(f.first, f.peer);
    const pressed = document.createElement('button');
    pressed.setAttribute('aria-pressed', 'true');
    pressed.setAttribute('aria-label', 'Pinned');
    pressed.onclick = () => { f.ledger.push(['pinned']); row.remove(); };
    row.append(pressed);
    review();
    equal(targets(), []);
    equal(run.confirm(true, true, 'DELETE'), false);
    equal([clicks(), row.isConnected], [[], true]);
  });
  await test('research 6 · Stop during deliberate delay', () => {
    stage('delay');
    const delay = [...clock.waiting.values()][0].delay;
    equal(delay >= 1000 && delay <= 2000, true);
    run.stop();
    clock.fireCancelled();
    states('stopped', 'pending');
    equal(clicks(), []);
  });
  await test('research 7 · pre-existing menu and dialog receive zero clicks', () => {
    const row = stage('delay');
    for (const role of ['menu', 'dialog']) {
      const el = f.surface(role, row.querySelector('[aria-haspopup]'), row);
      el.innerHTML = '<button>Delete</button>';
      el.onclick = () => f.ledger.push(['unrelated']);
    }
    clock.drain();
    states('stalled', 'blocked');
    equal(clicks(), []);
  });
  await test('research 8 · final missing dialog stalls and retries observation only', () => {
    f.behavior.menu = () => {};
    stage('dialog');
    clock.drain();
    states('stalled', 'blocked');
    run.resume();
    clock.drain();
    states('stalled', 'blocked');
    equal(clicks(), ['more', 'menu']);
    run.skip();
    states('complete', 'skipped');
  });

  await test('same name and moderator controls never establish ownership', () => {
    f.scene.querySelector('main').dataset.manageMessages = 'true';
    f.addReaction(f.addRow(f.first)); // Included in message deletion, never separately.
    f.addReaction(f.addRow(f.second, f.peer)); // Same name and same Delete control.
    review();
    equal(targets(), [[f.first, 'message', '', ''], [f.second, 'reaction', 'wave', 'normal']]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [['more', f.first], ['menu', f.first], ['confirm', f.first], ['reaction', f.second, 'wave', 'normal']]);
    equal(f.records.get(f.second).deleted, false);
  });

  await test('reaction on retained operator message · reordered variants', () => {
    const row = f.addRow(f.first);
    const first = f.addReaction(row);
    f.addReaction(row, 'sparkle', 'super');
    review({ ...f.settings, deleteMessages: false });
    first.parentElement.append(first);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [['reaction', f.first, 'wave', 'normal'], ['reaction', f.first, 'sparkle', 'super']]);
  });

  await test('reaction eligibility rejects duplicate, disabled, wrong-account and count-only controls', () => {
    const row = f.addRow(f.first, f.peer);
    f.addReaction(row);
    f.addReaction(row);
    f.addReaction(row, 'x').disabled = true;
    f.addReaction(row, 'y').dataset.account = f.peer;
    f.addReaction(row, 'z', 'normal', false);
    f.addReaction(row, 'hidden').hidden = true;
    f.addReaction(row, 'count').removeAttribute('aria-pressed');
    review();
    equal(targets(), []);
  });

  await test('replies, grouped rows, system events and other panes', () => {
    const original = f.addRow(f.first);
    const grouped = f.addRow(f.second);
    const quote = document.createElement('blockquote');
    quote.append(grouped.querySelector('[aria-label="Author"]'), grouped.querySelector('time'));
    grouped.prepend(quote);
    const reply = f.addRow('300000000000003', f.peer);
    reply.prepend(original.cloneNode(true));
    const system = f.addRow('300000000000004');
    system.dataset.kind = 'call';
    const outside = f.addRow('300000000000005');
    f.scene.append(outside);
    review();
    equal(targets(), [[f.first, 'message', '', '']]);
    original.remove();
    review();
    equal(targets(), []);
  });

  await test('different row with same count cannot enter the frozen review', () => {
    const row = f.addRow(f.first);
    review();
    row.remove();
    f.addRow(f.second);
    confirm();
    clock.drain();
    states('stalled', 'blocked');
    equal(clicks(), []);
    equal(targets(), [[f.first, 'message', '', '']]);
  });

  for (const [label, mutate] of [
    ['unloaded row', row => row.remove()],
    ['replacement row with identical attributes', row => row.replaceWith(row.cloneNode(true))],
    ['recycled row id', row => { row.dataset.message = f.second; }],
    ['different permalink', row => row.querySelector('[aria-label="Message link"]').setAttribute('href', f.path + '/' + f.second)],
    ['different author', row => row.querySelector('[aria-label="Author"]').setAttribute('href', '/users/' + f.peer)],
    ['webhook identity', row => { row.querySelector('[aria-label="Author"]').dataset.kind = 'webhook'; }],
    ['invalid sent date', row => { row.querySelector('time').dateTime = '2026-02-30T12:00:00Z'; }],
    ['changed display name', row => { row.querySelector('[aria-label="Author"]').textContent = 'Changed'; }],
    ['changed sent time', row => { row.querySelector('time').dateTime = '2026-03-09T12:00:00Z'; }],
    ['duplicate row', row => row.after(row.cloneNode(true))]
  ]) {
    await test('before final click · ' + label, () => {
      const row = stage('dialog');
      mutate(row);
      clock.drain();
      states('stalled', 'blocked');
      equal(clicks(), ['more', 'menu']);
    });
  }

  for (const phase of ['delay', 'hover', 'menu', 'dialog', 'outcome']) {
    for (const command of ['resume', 'skip', 'stop', 'restart', 'close', 'navigate', 'replace', 'account']) {
      await test(phase + ' · ' + command, async () => {
        stage(phase);
        const before = [...f.ledger];
        const committed = phase === 'outcome';
        if (command === 'resume' || command === 'skip' || command === 'stop') {
          run.pause();
          clock.fireCancelled();
          equal(f.ledger, before);
          states('paused', 'pending');
          run[command]();
          clock.fireCancelled();
          clock.drain();
          if (command === 'resume') {
            states('complete', 'confirmed');
            equal(clicks(), ['more', 'menu', 'confirm']);
          } else if (command === 'skip') {
            if (committed) {
              states('paused', 'pending');
              run.resume();
              clock.drain();
              states('complete', 'confirmed');
            } else {
              run.skip();
              states('complete', 'skipped');
            }
            equal(f.ledger, before);
          } else {
            states('stopped', committed ? 'unknown' : 'pending');
            equal(f.ledger, before);
          }
          return;
        }
        if (command === 'restart') f.review(f.settings, clock);
        if (command === 'close') { f.panel.remove(); document.body.append(f.panel); }
        if (command === 'navigate') {
          history.replaceState(null, '', '#/channels/@me/200000000000002');
          history.replaceState(null, '', '#' + f.path);
        }
        if (command === 'replace') {
          const root = f.scene.querySelector('ol');
          const parent = root.parentElement;
          root.remove();
          parent.append(root);
        }
        if (command === 'account') {
          const account = f.scene.querySelector('[aria-label="Current account"]');
          account.href = '/users/' + f.peer;
          account.href = '/users/' + f.operator;
        }
        await Promise.resolve();
        clock.fireCancelled();
        clock.drain();
        states('stopped', committed ? 'unknown' : 'pending');
        equal(f.ledger, before);
      });
    }
  }

  for (const phase of ['delay', 'outcome']) {
    for (const command of ['resume', 'skip', 'stop']) {
      await test('reaction ' + phase + ' · ' + command, () => {
        stage(phase, 'reaction');
        const before = clicks();
        run.pause();
        clock.fireCancelled();
        equal(clicks(), before);
        run[command]();
        clock.drain();
        if (command === 'resume') {
          states('complete', 'confirmed');
          equal(clicks(), ['reaction']);
        } else {
          equal(clicks(), before);
          if (command === 'stop') states('stopped', phase === 'delay' ? 'pending' : 'unknown');
          else if (phase === 'delay') states('complete', 'skipped');
          else states('paused', 'pending');
        }
      });
    }
  }

  for (const role of ['menu', 'dialog']) {
    for (const defect of ['other message', 'wrong id', 'duplicate surface', 'old hidden surface', 'disabled button', 'replaced surface', 'wrong layer']) {
      await test(role + ' · ' + defect, () => {
        const row = stage(role === 'menu' ? 'hover' : 'menu');
        const opener = role === 'menu' ? row.querySelector('[aria-haspopup]') : f.scene.querySelector('[role="menuitem"]');
        if (defect === 'old hidden surface') {
          const stale = f.surface(role, opener, row);
          stale.hidden = true;
        } else {
          clock.step();
          const surface = f.scene.querySelector('[role="' + role + '"]');
          if (defect === 'other message') surface.dataset.message = f.second;
          if (defect === 'wrong id') surface.id += '-unrelated';
          if (defect === 'duplicate surface') surface.after(surface.cloneNode(true));
          if (defect === 'replaced surface') surface.replaceWith(surface.cloneNode(true));
          if (defect === 'wrong layer') row.append(surface);
          if (defect === 'disabled button') surface.querySelector('button').disabled = true;
        }
        clock.drain();
        states('stalled', 'blocked');
        equal(clicks().includes('confirm'), false);
        if (role === 'menu') equal(clicks().includes('menu'), false);
      });
    }
  }

  for (const kind of ['message', 'reaction']) {
    await test(kind + ' · disappearance leaves the backing record intact and outcome unknown', () => {
      if (kind === 'message') f.behavior.confirm = (_, row) => row.remove();
      else f.behavior.reaction = chip => chip.remove();
      stage('outcome', kind);
      clock.drain();
      states('stalled', 'unknown');
      const before = [...f.ledger];
      run.resume();
      run.skip();
      clock.drain();
      states('stalled', 'unknown');
      equal(f.ledger, before);
      equal(f.records.get(f.first).deleted, false);
      if (kind === 'reaction') equal(f.records.get(f.first).reactions.size, 1);
    });
  }

  await test('wrong-target success receipt and missing host suspend the queue', () => {
    f.behavior.confirm = (control, row) => {
      f.receipt(control, row, 'message', 'deleted');
      f.scene.querySelector('[role="status"]').dataset.message = f.second;
      row.remove();
    };
    f.addRow(f.first);
    f.addRow(f.second);
    review();
    confirm();
    clock.drain();
    states('stalled', 'unknown', 'pending');
    equal(clicks(), ['more', 'menu', 'confirm']);
  });

  await test('explicit refusal is failed and never replayed', () => {
    f.behavior.confirm = (control, row) => f.receipt(control, row, 'message', 'refused');
    stage('outcome');
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'failed');
    equal(clicks(), ['more', 'menu', 'confirm']);
  });

  await test('known pre-dispatch failure retries the same final item', () => {
    const row = stage('hover');
    const more = row.querySelector('[aria-haspopup]');
    more.disabled = true;
    clock.drain();
    states('stalled', 'blocked');
    more.disabled = false;
    run.resume();
    clock.drain();
    states('complete', 'confirmed');
    equal(clicks(), ['more', 'menu', 'confirm']);
  });

  await test('Skip advances exactly one item, final target still requires confirmation', () => {
    f.addRow(f.first);
    f.addRow(f.second);
    review();
    confirm();
    run.pause();
    run.skip();
    run.skip();
    clock.drain();
    states('complete', 'skipped', 'confirmed');
    equal(f.ledger, [['more', f.second], ['menu', f.second], ['confirm', f.second]]);
  });

  await test('both acknowledgments and exact DELETE required', () => {
    f.addRow(f.first);
    review();
    for (const args of [[false, true, 'DELETE'], [true, false, 'DELETE'], [true, true, ' DELETE']]) {
      equal(run.confirm(...args), false);
    }
    equal(clicks(), []);
    states('review', 'pending');
  });

  await test('local same-day boundaries include both endpoints on DST transition', () => {
    const times = ['2026-03-08T04:59:59.999Z', '2026-03-08T05:00:00.000Z',
      '2026-03-09T03:59:59.999Z', '2026-03-09T04:00:00.000Z'];
    const ids = times.map((_, i) => '30000000000000' + i);
    times.forEach((time, i) => f.addReaction(f.addRow(ids[i], f.peer, 'River', time)));
    const settings = { ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' };
    review(settings);
    equal(run.targets.map(t => t.message), ids.slice(1, 3));
    equal(review({ ...settings, toDate: '2026-03-07' }), null);
    equal(review({ ...settings, fromDate: '2026-02-30' }), null);
  });

  await test('unsupported route suffix, unclassified conversation and competing lists', () => {
    history.replaceState(null, '', '#' + f.path + '/pins');
    equal(review(), null);
    history.replaceState(null, '', '#' + f.path);
    f.scene.querySelector('nav a').removeAttribute('data-kind');
    equal(review(), null);
    f.scene.querySelector('nav a').dataset.kind = 'one-to-one';
    const root = f.scene.querySelector('ol');
    root.after(root.cloneNode());
    equal(review(), null);
  });

  await test('late menu from a stopped review cannot satisfy a restart', () => {
    f.behavior.more = () => {};
    const row = stage('menu');
    run.stop();
    review();
    confirm();
    clock.drain();
    states('stalled', 'blocked');
    f.surface('menu', row.querySelector('[aria-haspopup]'), row);
    run.resume();
    clock.drain();
    equal(clicks(), ['more']);
    states('stalled', 'blocked');
  });

  await test('receipt arriving within the observation window confirms once', () => {
    let acknowledge;
    f.behavior.confirm = (control, row) => {
      row.remove();
      acknowledge = () => {
        f.records.get(f.first).deleted = true;
        f.receipt(control, row, 'message', 'deleted');
      };
    };
    stage('outcome');
    clock.step();
    states('running', 'pending');
    acknowledge();
    clock.drain();
    equal(clicks(), ['more', 'menu', 'confirm']);
    states('complete', 'confirmed');
  });

  for (const change of ['changed emoji', 'replaced chip', 'other account', 'deselected', 'bulk action']) {
    await test('reaction before dispatch · ' + change, () => {
      const row = stage('delay', 'reaction');
      const chip = row.querySelector('[aria-pressed]');
      if (change === 'changed emoji') chip.dataset.emoji = 'different';
      if (change === 'replaced chip') chip.replaceWith(chip.cloneNode(true));
      if (change === 'other account') chip.dataset.account = f.peer;
      if (change === 'deselected') chip.setAttribute('aria-pressed', 'false');
      if (change === 'bulk action') chip.dataset.action = 'remove-all';
      clock.drain();
      states('stalled', 'blocked');
      equal(clicks(), []);
    });
  }

  for (const change of ['chip', 'host', 'replacement']) {
    await test('reaction after dispatch · missing or replaced ' + change, () => {
      f.behavior.reaction = (chip, row) => {
        if (change === 'host') row.remove();
        if (change === 'chip') chip.remove();
        if (change === 'replacement') {
          const copy = chip.cloneNode(true);
          copy.setAttribute('aria-pressed', 'false');
          chip.replaceWith(copy);
        }
      };
      stage('outcome', 'reaction');
      clock.drain();
      states('stalled', 'unknown');
      equal(clicks(), ['reaction']);
    });
  }

  await test('pause from inside commit handler resumes observation only', () => {
    f.behavior.confirm = (control, row) => {
      run.pause();
      row.remove();
      f.records.get(f.first).deleted = true;
      f.receipt(control, row, 'message', 'deleted');
    };
    stage('dialog');
    clock.step();
    states('paused', 'pending');
    clock.drain();
    run.resume();
    clock.drain();
    states('complete', 'confirmed');
    equal(clicks(), ['more', 'menu', 'confirm']);
  });

  function scopedTargets() {
    return run.targets.map(t => [t.server, t.channel, t.operatorId, t.message, t.author, t.name, t.time,
      t.kind, t.emoji || '', t.variant || '']);
  }

  function serverTarget(message, author, name, kind, emoji = '', variant = '', time = '2026-03-08T12:00:00Z') {
    return [f.server, f.channel, f.operator, message, author, name, Date.parse(time), kind, emoji, variant];
  }

  function groupTarget(...args) {
    const target = serverTarget(...args);
    target[0] = null;
    return target;
  }

  function deletionLedger(message) {
    return [['more', message], ['menu', message], ['confirm', message]];
  }

  const otherAuthor = '100000000000003';
  const third = '300000000000003';
  const fourth = '300000000000004';
  const otherServer = '400000000000002';
  const otherChannel = '200000000000002';

  for (const manageMessages of [false, true]) {
    await test('server nicknames and own reactions · Manage Messages ' + manageMessages, () => {
      f.reset('server-text', manageMessages);
      f.addReaction(f.addRow(f.first));
      const other = f.addRow(f.second, f.peer);
      f.addReaction(other);
      f.addReaction(other, 'wave', 'super').dataset.account = f.peer;
      f.addReaction(f.addRow(third, otherAuthor), 'wave', 'super');
      f.addReaction(f.addRow(fourth, f.operator, 'Different nickname'), 'heart');
      review();
      equal(run.conversation, { kind: 'server-text', server: f.server, channel: f.channel, operator: f.operator });
      equal(scopedTargets(), [
        serverTarget(f.first, f.operator, 'River', 'message'),
        serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal'),
        serverTarget(third, otherAuthor, 'River', 'reaction', 'wave', 'super'),
        serverTarget(fourth, f.operator, 'Different nickname', 'reaction', 'heart', 'normal')
      ]);
      confirm();
      clock.drain();
      states('complete', 'confirmed', 'confirmed', 'confirmed', 'confirmed');
      equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal'],
        ['reaction', third, 'wave', 'super'], ['reaction', fourth, 'heart', 'normal']]);
      equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]), [
        [f.first, true, ['wave/normal']], [f.second, false, ['wave/super']], [third, false, []], [fourth, false, []]
      ]);
    });
  }

  for (const [label, mutate] of [
    ['missing selected server', () => f.scene.querySelector('[aria-label="Selected server"]').remove()],
    ['wrong selected server', () => { f.scene.querySelector('[aria-label="Selected server"]').href = '/servers/' + otherServer; }],
    ['ambiguous selected server', () => {
      const serverLink = f.scene.querySelector('[aria-label="Selected server"]');
      serverLink.after(serverLink.cloneNode(true));
    }],
    ['wrong channel navigation evidence', () => { f.scene.querySelector('[aria-current="page"]').dataset.channel = otherChannel; }],
    ['wrong list server', () => { f.scene.querySelector('ol').dataset.server = otherServer; }],
    ['competing message list', () => {
      const root = f.scene.querySelector('ol');
      root.after(root.cloneNode());
    }],
    ['wrong pane', () => { f.scene.querySelector('main').dataset.pane = 'pins'; }],
    ['missing account', () => f.scene.querySelector('[aria-label="Current account"]').remove()],
    ...['announcement', 'thread', 'forum-post', 'voice-chat', 'unknown'].map(kind =>
      [kind, () => {
        for (const el of f.scene.querySelectorAll('[aria-current="page"], main > header, main > ol')) el.dataset.kind = kind;
      }])
  ]) {
    await test('server rejects ' + label, () => {
      f.reset('server-text');
      f.addRow(f.first);
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('server scope excludes competing panes, nested previews and thread starters', () => {
    f.reset('server-text');
    const grouped = f.addRow(f.first);
    grouped.dataset.grouped = 'true';
    const reply = f.addRow(f.second, otherAuthor);
    reply.querySelector('p').remove();
    const media = document.createElement('figure');
    media.textContent = 'Invented attachment';
    const preview = document.createElement('blockquote');
    preview.append(grouped.cloneNode(true));
    reply.prepend(preview, media);
    f.addReaction(reply, 'heart');
    const unrelated = document.createElement('button');
    unrelated.setAttribute('aria-pressed', 'true');
    unrelated.textContent = 'Pin';
    unrelated.onclick = () => f.ledger.push(['pin', f.second]);
    reply.append(unrelated);
    const starter = f.addRow(third);
    starter.dataset.kind = 'thread-starter';
    f.addReaction(starter);
    const orphan = f.addRow(fourth);
    orphan.dataset.grouped = 'true';
    orphan.querySelector('[aria-label="Author"]').remove();
    f.addReaction(orphan);
    for (const pane of ['Thread pane', 'Search results', 'Pins']) {
      const outside = document.createElement('ol');
      outside.setAttribute('aria-label', pane);
      outside.append(grouped.cloneNode(true), reply.cloneNode(true));
      f.scene.append(outside);
    }
    review();
    equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message'),
      serverTarget(f.second, otherAuthor, 'River', 'reaction', 'heart', 'normal')]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'heart', 'normal']]);
    equal([starter.isConnected, orphan.isConnected, f.records.get(third).deleted, [...f.records.get(third).reactions]],
      [true, true, false, ['wave/normal']]);
  });

  await test('server local date filter and frozen review exclude newly loaded and foreign rows', () => {
    f.reset('server-text');
    const sent = '2026-03-08T05:00:00Z';
    f.addRow(f.first, f.operator, 'River', sent);
    f.addRow(f.second, f.operator, 'River', '2026-03-08T04:59:59.999Z');
    const foreign = f.addRow(third);
    foreign.querySelector('[aria-label="Message link"]').href = '/channels/' + otherServer + '/' + f.channel + '/' + third;
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    f.addRow(fourth);
    equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message', '', '', sent)]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, deletionLedger(f.first));
  });

  for (const [change, mutate] of [
    ['server navigation', () => history.replaceState(null, '', '#/channels/' + otherServer + '/' + f.channel)],
    ['channel navigation', () => history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel)],
    ['account switch', () => { f.scene.querySelector('[aria-label="Current account"]').href = '/users/' + otherAuthor; }]
  ]) {
    await test('server invalidates open confirmation after ' + change, () => {
      f.reset('server-text');
      stage('dialog');
      equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message')]);
      mutate();
      clock.drain();
      clock.fireCancelled();
      states('stopped', 'pending');
      equal(f.ledger, [['more', f.first], ['menu', f.first]]);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('server duplicate confirm buttons stall before dispatch', () => {
    f.reset('server-text');
    stage('dialog');
    const control = f.scene.querySelector('[aria-label="Confirm delete message"]');
    control.after(control.cloneNode(true));
    clock.drain();
    states('stalled', 'blocked');
    equal(f.ledger, [['more', f.first], ['menu', f.first]]);
  });

  await test('server dialog for another server cannot commit', () => {
    f.reset('server-text');
    stage('dialog');
    f.scene.querySelector('[role="dialog"]').dataset.server = otherServer;
    clock.drain();
    states('stalled', 'blocked');
    equal(f.ledger, [['more', f.first], ['menu', f.first]]);
  });

  await test('server row that becomes a thread starter fails final revalidation', () => {
    f.reset('server-text');
    const row = stage('dialog');
    row.dataset.kind = 'thread-starter';
    clock.drain();
    states('stalled', 'blocked');
    equal(f.ledger, [['more', f.first], ['menu', f.first]]);
    equal(f.records.get(f.first).deleted, false);
  });

  await test('server receipt from another server leaves outcome unknown and queue suspended', () => {
    f.reset('server-text');
    f.behavior.confirm = (control, row) => {
      f.receipt(control, row, 'message', 'deleted');
      f.scene.querySelector('[role="status"]').dataset.server = otherServer;
      row.remove();
    };
    f.addRow(f.first);
    f.addReaction(f.addRow(f.second, otherAuthor));
    review();
    equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message'),
      serverTarget(f.second, otherAuthor, 'River', 'reaction', 'wave', 'normal')]);
    confirm();
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown', 'pending');
    equal(f.ledger, deletionLedger(f.first));
    equal([f.records.get(f.first).deleted, [...f.records.get(f.second).reactions]], [false, ['wave/normal']]);
  });

  await test('group DM identifies a renamed group, colliding authors and own reaction variants', () => {
    f.reset('group-dm', true);
    const title = 'River';
    f.scene.querySelector('[aria-label="Group name"]').textContent = title;
    f.addReaction(f.addRow(f.first));
    const peerRow = f.addRow(f.second, f.peer);
    f.addReaction(peerRow);
    f.addReaction(peerRow, 'wave', 'super').dataset.account = f.peer;
    f.addReaction(f.addRow(third, f.member), 'wave', 'super');
    f.addReaction(f.addRow(fourth, f.operator, 'river'), 'heart');
    review();
    equal(run.conversation, { kind: 'group-dm', server: null, channel: f.channel, operator: f.operator,
      title, members: [f.operator, f.peer, f.member] });
    equal(Object.isFrozen(run.conversation.members), true);
    equal(scopedTargets(), [
      groupTarget(f.first, f.operator, 'River', 'message'),
      groupTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal'),
      groupTarget(third, f.member, 'River', 'reaction', 'wave', 'super'),
      groupTarget(fourth, f.operator, 'river', 'reaction', 'heart', 'normal')
    ]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed', 'confirmed', 'confirmed');
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal'],
      ['reaction', third, 'wave', 'super'], ['reaction', fourth, 'heart', 'normal']]);
    equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]), [
      [f.first, true, ['wave/normal']], [f.second, false, ['wave/super']], [third, false, []], [fourth, false, []]
    ]);
  });

  const roster = () => f.scene.querySelector('[aria-label="Group members"]');
  const selectedLink = () => f.scene.querySelector('[aria-current="page"]');
  for (const [change, mutate] of [
    ['missing kind on the primary list', () => { delete f.scene.querySelector('ol').dataset.kind; }],
    ['conflicting selected kind', () => { selectedLink().dataset.kind = 'one-to-one'; }],
    ['explicit peer mixed with group evidence', () => { selectedLink().dataset.peer = f.peer; }],
    ['conflicting selected scope', () => { selectedLink().dataset.channel = otherChannel; }],
    ['foreign action layer', () => { f.scene.querySelector('[aria-label="Message actions layer"]').dataset.channel = otherChannel; }],
    ['foreign roster', () => { roster().dataset.channel = otherChannel; }],
    ['partial roster', () => { delete roster().dataset.complete; }],
    ['operator absent from roster', () => roster().firstElementChild.remove()],
    ['duplicate member profile', () => f.addMember(f.peer)],
    ['unidentified member', () => roster().lastElementChild.removeAttribute('href')],
    ['competing primary history', () => {
      const root = f.scene.querySelector('ol');
      root.after(root.cloneNode());
    }],
    ['pins posing as primary history', () => { f.scene.querySelector('main').dataset.pane = 'pins'; }]
  ]) {
    await test('group DM rejects ' + change, () => {
      f.reset('group-dm');
      f.addRow(f.first);
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('group DM kind is explicit even after the roster drops to two accounts', () => {
    f.reset('group-dm');
    roster().lastElementChild.remove();
    f.addRow(f.first);
    review();
    equal([run.conversation.kind, run.conversation.members], ['group-dm', [f.operator, f.peer]]);
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message')]);
    equal(f.ledger, []);
  });

  await test('one-on-one DM rejects a conflicting group primary list', () => {
    f.addRow(f.first);
    f.scene.querySelector('ol').dataset.kind = 'group-dm';
    equal(review(), null);
    equal(f.ledger, []);
  });

  await test('group DM excludes notices, calls, owner controls, previews, pins and nonmember authors', () => {
    f.reset('group-dm', true);
    const own = f.addRow(f.first);
    const peerRow = f.addRow(f.second, f.peer);
    f.addReaction(peerRow, 'heart');
    const preview = document.createElement('blockquote');
    preview.append(own.cloneNode(true));
    peerRow.prepend(preview);
    for (const [message, kind] of [[third, 'membership-notice'], [fourth, 'call-event'],
      ['300000000000005', 'group-management'], ['300000000000006', 'pin-notice']]) {
      const excluded = f.addRow(message);
      excluded.dataset.kind = kind;
      f.addReaction(excluded);
    }
    const unidentified = f.addRow('300000000000007');
    unidentified.querySelector('[aria-label="Author"]').removeAttribute('href');
    f.addReaction(unidentified);
    const former = f.addRow('300000000000008', '100000000000004');
    f.addReaction(former);
    for (const label of ['Pins', 'Search results', 'Call history']) {
      const outside = document.createElement('ol');
      outside.setAttribute('aria-label', label);
      outside.append(own.cloneNode(true), peerRow.cloneNode(true));
      f.scene.querySelector('main').append(outside);
    }
    review();
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message'),
      groupTarget(f.second, f.peer, 'River', 'reaction', 'heart', 'normal')]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'heart', 'normal']]);
    equal([...f.records.values()].slice(2).map(record => [record.deleted, [...record.reactions]]),
      Array.from({ length: 6 }, () => [false, ['wave/normal']]));
  });

  await test('group DM freezes local-day endpoints and excludes late history', () => {
    f.reset('group-dm');
    const start = '2026-03-08T05:00:00.000Z';
    const end = '2026-03-09T03:59:59.999Z';
    f.addRow(f.first, f.operator, 'River', start);
    f.addReaction(f.addRow(f.second, f.member, 'River', end));
    f.addRow(third, f.operator, 'River', '2026-03-08T04:59:59.999Z');
    f.addReaction(f.addRow(fourth, f.peer, 'River', '2026-03-09T04:00:00.000Z'));
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    const late = '300000000000005';
    f.addRow(late);
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message', '', '', start),
      groupTarget(f.second, f.member, 'River', 'reaction', 'wave', 'normal', end)]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal']]);
    equal(f.records.get(late).deleted, false);
  });

  for (const [change, mutate] of [
    ['member joins', () => f.addMember('100000000000004')],
    ['member leaves', () => roster().lastElementChild.remove()],
    ['membership changes and returns in the same task', () => f.addMember('100000000000004').remove()],
    ['roster is replaced with identical profiles', () => roster().replaceWith(roster().cloneNode(true))],
    ['account switches to a same-name member', () => {
      f.scene.querySelector('[aria-label="Current account"]').href = '/users/' + f.peer;
    }],
    ['another group is selected', () => history.pushState(null, '', '#/channels/@me/' + otherChannel)],
    ['the primary history is replaced', () => {
      const root = f.scene.querySelector('ol');
      root.replaceWith(root.cloneNode(true));
    }]
  ]) {
    await test('group DM invalidates review and in-flight controls when ' + change, () => {
      for (const phase of ['review', 'dialog']) {
        f.reset('group-dm');
        if (phase === 'dialog') stage(phase);
        else {
          f.addRow(f.first);
          review();
        }
        equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message')]);
        mutate();
        if (phase === 'review') equal(run.confirm(true, true, 'DELETE'), false);
        clock.drain();
        clock.fireCancelled();
        states('stopped', 'pending');
        equal(f.ledger, phase === 'review' ? [] : deletionLedger(f.first).slice(0, 2));
        equal(f.records.get(f.first).deleted, false);
      }
    });
  }

  await test('group-to-one-on-one navigation invalidates a paused run with the same route and row', () => {
    f.reset('group-dm');
    stage('hover');
    run.pause();
    roster().remove();
    const header = f.scene.querySelector('header');
    const peerLink = f.scene.querySelector('[aria-label="Current account"]').cloneNode(true);
    peerLink.setAttribute('aria-label', 'DM peer');
    peerLink.setAttribute('href', '/users/' + f.peer);
    header.replaceChildren(peerLink);
    for (const node of [selectedLink(), header, f.scene.querySelector('ol')]) node.dataset.kind = 'one-to-one';
    selectedLink().dataset.peer = f.peer;
    run.resume();
    clock.fireCancelled();
    states('stopped', 'pending');
    equal(f.ledger, []);
    review();
    equal(run.conversation.kind, 'one-to-one');
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message')]);
  });

  await test('group DM cannot commit a replaced reviewed row after pause', () => {
    f.reset('group-dm');
    const row = stage('dialog');
    run.pause();
    row.replaceWith(row.cloneNode(true));
    run.resume();
    clock.fireCancelled();
    clock.drain();
    states('stalled', 'blocked');
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message')]);
    equal(f.ledger, deletionLedger(f.first).slice(0, 2));
    equal(f.records.get(f.first).deleted, false);
  });

  await test('group DM rename clears confirmation readiness when the review is idle', async () => {
    f.reset('group-dm');
    f.addRow(f.first);
    review();
    const initialTitle = run.conversation.title;
    f.panel.querySelector('#continue').click();
    const confirmButton = f.panel.querySelector('#confirm');
    f.panel.querySelector('#irreversible').checked = true;
    f.panel.querySelector('#selected-conversation').checked = true;
    const typed = f.panel.querySelector('#typed');
    typed.value = 'DELETE';
    typed.dispatchEvent(new Event('input', { bubbles: true }));
    equal(confirmButton.disabled, false);
    f.scene.querySelector('[aria-label="Group name"]').textContent = 'Renamed group';
    await Promise.resolve();
    states('stopped', 'pending');
    equal([confirmButton.disabled, run.conversation.title], [true, initialTitle]);
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message')]);
    equal(f.ledger, []);
  });

  await test('group DM roster changes after dispatch leave the selected reaction unknown', () => {
    f.reset('group-dm');
    f.behavior.reaction = () => roster().lastElementChild.remove();
    f.addReaction(f.addRow(f.first, f.peer));
    f.addRow(f.second);
    review();
    equal(scopedTargets(), [groupTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal'),
      groupTarget(f.second, f.operator, 'River', 'message')]);
    confirm();
    clock.drain();
    run.resume();
    run.skip();
    states('stopped', 'unknown', 'pending');
    equal(f.ledger, [['reaction', f.first, 'wave', 'normal']]);
    equal([[...f.records.get(f.first).reactions], f.records.get(f.second).deleted], [['wave/normal'], false]);
  });

  await test('group DM reaction disappearance stays unknown and cannot replay or advance', () => {
    f.reset('group-dm');
    f.behavior.reaction = chip => chip.remove();
    f.addReaction(f.addRow(f.first, f.peer));
    f.addRow(f.second);
    review();
    equal(scopedTargets(), [groupTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal'),
      groupTarget(f.second, f.operator, 'River', 'message')]);
    confirm();
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown', 'pending');
    equal(f.ledger, [['reaction', f.first, 'wave', 'normal']]);
    equal([[...f.records.get(f.first).reactions], f.records.get(f.second).deleted], [['wave/normal'], false]);
  });

  await test('group DM deletion cannot be confirmed by a receipt for another group', () => {
    f.reset('group-dm');
    f.behavior.confirm = (control, row) => {
      f.receipt(control, row, 'message', 'deleted');
      f.scene.querySelector('[role="status"]').dataset.channel = otherChannel;
      row.remove();
    };
    f.addRow(f.first);
    f.addReaction(f.addRow(f.second, f.member));
    review();
    equal(scopedTargets(), [groupTarget(f.first, f.operator, 'River', 'message'),
      groupTarget(f.second, f.member, 'River', 'reaction', 'wave', 'normal')]);
    confirm();
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown', 'pending');
    equal(f.ledger, deletionLedger(f.first));
    equal([f.records.get(f.first).deleted, [...f.records.get(f.second).reactions]], [false, ['wave/normal']]);
  });

  for (const manageMessages of [false, true]) {
    await test('announcement identifies the selected scope and preserves own-only actions · Manage Messages ' + manageMessages, () => {
      f.reset('server-announcement', manageMessages);
      f.addReaction(f.addRow(f.first));
      const retained = f.addRow(f.second, f.peer);
      f.addReaction(retained);
      f.addReaction(retained, 'wave', 'super').dataset.account = f.peer;
      f.addRow(third, f.operator, 'river');
      const unidentified = f.addRow(fourth);
      unidentified.querySelector('[aria-label="Author"]').removeAttribute('href');
      f.addReaction(unidentified);
      review();
      equal(run.conversation, { kind: 'server-announcement', server: f.server, channel: f.channel, operator: f.operator });
      equal(scopedTargets(), [
        serverTarget(f.first, f.operator, 'River', 'message'),
        serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')
      ]);
      confirm();
      clock.drain();
      states('complete', 'confirmed', 'confirmed');
      equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal']]);
      equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]), [
        [f.first, true, ['wave/normal']], [f.second, false, ['wave/super']],
        [third, false, []], [fourth, false, ['wave/normal']]
      ]);
    });
  }

  for (const [label, mutate] of [
    ['missing selected kind', () => delete selectedLink().dataset.kind],
    ['conflicting header kind', () => { f.scene.querySelector('header').dataset.kind = 'server-text'; }],
    ['conflicting history kind', () => { f.scene.querySelector('ol').dataset.kind = 'server-text'; }],
    ['second selected channel', () => selectedLink().after(selectedLink().cloneNode(true))],
    ['foreign selected server', () => { f.scene.querySelector('[aria-label="Selected server"]').href = '/servers/' + otherServer; }],
    ['foreign history', () => { f.scene.querySelector('ol').dataset.channel = otherChannel; }],
    ['missing operator identity', () => f.scene.querySelector('[aria-label="Current account"]').removeAttribute('href')],
    ['competing primary history', () => f.scene.querySelector('ol').after(f.scene.querySelector('ol').cloneNode(true))]
  ]) {
    await test('announcement rejects ' + label, () => {
      f.reset('server-announcement');
      f.addRow(f.first);
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  for (const kind of ['server-announcement', 'server-text']) {
    await test(kind + ' requires positive source and unpublished evidence for both operations', () => {
      f.reset(kind, true);
      f.addRow(f.first);
      f.addReaction(f.addRow(f.second, f.peer));
      const excluded = [
        ['local-source', 'published'], ['followed-copy', 'unpublished'], ['local-source', 'crossposted'],
        ['crosspost', 'unpublished'], ['repost', 'unpublished'], ['unknown', 'unpublished'],
        [null, 'unpublished'], ['local-source', null], ['local-source', 'unknown']
      ].map(([provenance, publication], index) => {
        const row = f.addRow(String(300000000000010 + index));
        if (provenance === null) delete row.dataset.provenance;
        else row.dataset.provenance = provenance;
        if (publication === null) delete row.dataset.publication;
        else row.dataset.publication = publication;
        f.addReaction(row);
        return row.dataset.message;
      });
      review();
      equal(scopedTargets(), [
        serverTarget(f.first, f.operator, 'River', 'message'),
        serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')
      ]);
      confirm();
      clock.drain();
      states('complete', 'confirmed', 'confirmed');
      equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal']]);
      for (const message of excluded) {
        const record = f.records.get(message);
        equal([record.deleted, [...record.reactions]], [false, ['wave/normal']]);
      }
    });
  }

  for (const [phase, clicksBeforeChange] of [['delay', 0], ['hover', 0], ['menu', 1], ['dialog', 2]]) {
    await test('announcement rechecks publication before ' + phase, () => {
      f.reset('server-announcement');
      const row = stage(phase);
      row.dataset.publication = 'published';
      clock.drain();
      states('stalled', 'blocked');
      equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, deletionLedger(f.first).slice(0, clicksBeforeChange));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('announcement publication changes before confirmation require fresh review even if restored', () => {
    f.reset('server-announcement');
    const row = f.addRow(f.first);
    review();
    row.dataset.publication = 'published';
    row.dataset.publication = 'unpublished';
    confirm();
    clock.drain();
    states('stalled', 'blocked');
    equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message')]);
    run.resume();
    clock.drain();
    equal(f.ledger, []);
    equal(f.records.get(f.first).deleted, false);
  });

  await test('announcement rechecks source provenance before a paused reaction can resume', () => {
    f.reset('server-announcement');
    const row = stage('delay', 'reaction');
    run.pause();
    row.dataset.provenance = 'followed-copy';
    run.resume();
    clock.fireCancelled();
    clock.drain();
    states('stalled', 'blocked');
    equal(scopedTargets(), [serverTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal')]);
    equal(f.ledger, []);
    equal([...f.records.get(f.first).reactions], ['wave/normal']);
  });

  await test('announcement binds primary history and excludes same-scope copies, previews and thread starters', () => {
    f.reset('server-announcement');
    const row = f.addRow(f.first);
    const retained = f.addRow(f.second, f.peer);
    f.addReaction(retained);
    const starter = f.addRow(third);
    starter.dataset.kind = 'thread-starter';
    f.addReaction(starter);
    const preview = document.createElement('blockquote');
    preview.append(row.cloneNode(true), retained.cloneNode(true));
    retained.prepend(preview);
    for (const label of ['Search', 'Pinned messages', 'Thread']) {
      const pane = document.createElement('aside');
      pane.setAttribute('aria-label', label);
      pane.append(f.scene.querySelector('ol').cloneNode(true));
      f.scene.append(pane);
    }
    review();
    equal(scopedTargets(), [
      serverTarget(f.first, f.operator, 'River', 'message'),
      serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')
    ]);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal']]);
    equal([f.records.get(third).deleted, [...f.records.get(third).reactions]], [false, ['wave/normal']]);
  });

  for (const [phase, label, clicksBeforeChange] of [
    ['hover', 'More actions', 0], ['menu', 'Delete message', 1], ['dialog', 'Confirm delete message', 2]
  ]) {
    await test('announcement excludes a publishing control with the ' + label + ' label', () => {
      f.reset('server-announcement');
      stage(phase);
      const control = f.scene.querySelector('button[aria-label="' + label + '"]');
      control.dataset.action = 'publish';
      control.onclick = () => f.ledger.push(['publish', f.first]);
      clock.drain();
      states('stalled', 'blocked');
      equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, deletionLedger(f.first).slice(0, clicksBeforeChange));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('announcement freezes inclusive local dates and individually verified own reactions', () => {
    f.reset('server-announcement');
    const start = '2026-03-08T05:00:00.000Z';
    const end = '2026-03-09T03:59:59.999Z';
    f.addRow(f.first, f.operator, 'River', start);
    const retained = f.addRow(f.second, f.peer, 'River', end);
    f.addReaction(retained);
    f.addReaction(retained, 'sparkle', 'super');
    f.addReaction(retained, 'star');
    f.addReaction(retained, 'star');
    f.addReaction(f.addRow(third, f.peer, 'River', '2026-03-08T04:59:59.999Z'));
    f.addRow(fourth, f.operator, 'River', '2026-03-09T04:00:00.000Z');
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    const reviewed = [
      serverTarget(f.first, f.operator, 'River', 'message', '', '', start),
      serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal', end),
      serverTarget(f.second, f.peer, 'River', 'reaction', 'sparkle', 'super', end)
    ];
    equal(scopedTargets(), reviewed);
    equal(Object.isFrozen(run.targets) && run.targets.every(Object.isFrozen), true);
    const late = '300000000000005';
    f.addRow(late, f.operator, 'River', start);
    const lateChip = f.addReaction(retained, 'heart');
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed', 'confirmed');
    equal(scopedTargets(), reviewed);
    equal(f.ledger, [...deletionLedger(f.first), ['reaction', f.second, 'wave', 'normal'], ['reaction', f.second, 'sparkle', 'super']]);
    equal([f.records.get(late).deleted, lateChip.getAttribute('aria-pressed'), [...f.records.get(f.second).reactions]],
      [false, 'true', ['star/normal', 'heart/normal']]);
  });

  for (const [label, mutate] of [
    ['channel navigation', () => history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel)],
    ['same-route kind change', () => {
      for (const el of [selectedLink(), f.scene.querySelector('header'), f.scene.querySelector('ol')]) el.dataset.kind = 'server-text';
    }],
    ['primary-list replacement', () => {
      const list = f.scene.querySelector('ol');
      list.replaceWith(list.cloneNode(true));
    }]
  ]) {
    await test('announcement invalidates a paused dialog on ' + label, () => {
      f.reset('server-announcement');
      stage('dialog');
      run.pause();
      mutate();
      run.resume();
      clock.fireCancelled();
      clock.drain();
      states('stopped', 'pending');
      equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, deletionLedger(f.first).slice(0, 2));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('announcement stops after dispatch without replaying or advancing the queue', () => {
    f.reset('server-announcement');
    f.behavior.reaction = () => run.stop();
    f.addReaction(f.addRow(f.first, f.peer));
    f.addRow(f.second);
    review();
    equal(scopedTargets(), [serverTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal'),
      serverTarget(f.second, f.operator, 'River', 'message')]);
    confirm();
    clock.drain();
    clock.fireCancelled();
    run.resume();
    run.skip();
    states('stopped', 'unknown', 'pending');
    equal(f.ledger, [['reaction', f.first, 'wave', 'normal']]);
    equal([[...f.records.get(f.first).reactions], f.records.get(f.second).deleted], [['wave/normal'], false]);
  });

  await test('announcement publication change after dispatch makes a bound deletion receipt uncertain', () => {
    f.reset('server-announcement');
    f.behavior.confirm = (control, row) => {
      row.dataset.publication = 'published';
      f.receipt(control, row, 'message', 'deleted');
      row.remove();
    };
    f.addRow(f.first);
    f.addReaction(f.addRow(f.second, f.peer));
    review();
    equal(scopedTargets(), [serverTarget(f.first, f.operator, 'River', 'message'),
      serverTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')]);
    confirm();
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown', 'pending');
    equal(f.ledger, deletionLedger(f.first));
    equal([f.records.get(f.first).deleted, [...f.records.get(f.second).reactions]], [false, ['wave/normal']]);
  });

  const threadKinds = ['public-thread', 'private-thread'];
  const threadAccess = () => f.scene.querySelector('[aria-label="Thread access"]');
  const parentLink = () => f.scene.querySelector('[aria-label="Thread parent"]');
  function threadTarget(kind, ...args) {
    const [server, , ...values] = serverTarget(...args);
    return [kind, server, f.channel, f.threadId, ...values];
  }
  function threadTargets() {
    return run.targets.map(t => [t.conversationKind, t.server, t.parent, t.channel, t.operatorId, t.message,
      t.author, t.name, t.time, t.kind, t.emoji || '', t.variant || '']);
  }
  function threadClick(action, message = f.first, ...details) {
    return [action, f.server, f.channel, f.threadId, f.operator, message, ...details];
  }
  function threadDeletion(message = f.first) {
    return ['more', 'menu', 'confirm'].map(action => threadClick(action, message));
  }

  for (const kind of threadKinds) {
    for (const layout of ['thread-full', 'thread-side']) {
      for (const operation of ['message', 'reaction']) {
        const label = [kind, layout, operation].join(' · ');
        const reaction = operation === 'reaction';
        const author = reaction ? f.peer : f.operator;
        const reviewed = [threadTarget(kind, f.first, author, 'River', operation,
          ...(reaction ? ['wave', 'normal'] : []))];
        await test(label + ' excludes a starter labeled as an ordinary reply', () => {
          f.reset(kind, true, { layout });
          f.addReaction(f.addRow(f.threadId, author));
          const reply = f.addRow(f.first, author);
          if (reaction) f.addReaction(reply);
          review();
          equal(threadTargets(), reviewed);
          confirm();
          clock.drain();
          states('complete', 'confirmed');
          equal(f.ledger, reaction ? [threadClick('reaction', f.first, 'wave', 'normal')] : threadDeletion());
          const starter = f.records.get(f.threadId);
          equal([starter.deleted, [...starter.reactions]], [false, ['wave/normal']]);
        });

        await test(label + ' blocks a reviewed reply that acquires the thread ID', () => {
          f.reset(kind, true, { layout });
          const row = stage('delay', operation);
          equal(threadTargets(), reviewed);
          row.dataset.message = f.threadId;
          row.querySelector('[aria-label="Message link"]').setAttribute('href', f.path + '/' + f.threadId);
          // Even consistent lookup evidence must reject the starter ID.
          const ctx = ConversationEvidence.context(f.panel);
          const filter = ConversationEvidence.filters(f.settings);
          const starterKey = { ...run.targets[0], message: f.threadId };
          equal(ConversationEvidence.resolve(ctx, starterKey, filter), null);
          clock.drain();
          states('stalled', 'blocked');
          equal(threadTargets(), reviewed);
          equal(f.ledger, []);
          const record = f.records.get(f.first);
          equal([record.deleted, [...record.reactions]], [false, reaction ? ['wave/normal'] : []]);
        });
      }
    }
  }

  for (const kind of threadKinds) {
    for (const layout of ['thread-full', 'thread-side']) {
      for (const parentKind of ['server-text', 'server-announcement']) {
        await test([kind, layout, parentKind, 'binds child replies independently'].join(' · '), () => {
          f.reset(kind, parentKind === 'server-announcement', { layout, parentKind });
          const sibling = selectedLink().cloneNode(true);
          sibling.removeAttribute('aria-current');
          sibling.dataset.channel = otherChannel;
          sibling.setAttribute('href', '/channels/' + f.server + '/' + otherChannel);
          selectedLink().after(sibling);
          equal(sibling.textContent, selectedLink().textContent);
          f.addReaction(f.addRow(f.first));
          const retained = f.addRow(f.second, f.peer);
          f.addReaction(retained);
          f.addReaction(retained, 'wave', 'super').dataset.account = f.peer;
          f.addRow(third, f.operator, 'river');
          const parentRow = f.addRow(fourth);
          f.addReaction(parentRow);
          parentRow.dataset.channel = f.channel;
          delete parentRow.dataset.parent;
          parentRow.querySelector('[aria-label="Message link"]').setAttribute('href',
            '/channels/' + f.server + '/' + f.channel + '/' + fourth);
          if (layout === 'thread-side') {
            f.scene.querySelector('main > ol').append(parentRow);
          } else {
            const parentHistory = document.createElement('ol');
            parentHistory.setAttribute('aria-label', 'Message history');
            parentHistory.append(parentRow);
            f.scene.append(parentHistory);
          }
          const preview = document.createElement('blockquote');
          preview.append(retained.cloneNode(true));
          f.historyList().firstElementChild.prepend(preview);
          if (kind === 'public-thread' && parentKind === 'server-text') threadAccess().dataset.membership = 'nonmember';
          review();
          equal(run.conversation, { kind, server: f.server, channel: f.threadId, operator: f.operator,
            parent: f.channel, parentKind, layout, title: f.threadTitle, membership: threadAccess().dataset.membership });
          equal(threadTargets(), [threadTarget(kind, f.first, f.operator, 'River', 'message'),
            threadTarget(kind, f.second, f.peer, 'River', 'reaction', 'wave', 'normal')]);
          confirm();
          clock.drain();
          states('complete', 'confirmed', 'confirmed');
          equal(f.ledger, [...threadDeletion(), threadClick('reaction', f.second, 'wave', 'normal')]);
          equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]), [
            [f.first, true, ['wave/normal']], [f.second, false, ['wave/super']],
            [third, false, []], [fourth, false, ['wave/normal']]
          ]);
        });
      }
    }
  }

  for (const kind of threadKinds) {
    await test(kind + ' excludes starters, references, publication copies and ambiguous rows', () => {
      f.reset(kind, true, { layout: 'thread-side', parentKind: 'server-announcement' });
      f.addRow(f.first);
      const exclusions = [
        { threadRole: 'starter' }, { threadRole: 'starter-reference' }, { threadRole: 'parent-message' },
        { threadRole: '' }, { kind: 'thread-starter' }, { kind: 'system' },
        { provenance: 'followed-copy' }, { publication: 'published' }, { publication: 'crossposted' },
        { publication: '' }, { parent: '' }, { parent: otherChannel }, { channel: f.channel }
      ].map((changes, i) => {
        const row = f.addRow(String(300000000000010 + i));
        Object.assign(row.dataset, changes);
        return row;
      });
      const unidentified = f.addRow(f.second);
      unidentified.querySelector('[aria-label="Author"]').removeAttribute('href');
      const duplicate = f.addRow(third);
      f.historyList().append(duplicate.cloneNode(true));
      const wrongLink = f.addRow(fourth);
      wrongLink.querySelector('[aria-label="Message link"]').setAttribute('href',
        '/channels/' + f.server + '/' + f.channel + '/' + fourth);
      exclusions.push(unidentified, duplicate, wrongLink);
      for (const row of exclusions) f.addReaction(row);
      review();
      equal(threadTargets(), [threadTarget(kind, f.first, f.operator, 'River', 'message')]);
      confirm();
      clock.drain();
      states('complete', 'confirmed');
      equal(f.ledger, threadDeletion());
      for (const row of exclusions) {
        const record = f.records.get(row.dataset.message);
        equal([record.deleted, [...record.reactions]], [false, ['wave/normal']]);
      }
    });
  }

  for (const [label, mutate] of [
    ['missing parent link', () => parentLink().remove()],
    ['missing parent identity', () => delete parentLink().dataset.channel],
    ['conflicting parent link', () => parentLink().setAttribute('href', '/channels/' + f.server + '/' + otherChannel)],
    ['parent kind outside the supported kinds', () => { parentLink().dataset.kind = 'forum'; }],
    ['conflicting selected parent', () => { selectedLink().dataset.parent = otherChannel; }],
    ['conflicting parent pane', () => { f.scene.querySelector('main').dataset.channel = otherChannel; }],
    ['foreign server', () => { parentLink().dataset.server = otherServer; }],
    ['wrong route for a side pane', () => history.replaceState(null, '', '#' + f.path)],
    ['conflicting child history', () => { f.historyList().dataset.channel = otherChannel; }],
    ['conflicting child kind', () => { f.historyList().dataset.kind = 'public-thread'; }],
    ['conflicting results parent', () => { f.scene.querySelector('[aria-label="Action results"]').dataset.parent = otherChannel; }],
    ['conflicting action layer parent', () => { f.scene.querySelector('[aria-label="Message actions layer"]').dataset.parent = otherChannel; }],
    ['generic thread kind', () => { selectedLink().dataset.kind = 'thread'; }],
    ['forum post kind', () => { selectedLink().dataset.kind = 'forum-post'; }],
    ['duplicate active pane', () => f.historyList().parentElement.after(f.historyList().parentElement.cloneNode(true))],
    ['duplicate child history', () => f.historyList().after(f.historyList().cloneNode(true))],
    ['foreign account in access proof', () => { threadAccess().dataset.account = f.peer; }],
    ['missing access proof', () => threadAccess().remove()],
    ['denied access', () => { threadAccess().dataset.access = 'denied'; }],
    ['missing permission', () => delete threadAccess().dataset.permission],
    ['nonmember private access', () => { threadAccess().dataset.membership = 'nonmember'; }],
    ['unknown membership', () => { threadAccess().dataset.membership = 'unknown'; }],
    ['closed pane state', () => { threadAccess().dataset.open = 'false'; }],
    ['locked thread', () => { threadAccess().dataset.locked = 'true'; }],
    ['archived thread', () => { threadAccess().dataset.archived = 'true'; }],
    ['unknown lock state', () => delete threadAccess().dataset.locked],
    ['unknown archive state', () => delete threadAccess().dataset.archived]
  ]) {
    await test('private side pane rejects ' + label, () => {
      f.reset('private-thread', true, { layout: 'thread-side' });
      f.addRow(f.first);
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  for (const [label, key, value] of [
    ['missing access', 'access', ''], ['revoked permission', 'permission', 'denied'],
    ['missing membership', 'membership', ''], ['closed thread', 'open', 'false'],
    ['locked thread', 'locked', 'true'], ['archived thread', 'archived', 'true']
  ]) {
    await test('public full page rejects ' + label, () => {
      f.reset('public-thread');
      f.addRow(f.first);
      threadAccess().dataset[key] = value;
      equal(review(), null);
      equal(f.ledger, []);
    });
  }

  for (const kind of threadKinds) {
    for (const [phase, key, invalid, clickCount] of [
      ['review', 'membership', 'nonmember', 0], ['delay', 'access', 'denied', 0],
      ['hover', 'permission', 'denied', 0], ['menu', 'open', 'false', 1],
      ['dialog', 'locked', 'true', 2], ['outcome', 'archived', 'true', 3]
    ]) {
      for (const transient of [false, true]) {
        await test(kind + ' invalidates ' + phase + (transient ? ' on transient ' : ' on ') + key + ' change', () => {
          f.reset(kind, true, { layout: 'thread-side' });
          f.addRow(f.first);
          if (phase === 'review') {
            f.addRow(f.second);
            review();
          } else {
            f.addReaction(f.addRow(f.second, f.peer));
            review();
            confirm();
            while (run.state.phase !== phase && run.state.mode === 'running') clock.step();
            equal([run.state.mode, run.state.phase], ['running', phase]);
          }
          const reviewed = phase === 'review'
            ? [threadTarget(kind, f.first, f.operator, 'River', 'message'),
              threadTarget(kind, f.second, f.operator, 'River', 'message')]
            : [threadTarget(kind, f.first, f.operator, 'River', 'message'),
              threadTarget(kind, f.second, f.peer, 'River', 'reaction', 'wave', 'normal')];
          equal(threadTargets(), reviewed);
          const prior = threadAccess().dataset[key];
          threadAccess().dataset[key] = invalid;
          if (transient) threadAccess().dataset[key] = prior;
          if (phase === 'review') equal(run.confirm(true, true, 'DELETE'), false);
          clock.drain();
          clock.fireCancelled();
          run.resume();
          run.skip();
          states('stopped', phase === 'outcome' ? 'unknown' : 'pending', 'pending');
          equal(f.ledger, threadDeletion().slice(0, clickCount));
          equal(f.records.get(f.first).deleted, phase === 'outcome');
          equal(f.records.get(f.second).deleted, false);
          equal(threadTargets(), reviewed);
        });
      }
    }
  }

  for (const [phase, label, clickCount] of [
    ['hover', 'More actions', 0], ['menu', 'Delete message', 1], ['dialog', 'Confirm delete message', 2]
  ]) {
    for (const change of ['management action', 'parent', 'channel']) {
      await test('thread ' + phase + ' rejects wrong ' + change, () => {
        f.reset('private-thread');
        stage(phase);
        const control = f.scene.querySelector('button[aria-label="' + label + '"]');
        if (change === 'management action') {
          control.dataset.action = 'delete-thread';
          control.onclick = () => f.ledger.push(threadClick('delete-thread', f.threadId));
        } else {
          control.dataset[change] = otherChannel;
        }
        clock.drain();
        states('stalled', 'blocked');
        equal(threadTargets(), [threadTarget('private-thread', f.first, f.operator, 'River', 'message')]);
        equal(f.ledger, threadDeletion().slice(0, clickCount));
        equal(f.records.get(f.first).deleted, false);
      });
    }
  }

  for (const binding of ['parent', 'channel']) {
    for (const [role, phase, clickCount] of [['menu', 'menu', 1], ['dialog', 'dialog', 2], ['status', 'outcome', 3]]) {
      await test('thread ' + role + ' rejects mismatched ' + binding + ' despite exact message ID', () => {
        f.reset('public-thread');
        stage(phase);
        f.scene.querySelector('[role="' + role + '"]').dataset[binding] = otherChannel;
        clock.drain();
        states('stalled', phase === 'outcome' ? 'unknown' : 'blocked');
        equal(threadTargets(), [threadTarget('public-thread', f.first, f.operator, 'River', 'message')]);
        equal(f.ledger, threadDeletion().slice(0, clickCount));
        equal(f.records.get(f.first).deleted, phase === 'outcome');
      });
    }
  }

  for (const [label, mutate] of [
    ['parent identity changes', () => { parentLink().dataset.channel = otherChannel; }],
    ['parent link is replaced', () => parentLink().replaceWith(parentLink().cloneNode(true))],
    ['transient competing child selection', () => {
      const sibling = document.createElement('a');
      sibling.textContent = f.threadTitle;
      selectedLink().after(sibling);
      sibling.setAttribute('aria-current', 'page');
      sibling.removeAttribute('aria-current');
    }],
    ['transient second child history', () => {
      const duplicate = f.historyList().cloneNode(true);
      f.historyList().after(duplicate);
      duplicate.remove();
    }],
    ['another list briefly claims the child history', () => {
      const candidate = document.createElement('ol');
      f.historyList().after(candidate);
      candidate.setAttribute('aria-label', 'Message history');
      candidate.setAttribute('aria-label', 'Other list');
    }],
    ['side pane closes and returns', () => {
      const pane = f.historyList().parentElement;
      const main = pane.parentElement;
      pane.remove();
      main.append(pane);
    }],
    ['navigation away from the parent and back', () => {
      const start = location.hash;
      history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel);
      history.replaceState(null, '', start);
    }],
    ['operator changes', () => f.scene.querySelector('[aria-label="Current account"]').setAttribute('href', '/users/' + f.peer)]
  ]) {
    await test('private thread invalidates a paused dialog when ' + label, () => {
      f.reset('private-thread', true, { layout: 'thread-side' });
      stage('dialog');
      run.pause();
      mutate();
      run.resume();
      clock.fireCancelled();
      clock.drain();
      states('stopped', 'pending');
      equal(threadTargets(), [threadTarget('private-thread', f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, threadDeletion().slice(0, 2));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  for (const phase of ['delay', 'outcome']) {
    for (const transient of [false, true]) {
      await test('thread reaction ' + phase + ' invalidates on ' + (transient ? 'transient ' : '') + 'parent change', () => {
        f.reset('public-thread', false, { layout: 'thread-side' });
        stage(phase, 'reaction');
        run.pause();
        const link = parentLink();
        link.dataset.channel = otherChannel;
        if (transient) link.dataset.channel = f.channel;
        run.resume();
        clock.fireCancelled();
        clock.drain();
        const dispatched = phase === 'outcome';
        states('stopped', dispatched ? 'unknown' : 'pending');
        equal(threadTargets(), [threadTarget('public-thread', f.first, f.peer, 'River', 'reaction', 'wave', 'normal')]);
        equal(f.ledger, dispatched ? [threadClick('reaction', f.first, 'wave', 'normal')] : []);
        equal([...f.records.get(f.first).reactions], dispatched ? [] : ['wave/normal']);
      });
    }
    await test('thread reaction ' + phase + ' rejects a chip with the wrong parent identity', () => {
      f.reset('private-thread');
      const row = stage(phase, 'reaction');
      row.querySelector('[data-action="toggle-own-reaction"]').dataset.parent = otherChannel;
      clock.drain();
      const dispatched = phase === 'outcome';
      states('stalled', dispatched ? 'unknown' : 'blocked');
      equal(threadTargets(), [threadTarget('private-thread', f.first, f.peer, 'River', 'reaction', 'wave', 'normal')]);
      equal(f.ledger, dispatched ? [threadClick('reaction', f.first, 'wave', 'normal')] : []);
      equal([...f.records.get(f.first).reactions], dispatched ? [] : ['wave/normal']);
    });
  }

  for (const [hook, clickCount] of [['more', 1], ['menu', 2], ['confirm', 3], ['reaction', 1]]) {
    await test('thread invalidates when permission changes inside the ' + hook + ' handler', () => {
      f.reset('private-thread');
      const reaction = hook === 'reaction';
      const row = f.addRow(f.first, reaction ? f.peer : f.operator);
      if (reaction) f.addReaction(row);
      f.behavior[hook] = () => {
        threadAccess().dataset.permission = 'denied';
        threadAccess().dataset.permission = 'granted';
      };
      f.addRow(f.second);
      review();
      confirm();
      clock.drain();
      clock.fireCancelled();
      run.resume();
      run.skip();
      states('stopped', hook === 'confirm' || reaction ? 'unknown' : 'pending', 'pending');
      equal(threadTargets(), [reaction ? threadTarget('private-thread', f.first, f.peer, 'River', 'reaction', 'wave', 'normal')
        : threadTarget('private-thread', f.first, f.operator, 'River', 'message'),
      threadTarget('private-thread', f.second, f.operator, 'River', 'message')]);
      equal(f.ledger, reaction ? [threadClick('reaction', f.first, 'wave', 'normal')] : threadDeletion().slice(0, clickCount));
      equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]),
        [[f.first, false, reaction ? ['wave/normal'] : []], [f.second, false, []]]);
    });
  }

  for (const [hook, role, clicksBeforeLoss] of [['more', 'menu', 1], ['menu', 'dialog', 2]]) {
    await test('a delayed thread ' + role + ' cannot advance after a transient access loss', () => {
      f.reset('private-thread', false, { layout: 'thread-side' });
      let reveal;
      f.behavior[hook] = (button, row) => { reveal = () => f.surface(role, button, row); };
      stage(role);
      clock.step();
      states('running', 'pending');
      threadAccess().dataset.access = 'denied';
      threadAccess().dataset.access = 'granted';
      reveal();
      clock.drain();
      states('stopped', 'pending');
      equal(threadTargets(), [threadTarget('private-thread', f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, threadDeletion().slice(0, clicksBeforeLoss));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('thread respects a scoped explicit refusal without replay', () => {
    f.reset('private-thread');
    f.behavior.confirm = (control, row) => f.receipt(control, row, 'message', 'refused');
    const row = stage('outcome');
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'failed');
    equal(threadTargets(), [threadTarget('private-thread', f.first, f.operator, 'River', 'message')]);
    equal(f.ledger, threadDeletion());
    equal([row.isConnected, f.records.get(f.first).deleted], [true, false]);
  });

  await test('public thread freezes both local date boundaries and own reactions on retained replies', () => {
    f.reset('public-thread', false, { parentKind: 'server-announcement' });
    const start = '2026-03-08T05:00:00.000Z';
    const end = '2026-03-09T03:59:59.999Z';
    f.addRow(f.first, f.operator, 'River', start);
    const retained = f.addRow(f.second, f.peer, 'River', end);
    f.addReaction(retained);
    f.addReaction(retained, 'sparkle', 'super');
    f.addReaction(f.addRow(third, f.peer, 'River', '2026-03-08T04:59:59.999Z'));
    f.addRow(fourth, f.operator, 'River', '2026-03-09T04:00:00.000Z');
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    const reviewed = [
      threadTarget('public-thread', f.first, f.operator, 'River', 'message', '', '', start),
      threadTarget('public-thread', f.second, f.peer, 'River', 'reaction', 'wave', 'normal', end),
      threadTarget('public-thread', f.second, f.peer, 'River', 'reaction', 'sparkle', 'super', end)
    ];
    equal(threadTargets(), reviewed);
    equal(Object.isFrozen(run.conversation) && Object.isFrozen(run.targets) && run.targets.every(Object.isFrozen), true);
    const late = '300000000000005';
    f.addRow(late, f.operator, 'River', start);
    f.addReaction(retained, 'heart');
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed', 'confirmed');
    equal(threadTargets(), reviewed);
    equal(f.ledger, [...threadDeletion(), threadClick('reaction', f.second, 'wave', 'normal'),
      threadClick('reaction', f.second, 'sparkle', 'super')]);
    equal([...f.records].map(([message, record]) => [message, record.deleted, [...record.reactions]]), [
      [f.first, true, []], [f.second, false, ['heart/normal']], [third, false, ['wave/normal']],
      [fourth, false, []], [late, false, []]
    ]);
  });

  for (const [label, mutate] of [
    ['same-count row replacement', row => row.replaceWith(row.cloneNode(true))],
    ['row removal and reinsertion', row => { row.remove(); f.historyList().append(row); }],
    ['transient recycled row ID', row => { row.dataset.message = third; row.dataset.message = f.first; }],
    ['transient row parent change', row => { row.dataset.parent = otherChannel; row.dataset.parent = f.channel; }],
    ['transient publication change', row => { row.dataset.publication = 'published'; row.dataset.publication = 'unpublished'; }],
    ['transient starter reference', row => { row.dataset.threadRole = 'starter-reference'; row.dataset.threadRole = 'reply'; }],
    ['transient author reuse', row => {
      const author = row.querySelector('[aria-label="Author"]');
      author.setAttribute('href', '/users/' + f.peer);
      author.setAttribute('href', '/users/' + f.operator);
    }]
  ]) {
    await test('thread freezes the reviewed reply despite ' + label, () => {
      f.reset('private-thread');
      const row = stage('dialog');
      mutate(row);
      clock.drain();
      states('stalled', 'blocked');
      equal(threadTargets(), [threadTarget('private-thread', f.first, f.operator, 'River', 'message')]);
      equal(f.ledger, threadDeletion().slice(0, 2));
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('thread keeps a deletion uncertain when the dispatched reply becomes published', () => {
    f.reset('public-thread', false, { parentKind: 'server-announcement' });
    f.behavior.confirm = (control, row) => {
      row.dataset.publication = 'published';
      f.receipt(control, row, 'message', 'deleted');
      row.remove();
    };
    const row = stage('outcome');
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown');
    equal(threadTargets(), [threadTarget('public-thread', f.first, f.operator, 'River', 'message')]);
    equal(f.ledger, threadDeletion());
    equal([row.isConnected, f.records.get(f.first).deleted], [false, false]);
  });

  const forumKind = 'forum-post';
  const postPane = () => f.historyList().parentElement;
  const postAccess = () => f.scene.querySelector('[aria-label="Post access"]');
  const postStarter = () => f.scene.querySelector('[aria-label="Post starter"]');
  const forumParent = () => f.scene.querySelector('[aria-label="Forum parent"]');
  const siblingPost = '200000000000022';

  function postTarget(...args) {
    const [server, , ...values] = serverTarget(...args);
    return [forumKind, server, f.channel, f.postId, ...values];
  }

  function postClick(action, message = f.first, ...details) {
    return [action, f.server, f.channel, f.postId, f.operator, message, ...details];
  }

  const postDeletion = ['more', 'menu', 'confirm'].map(action => postClick(action));
  const postMessage = postTarget(f.first, f.operator, 'River', 'message');
  const postReaction = postTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal');

  function saved(message) {
    const { deleted, reactions } = f.records.get(message);
    return [deleted, [...reactions]];
  }

  for (const layout of ['forum-list', 'forum-gallery']) {
    for (const manageMessages of [false, true]) {
      await test(`${layout} identifies one post among matching cards with Manage Messages ${manageMessages}`, () => {
        f.reset(forumKind, manageMessages, { layout, postRoute: layout === 'forum-gallery' });
        f.addReaction(f.addRow(f.first));
        const retained = f.addRow(f.second, f.peer);
        f.addReaction(retained);
        f.addReaction(retained, 'heart').dataset.operationScope = 'forum-card';
        f.addReaction(retained, 'star').dataset.account = f.peer;
        f.addRow(third, f.operator, 'river');
        f.addRow(fourth, f.operator, 'River ');
        const cards = f.scene.querySelector('[aria-label="Forum posts"]');
        for (const [offset, post] of [f.postId, siblingPost].entries()) {
          const card = document.createElement('article');
          card.dataset.pane = 'post-card';
          card.innerHTML = '<h2></h2><ol aria-label="Post replies"></ol>';
          card.querySelector('h2').textContent = f.postTitle;
          const previewId = String(300000000000030 + offset);
          const preview = f.addRow(previewId);
          f.addReaction(preview);
          preview.dataset.channel = post;
          card.querySelector('ol').append(preview);
          cards.append(card);
        }
        const copied = f.addRow('300000000000032');
        copied.dataset.postRole = 'preview';
        f.addReaction(copied);
        const headerRow = f.addRow('300000000000033');
        f.addReaction(headerRow);
        postPane().querySelector('header').append(headerRow);
        const siblingReply = f.addRow('300000000000034');
        siblingReply.dataset.channel = siblingPost;
        f.addReaction(siblingReply);
        const selected = review();
        equal(selected.conversation, { kind: forumKind, server: f.server, channel: f.postId, operator: f.operator,
          parent: f.channel, parentKind: 'forum', layout, title: f.postTitle, starter: f.starterId });
        const reviewed = [postMessage, postTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')];
        equal(threadTargets(), reviewed);
        confirm();
        clock.drain();
        equal(threadTargets(), reviewed);
        states('complete', 'confirmed', 'confirmed');
        equal(f.ledger, [...postDeletion, postClick('reaction', f.second, 'wave', 'normal')]);
        equal([...f.records.keys()].map(saved), [
          [true, ['wave/normal']], [false, ['heart/normal', 'star/normal']], [false, []], [false, []],
          ...Array.from({ length: 5 }, () => [false, ['wave/normal']])
        ]);
      });
    }
  }

  for (const [label, mutate] of [
    ['missing parent link', () => forumParent().remove()],
    ['parent kind', () => { forumParent().dataset.kind = 'server-text'; }],
    ['parent permalink', () => { forumParent().href = '/channels/' + f.server + '/' + otherChannel; }],
    ['listing identity', () => { postPane().parentElement.dataset.channel = otherChannel; }],
    ['selected server', () => { f.scene.querySelector('[aria-label="Selected server"]').href = '/servers/' + otherServer; }],
    ['operator identity', () => f.scene.querySelector('[aria-label="Current account"]').removeAttribute('href')],
    ['unrelated route', () => history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel)],
    ['selected post permalink', () => { selectedLink().href = '/channels/' + f.server + '/' + siblingPost; }],
    ['selected post parent', () => { selectedLink().dataset.parent = otherChannel; }],
    ['post header identity', () => { postPane().querySelector('header').dataset.channel = siblingPost; }],
    ['reply history parent', () => { f.historyList().dataset.parent = otherChannel; }],
    ['second open post', () => {
      const sibling = postPane().cloneNode(true);
      sibling.dataset.channel = siblingPost;
      postPane().after(sibling);
    }],
    ['second reply list', () => f.historyList().after(f.historyList().cloneNode(true))],
    ['action layer post', () => { f.scene.querySelector('[aria-label="Message actions layer"]').dataset.channel = siblingPost; }],
    ['result area parent', () => { f.scene.querySelector('[aria-label="Action results"]').dataset.parent = otherChannel; }],
    ['access account', () => { postAccess().dataset.account = f.peer; }],
    ['denied access', () => { postAccess().dataset.access = 'denied'; }],
    ['unknown permission', () => delete postAccess().dataset.permission],
    ['closed post', () => { postAccess().dataset.open = 'false'; }],
    ['locked post', () => { postAccess().dataset.locked = 'true'; }],
    ['archived post', () => { postAccess().dataset.archived = 'true'; }],
    ['unknown lock state', () => delete postAccess().dataset.locked],
    ['unknown archive state', () => delete postAccess().dataset.archived],
    ['missing starter proof', () => postStarter().remove()],
    ['starter permalink without matching identity', () => { postStarter().dataset.message = f.first; }],
    ['starter from a sibling post', () => { postStarter().dataset.channel = siblingPost; }]
  ]) {
    await test('forum review rejects ' + label, () => {
      f.reset(forumKind);
      f.addReaction(f.addRow(f.first));
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(saved(f.first), [false, ['wave/normal']]);
    });
  }

  for (const operation of ['message', 'reaction']) {
    const react = operation === 'reaction';
    const author = react ? f.peer : f.operator;
    const reviewed = [react ? postReaction : postMessage];
    await test('forum ' + operation + ' excludes both starter IDs despite ordinary reply markers', () => {
      f.reset(forumKind, true);
      for (const starter of [f.postId, f.starterId]) f.addReaction(f.addRow(starter, author));
      const row = f.addRow(f.first, author);
      if (react) f.addReaction(row);
      review();
      equal(threadTargets(), reviewed);
      confirm();
      clock.drain();
      states('complete', 'confirmed');
      equal(f.ledger, react ? [postClick('reaction', f.first, 'wave', 'normal')] : postDeletion);
      equal([saved(f.postId), saved(f.starterId), saved(f.first)],
        [[false, ['wave/normal']], [false, ['wave/normal']], [!react, []]]);
    });

    for (const starter of [f.postId, f.starterId]) {
      await test('forum ' + operation + ' refuses a reviewed row recycled to starter ' + starter, () => {
        f.reset(forumKind);
        const row = stage('delay', operation);
        row.dataset.message = starter;
        row.querySelector('[aria-label="Message link"]').href = f.path + '/' + starter;
        const ctx = ConversationEvidence.context(f.panel);
        const filters = ConversationEvidence.filters(f.settings);
        equal(ConversationEvidence.resolve(ctx, { ...run.targets[0], message: starter }, filters), null);
        clock.drain();
        states('stalled', 'blocked');
        equal(threadTargets(), reviewed);
        equal(f.ledger, []);
        equal(saved(f.first), [false, react ? ['wave/normal'] : []]);
      });
    }
  }

  for (const [phase, label, clicksBefore] of [
    ['hover', 'More actions', 0], ['menu', 'Delete message', 1], ['dialog', 'Confirm delete message', 2]
  ]) {
    for (const [key, value] of [
      ['action', 'delete-post'], ['action', 'archive-post'], ['operationScope', 'forum-card'],
      ['parent', otherChannel], ['channel', siblingPost]
    ]) {
      await test('forum ' + phase + ' refuses a control with ' + key + '=' + value, () => {
        f.reset(forumKind, true);
        stage(phase);
        const control = f.scene.querySelector('button[aria-label="' + label + '"]');
        control.dataset[key] = value;
        if (key === 'action') control.onclick = () => f.ledger.push(postClick(value, f.postId));
        clock.drain();
        states('stalled', 'blocked');
        equal(threadTargets(), [postMessage]);
        equal(f.ledger, postDeletion.slice(0, clicksBefore));
        equal(saved(f.first), [false, []]);
      });
    }
  }

  for (const [role, phase, clicksBefore] of [['menu', 'menu', 1], ['dialog', 'dialog', 2], ['status', 'outcome', 3]]) {
    for (const [key, value] of [['parent', otherChannel], ['channel', siblingPost], ['operationScope', 'forum-card']]) {
      await test('forum ' + role + ' ignores ' + key + '=' + value + ' with otherwise matching reply identity', () => {
        f.reset(forumKind);
        f.addRow(f.second);
        const row = f.addRow(f.first);
        f.historyList().prepend(row);
        review();
        confirm();
        while (run.state.phase !== phase && run.state.mode === 'running') clock.step();
        equal([run.state.mode, run.state.phase], ['running', phase]);
        f.scene.querySelector('[role="' + role + '"]').dataset[key] = value;
        clock.drain();
        if (phase === 'outcome') {
          run.resume();
          run.skip();
        }
        states('stalled', phase === 'outcome' ? 'unknown' : 'blocked', 'pending');
        equal(threadTargets(), [postMessage, postTarget(f.second, f.operator, 'River', 'message')]);
        equal(f.ledger, postDeletion.slice(0, clicksBefore));
        equal([saved(f.first), saved(f.second)], [[phase === 'outcome', []], [false, []]]);
      });
    }
  }

  for (const [label, mutate] of [
    ['transient post change', result => { result.dataset.channel = siblingPost; result.dataset.channel = f.postId; }],
    ['same-ID replacement', result => result.replaceWith(result.cloneNode(true))]
  ]) {
    await test('forum deletion keeps an uncertain outcome after a receipt ' + label, () => {
      f.reset(forumKind);
      stage('outcome');
      mutate(f.scene.querySelector('[role="status"]'));
      clock.drain();
      run.resume();
      run.skip();
      states('stalled', 'unknown');
      equal(threadTargets(), [postMessage]);
      equal(f.ledger, postDeletion);
      equal(saved(f.first), [true, []]);
    });
  }

  for (const [key, invalid] of [['open', 'false'], ['access', 'denied'], ['permission', 'denied'], ['locked', 'true'], ['archived', 'true']]) {
    for (const [phase, clicksBefore] of [['review', 0], ['dialog', 2], ['outcome', 3]]) {
      await test('forum invalidates ' + phase + ' after ' + key + (phase === 'review' ? ' changes' : ' changes and returns'), () => {
        f.reset(forumKind, false, { layout: 'forum-gallery' });
        if (phase === 'review') {
          f.addRow(f.first);
          review();
        } else stage(phase);
        const original = postAccess().dataset[key];
        postAccess().dataset[key] = invalid;
        if (phase !== 'review') postAccess().dataset[key] = original;
        if (phase === 'review') equal(run.confirm(true, true, 'DELETE'), false);
        clock.drain();
        clock.fireCancelled();
        run.resume();
        run.skip();
        states('stopped', phase === 'outcome' ? 'unknown' : 'pending');
        equal(threadTargets(), [postMessage]);
        equal(f.ledger, postDeletion.slice(0, clicksBefore));
        equal(saved(f.first), [phase === 'outcome', []]);
      });
    }
  }

  await test('forum list cannot review; opening a post requires a new review after each closure', () => {
    f.reset(forumKind);
    f.addRow(f.first);
    const pane = postPane();
    const listing = pane.parentElement;
    const selected = selectedLink();
    const parent = forumParent();
    function showListing() {
      pane.remove();
      selected.removeAttribute('aria-current');
      parent.setAttribute('aria-current', 'page');
    }
    function showPost() {
      parent.removeAttribute('aria-current');
      selected.setAttribute('aria-current', 'page');
      listing.append(pane);
    }
    showListing();
    equal(review(), null);
    showPost();
    review();
    equal(threadTargets(), [postMessage]);
    confirm();
    showListing();
    showPost();
    clock.drain();
    states('stopped', 'pending');
    equal(f.ledger, []);
    equal(saved(f.first), [false, []]);
    review();
    equal(threadTargets(), [postMessage]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, postDeletion);
    equal(saved(f.first), [true, []]);
  });

  await test('forum navigation to an identically titled post invalidates a paused run on the same listing route', () => {
    f.reset(forumKind, true, { layout: 'forum-gallery' });
    stage('dialog');
    run.pause();
    const title = selectedLink().textContent;
    const pane = postPane();
    for (const element of [selectedLink(), pane, ...pane.querySelectorAll('[data-channel]'),
      f.scene.querySelector('[aria-label="Message actions layer"]')]) element.dataset.channel = siblingPost;
    selectedLink().href = '/channels/' + f.server + '/' + siblingPost;
    for (const link of pane.querySelectorAll('a[aria-label="Post starter"], a[aria-label="Message link"]')) {
      link.href = link.getAttribute('href').replace('/' + f.postId + '/', '/' + siblingPost + '/');
    }
    run.resume();
    clock.fireCancelled();
    clock.drain();
    states('stopped', 'pending');
    equal(threadTargets(), [postMessage]);
    equal(f.ledger, postDeletion.slice(0, 2));
    equal(saved(f.first), [false, []]);
    equal(selectedLink().textContent, title);
    review();
    const siblingTarget = [forumKind, f.server, f.channel, siblingPost, ...postMessage.slice(4)];
    equal(threadTargets(), [siblingTarget]);
    equal(run.conversation.channel, siblingPost);
    equal(run.conversation.title, title);

    f.reset(forumKind, true, { layout: 'forum-gallery', post: siblingPost });
    f.addRow(f.first);
    review();
    equal(threadTargets(), [siblingTarget]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, ['more', 'menu', 'confirm'].map(action => [action, f.server, f.channel, siblingPost, f.operator, f.first]));
    equal(saved(f.first), [true, []]);
  });

  for (const [label, mutate] of [
    ['competing post pane', () => {
      const sibling = document.createElement('aside');
      postPane().after(sibling);
      sibling.dataset.pane = 'forum-post';
      sibling.dataset.pane = 'post-preview';
    }],
    ['competing reply list', () => {
      const list = f.historyList().cloneNode();
      f.historyList().after(list);
      list.remove();
    }],
    ['competing parent link', () => {
      const link = document.createElement('a');
      forumParent().after(link);
      link.setAttribute('aria-label', 'Forum parent');
      link.removeAttribute('aria-label');
    }],
    ['transient starter identity', () => { postStarter().dataset.message = f.first; postStarter().dataset.message = f.starterId; }],
    ['transient parent route', () => {
      const route = location.hash;
      history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel);
      history.replaceState(null, '', route);
    }]
  ]) {
    await test('forum stops a paused deletion on ' + label, () => {
      f.reset(forumKind);
      stage('dialog');
      run.pause();
      mutate();
      run.resume();
      clock.fireCancelled();
      clock.drain();
      states('stopped', 'pending');
      equal(threadTargets(), [postMessage]);
      equal(f.ledger, postDeletion.slice(0, 2));
      equal(saved(f.first), [false, []]);
    });
  }

  await test('forum review freezes inclusive local dates and excludes late replies and reactions', () => {
    f.reset(forumKind);
    const start = '2026-03-08T05:00:00.000Z';
    const end = '2026-03-09T03:59:59.999Z';
    f.addRow(third, f.operator, 'River', '2026-03-08T04:59:59.999Z');
    f.addRow(f.first, f.operator, 'River', start);
    const retained = f.addRow(f.second, f.peer, 'River', end);
    f.addReaction(retained);
    f.addReaction(retained, 'sparkle', 'super');
    f.addReaction(f.addRow(fourth, f.peer, 'River', '2026-03-09T04:00:00.000Z'));
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    const reviewed = [postTarget(f.first, f.operator, 'River', 'message', '', '', start),
      postTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal', end),
      postTarget(f.second, f.peer, 'River', 'reaction', 'sparkle', 'super', end)];
    equal(threadTargets(), reviewed);
    const late = '300000000000040';
    f.addRow(late, f.operator, 'River', start);
    f.addReaction(retained, 'heart');
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed', 'confirmed');
    equal(threadTargets(), reviewed);
    equal(f.ledger, [...postDeletion, postClick('reaction', f.second, 'wave', 'normal'),
      postClick('reaction', f.second, 'sparkle', 'super')]);
    equal([f.first, f.second, third, fourth, late].map(saved),
      [[true, []], [false, ['heart/normal']], [false, []], [false, ['wave/normal']], [false, []]]);
  });

  for (const [label, mutate] of [
    ['replaced row with identical evidence', row => row.replaceWith(row.cloneNode(true))],
    ['transient post role', row => { row.dataset.postRole = 'card'; row.dataset.postRole = 'reply'; }],
    ['transient post ID', row => { row.dataset.channel = siblingPost; row.dataset.channel = f.postId; }]
  ]) {
    await test('forum refuses ' + label + ' before final message confirmation', () => {
      f.reset(forumKind);
      mutate(stage('dialog'));
      clock.drain();
      states('stalled', 'blocked');
      equal(threadTargets(), [postMessage]);
      equal(f.ledger, postDeletion.slice(0, 2));
      equal(saved(f.first), [false, []]);
    });
  }

  for (const [key, invalid] of [['channel', siblingPost], ['parent', otherChannel], ['operationScope', 'forum-card']]) {
    for (const phase of ['delay', 'outcome']) {
      await test('forum reaction ' + phase + ' rejects a transient ' + key + ' conflict', () => {
        f.reset(forumKind);
        const chip = stage(phase, 'reaction').querySelector('[data-action="toggle-own-reaction"]');
        const original = chip.dataset[key];
        chip.dataset[key] = invalid;
        chip.dataset[key] = original;
        clock.drain();
        states('stalled', phase === 'outcome' ? 'unknown' : 'blocked');
        if (phase === 'outcome') {
          run.resume();
          run.skip();
        }
        equal(threadTargets(), [postReaction]);
        equal(f.ledger, phase === 'outcome' ? [postClick('reaction', f.first, 'wave', 'normal')] : []);
        equal(saved(f.first), [false, phase === 'outcome' ? [] : ['wave/normal']]);
      });
    }
  }

  await test('forum stops after reaction dispatch and access loss without touching a second reply', () => {
    f.reset(forumKind);
    f.addReaction(f.addRow(f.first, f.peer));
    f.addRow(f.second);
    f.behavior.reaction = chip => {
      postAccess().dataset.access = 'denied';
      postAccess().dataset.access = 'granted';
      chip.setAttribute('aria-pressed', 'false');
    };
    review();
    confirm();
    clock.drain();
    clock.fireCancelled();
    run.resume();
    run.skip();
    states('stopped', 'unknown', 'pending');
    equal(threadTargets(), [postReaction, postTarget(f.second, f.operator, 'River', 'message')]);
    equal(f.ledger, [postClick('reaction', f.first, 'wave', 'normal')]);
    equal([saved(f.first), saved(f.second)], [[false, ['wave/normal']], [false, []]]);
  });

  const voiceKind = 'voice-chat';
  const voicePane = () => f.historyList().parentElement;
  const voiceToggle = () => f.scene.querySelector('[aria-label="Voice text chat"]');
  const voiceAccess = () => f.scene.querySelector('[aria-label="Voice chat access"]');
  const voiceCall = () => f.scene.querySelector('[aria-label="Voice call"]');
  const voicePaneId = channel => 'voice-chat-' + channel;

  function voiceTarget(...args) {
    return [voiceKind, voicePaneId(f.channel), ...serverTarget(...args)];
  }

  function voiceTargets() {
    return run.targets.map(t => [t.conversationKind, t.chatPaneId, t.server, t.channel, t.operatorId, t.message,
      t.author, t.name, t.time, t.kind, t.emoji || '', t.variant || '']);
  }

  function voiceClick(action, message = f.first, ...details) {
    return [action, f.server, f.channel, f.operator, voicePaneId(f.channel), message, ...details];
  }

  const voiceDeletion = ['more', 'menu', 'confirm'].map(action => voiceClick(action));
  const voiceMessage = voiceTarget(f.first, f.operator, 'River', 'message');
  const voiceReaction = voiceTarget(f.first, f.peer, 'River', 'reaction', 'wave', 'normal');

  for (const connected of [false, true]) {
    for (const manageMessages of [false, true]) {
      await test('voice text scope with call connected=' + connected + ' and Manage Messages=' + manageMessages, () => {
        f.reset(voiceKind, manageMessages, { connected });
        const other = selectedLink().cloneNode(true);
        other.removeAttribute('aria-current');
        other.href = '/channels/' + f.server + '/' + otherChannel;
        other.dataset.channel = otherChannel;
        selectedLink().after(other);
        equal(other.textContent, selectedLink().textContent);
        equal(voiceCall().dataset.connected, String(connected));
        f.addReaction(f.addRow(f.first));
        const peerRow = f.addRow(f.second, f.peer);
        f.addReaction(peerRow);
        f.addReaction(peerRow, 'heart').dataset.account = f.peer;
        f.addReaction(peerRow, 'star').dataset.operationScope = 'voice-call';
        f.addReaction(peerRow, 'moon', 'normal', false);
        f.addRow(third, f.operator, 'river');
        f.addRow(fourth, f.operator, 'River ');
        for (const [index, label] of ['Message history', 'Call participants', 'Message previews'].entries()) {
          const row = f.addRow(String(300000000000030 + index));
          f.addReaction(row);
          f.scene.querySelector('ol[aria-label="' + label + '"]').append(row);
        }
        review();
        equal(run.conversation, { kind: voiceKind, server: f.server, channel: f.channel, operator: f.operator,
          chatPaneId: voicePaneId(f.channel), title: f.voiceTitle });
        const reviewed = [voiceMessage, voiceTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')];
        equal(voiceTargets(), reviewed);
        confirm();
        clock.step();
        voiceCall().dataset.connected = String(!connected);
        clock.drain();
        equal(voiceTargets(), reviewed);
        states('complete', 'confirmed', 'confirmed');
        equal(f.ledger, [...voiceDeletion, voiceClick('reaction', f.second, 'wave', 'normal')]);
        equal([...f.records.keys()].map(saved), [
          [true, ['wave/normal']], [false, ['heart/normal', 'star/normal']], [false, []], [false, []],
          [false, ['wave/normal']], [false, ['wave/normal']], [false, ['wave/normal']]
        ]);
      });
    }
  }

  await test('voice name filter preserves whitespace in the requested Display Name', () => {
    f.reset(voiceKind);
    f.addRow(f.first);
    f.addRow(f.second, f.operator, 'River ');
    review({ ...f.settings, displayName: 'River ' });
    equal(voiceTargets(), [voiceTarget(f.second, f.operator, 'River ', 'message')]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, ['more', 'menu', 'confirm'].map(action => voiceClick(action, f.second)));
    equal([saved(f.first), saved(f.second)], [[false, []], [true, []]]);
  });

  await test('voice review excludes system and call rows, copies, publications and ambiguous messages', () => {
    f.reset(voiceKind, true);
    const excluded = [
      row => { row.dataset.kind = 'system'; },
      row => { row.dataset.chatRole = 'call-notification'; },
      row => { row.dataset.chatRole = 'preview'; },
      row => { row.dataset.provenance = 'copied'; },
      row => { row.dataset.publication = 'published'; },
      row => delete row.dataset.chatRole,
      row => { row.dataset.channel = otherChannel; },
      row => { row.querySelector('[aria-label="Author"]').remove(); },
      row => row.after(row.cloneNode(true))
    ];
    for (const [index, mutate] of excluded.entries()) {
      const row = f.addRow(String(300000000000030 + index));
      f.addReaction(row);
      mutate(row);
    }
    review();
    equal(voiceTargets(), []);
    equal(run.confirm(true, true, 'DELETE'), false);
    equal(f.ledger, []);
    equal([...f.records.keys()].map(saved), excluded.map(() => [false, ['wave/normal']]));
  });

  await test('voice reactions reject duplicate variants and wrong channel or operator evidence', () => {
    f.reset(voiceKind);
    const row = f.addRow(f.first, f.peer);
    f.addReaction(row);
    f.addReaction(row);
    f.addReaction(row, 'heart').dataset.channel = otherChannel;
    f.addReaction(row, 'star').dataset.account = f.peer;
    f.addReaction(row, 'sparkle', 'super');
    review();
    equal(voiceTargets(), [voiceTarget(f.first, f.peer, 'River', 'reaction', 'sparkle', 'super')]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, [voiceClick('reaction', f.first, 'sparkle', 'super')]);
    equal(saved(f.first), [false, ['wave/normal', 'heart/normal', 'star/normal']]);
  });

  for (const [label, mutate] of [
    ['missing voice kind', () => delete selectedLink().dataset.kind],
    ['missing selected server', () => f.scene.querySelector('[aria-label="Selected server"]').remove()],
    ['missing operator', () => f.scene.querySelector('[aria-label="Current account"]').removeAttribute('href')],
    ['missing toggle', () => voiceToggle().remove()],
    ['unexpanded toggle', () => voiceToggle().setAttribute('aria-expanded', 'false')],
    ['wrong toggle scope', () => { voiceToggle().dataset.channel = otherChannel; }],
    ['wrong toggle linkage', () => voiceToggle().setAttribute('aria-controls', 'other-pane')],
    ['ambiguous pane ID', () => {
      const decoy = document.createElement('div');
      decoy.id = voicePane().id;
      voicePane().after(decoy);
    }],
    ['wrong selected channel', () => { selectedLink().href = '/channels/' + f.server + '/' + otherChannel; }],
    ['wrong pane channel', () => { voicePane().dataset.channel = otherChannel; }],
    ['wrong header channel', () => { voicePane().querySelector('header').dataset.channel = otherChannel; }],
    ['missing history identity', () => delete f.historyList().dataset.channel],
    ['wrong history server', () => { f.historyList().dataset.server = otherServer; }],
    ['ambiguous history', () => f.historyList().after(f.historyList().cloneNode())],
    ['second chat pane', () => {
      const pane = voicePane().cloneNode();
      pane.id = 'competing-chat';
      pane.dataset.channel = otherChannel;
      voicePane().after(pane);
    }],
    ['pane under call controls', () => voiceCall().append(voicePane())],
    ['wrong result area', () => { voicePane().querySelector('[aria-label="Action results"]').dataset.channel = otherChannel; }],
    ['action layer outside chat', () => voiceCall().append(voicePane().querySelector('[aria-label="Message actions layer"]'))],
    ['access for another operator', () => { voiceAccess().dataset.account = f.peer; }],
    ['missing access evidence', () => delete voiceAccess().dataset.access],
    ['unknown permission', () => { voiceAccess().dataset.permission = 'unknown'; }],
    ['closed pane access', () => { voiceAccess().dataset.open = 'false'; }]
  ]) {
    await test('voice review rejects ' + label, () => {
      f.reset(voiceKind, true, { connected: true });
      f.addRow(f.first);
      mutate();
      equal(review(), null);
      equal(f.ledger, []);
      equal(saved(f.first), [false, []]);
    });
  }

  for (const [phase, prefix] of [['review', 0], ['delay', 0], ['menu', 1], ['dialog', 2], ['outcome', 3]]) {
    for (const [label, mutate] of [
      ['permission loss', () => {
        voiceAccess().dataset.permission = 'denied';
        voiceAccess().dataset.permission = 'granted';
      }],
      ['chat closure', () => {
        voiceToggle().setAttribute('aria-expanded', 'false');
        voiceToggle().setAttribute('aria-expanded', 'true');
      }],
      ['channel conflict', () => {
        f.historyList().dataset.channel = otherChannel;
        f.historyList().dataset.channel = f.channel;
      }]
    ]) {
      await test('voice invalidates ' + phase + ' after transient ' + label, () => {
        f.reset(voiceKind);
        if (phase === 'review') {
          f.addRow(f.first);
          review();
        } else {
          stage(phase);
        }
        mutate();
        if (phase === 'review') equal(run.confirm(true, true, 'DELETE'), false);
        clock.drain();
        clock.fireCancelled();
        run.resume();
        run.skip();
        states('stopped', phase === 'outcome' ? 'unknown' : 'pending');
        equal(voiceTargets(), [voiceMessage]);
        equal(f.ledger, voiceDeletion.slice(0, prefix));
        equal(saved(f.first), [phase === 'outcome', []]);
      });
    }
  }

  await test('voice navigation to an identical channel title expires a paused review', () => {
    f.reset(voiceKind);
    stage('delay');
    run.pause();
    const prior = run;
    const old = selectedLink();
    const next = old.cloneNode(true);
    next.dataset.channel = otherChannel;
    next.href = '/channels/' + f.server + '/' + otherChannel;
    old.replaceWith(next);
    history.replaceState(null, '', '#' + next.getAttribute('href'));
    run.resume();
    clock.fireCancelled();
    states('stopped', 'pending');
    equal(voiceTargets(), [voiceMessage]);
    equal([next.textContent, f.ledger, saved(f.first)], [f.voiceTitle, [], [false, []]]);
    equal(review(), null);
    f.reset(voiceKind, false, { voiceChannel: otherChannel });
    f.addRow(f.first);
    review();
    const expected = voiceMessage.slice();
    expected[1] = voicePaneId(otherChannel);
    expected[3] = otherChannel;
    equal(voiceTargets(), [expected]);
    equal(prior.confirm(true, true, 'DELETE'), false);
  });

  await test('voice competing chat inserted and removed invalidates a paused run', () => {
    f.reset(voiceKind);
    stage('delay');
    run.pause();
    const pane = voicePane().cloneNode();
    pane.id = 'competing-chat';
    voicePane().after(pane);
    pane.remove();
    run.resume();
    clock.fireCancelled();
    states('stopped', 'pending');
    equal(voiceTargets(), [voiceMessage]);
    equal([f.ledger, saved(f.first)], [[], [false, []]]);
  });

  await test('voice chat pane removal and reopening requires a fresh review', () => {
    f.reset(voiceKind);
    f.addRow(f.first);
    review();
    const pane = voicePane();
    const parent = pane.parentElement;
    pane.remove();
    equal(run.confirm(true, true, 'DELETE'), false);
    states('stopped', 'pending');
    parent.append(pane);
    review();
    equal(voiceTargets(), [voiceMessage]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal(f.ledger, voiceDeletion);
    equal(saved(f.first), [true, []]);
  });

  for (const [phase, label, prefix, voiceAction] of [
    ['hover', 'More actions', 0, 'join-call'],
    ['menu', 'Delete message', 1, 'remove-participant'],
    ['dialog', 'Confirm delete message', 2, 'leave-call']
  ]) {
    for (const [key, value] of [['action', voiceAction], ['channel', otherChannel], ['chatPane', 'other-pane']]) {
      await test('voice refuses ' + phase + ' control with wrong ' + key, () => {
        f.reset(voiceKind, true, { connected: true });
        stage(phase);
        const control = f.scene.querySelector('button[aria-label="' + label + '"]');
        control.dataset[key] = value;
        control.onclick = () => f.ledger.push(voiceClick(voiceAction));
        clock.drain();
        states('stalled', 'blocked');
        equal(voiceTargets(), [voiceMessage]);
        equal(f.ledger, voiceDeletion.slice(0, prefix));
        equal(saved(f.first), [false, []]);
      });
    }
  }

  for (const [phase, role, prefix] of [['menu', 'menu', 1], ['dialog', 'dialog', 2], ['outcome', 'status', 3]]) {
    await test('voice rejects ' + role + ' evidence moved outside the chat', () => {
      f.reset(voiceKind);
      stage(phase);
      voiceCall().append(f.scene.querySelector('[role="' + role + '"]'));
      clock.drain();
      states('stalled', phase === 'outcome' ? 'unknown' : 'blocked');
      equal(voiceTargets(), [voiceMessage]);
      equal(f.ledger, voiceDeletion.slice(0, prefix));
      equal(saved(f.first), [phase === 'outcome', []]);
    });
  }

  await test('voice freezes local date boundaries and retained reactions', () => {
    f.reset(voiceKind);
    const start = '2026-03-08T05:00:00.000Z';
    const end = '2026-03-09T03:59:59.999Z';
    f.addRow(third, f.operator, 'River', '2026-03-08T04:59:59.999Z');
    f.addRow(f.first, f.operator, 'River', start);
    const retained = f.addRow(f.second, f.peer, 'River', end);
    f.addReaction(retained);
    f.addReaction(retained, 'sparkle', 'super');
    f.addReaction(f.addRow(fourth, f.peer, 'River', '2026-03-09T04:00:00.000Z'));
    review({ ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' });
    const reviewed = [voiceTarget(f.first, f.operator, 'River', 'message', '', '', start),
      voiceTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal', end),
      voiceTarget(f.second, f.peer, 'River', 'reaction', 'sparkle', 'super', end)];
    equal(voiceTargets(), reviewed);
    const late = '300000000000040';
    f.addRow(late, f.operator, 'River', start);
    f.addReaction(retained, 'heart');
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed', 'confirmed');
    equal(voiceTargets(), reviewed);
    equal(f.ledger, [...voiceDeletion, voiceClick('reaction', f.second, 'wave', 'normal'),
      voiceClick('reaction', f.second, 'sparkle', 'super')]);
    equal([f.first, f.second, third, fourth, late].map(saved),
      [[true, []], [false, ['heart/normal']], [false, []], [false, ['wave/normal']], [false, []]]);
  });

  for (const [label, mutate] of [
    ['replaced row', row => row.replaceWith(row.cloneNode(true))],
    ['transient call notification', row => { row.dataset.chatRole = 'call-notification'; row.dataset.chatRole = 'message'; }],
    ['transient copied history', row => { row.dataset.provenance = 'copied'; row.dataset.provenance = 'local-source'; }]
  ]) {
    await test('voice confirmation refuses ' + label, () => {
      f.reset(voiceKind);
      mutate(stage('dialog'));
      clock.drain();
      states('stalled', 'blocked');
      equal(voiceTargets(), [voiceMessage]);
      equal(f.ledger, voiceDeletion.slice(0, 2));
      equal(saved(f.first), [false, []]);
    });
  }

  for (const [phase, press] of [['delay', 'true'], ['outcome', 'false']]) {
    for (const [key, conflict, restored] of [
      ['data-chat-pane', 'other-pane', voicePaneId(f.channel)],
      ['aria-pressed', String(press === 'false'), press]
    ]) {
      await test('voice reaction ' + phase + ' rejects transient ' + key + ' conflict', () => {
        f.reset(voiceKind);
        const chip = stage(phase, 'reaction').querySelector('[data-action="toggle-own-reaction"]');
        chip.setAttribute(key, conflict);
        chip.setAttribute(key, restored);
        clock.drain();
        states('stalled', phase === 'outcome' ? 'unknown' : 'blocked');
        equal(voiceTargets(), [voiceReaction]);
        equal(f.ledger, phase === 'outcome' ? [voiceClick('reaction', f.first, 'wave', 'normal')] : []);
        equal(saved(f.first), [false, phase === 'outcome' ? [] : ['wave/normal']]);
      });
    }
  }

  await test('voice deletion with a transient wrong-chat receipt stays unknown and stops the queue', () => {
    f.reset(voiceKind);
    f.addRow(f.first);
    f.addReaction(f.addRow(f.second, f.peer));
    review();
    confirm();
    while (run.state.phase !== 'outcome') clock.step();
    const receipt = voicePane().querySelector('[role="status"]');
    receipt.dataset.chatPane = 'other-pane';
    receipt.dataset.chatPane = voicePaneId(f.channel);
    clock.drain();
    run.resume();
    run.skip();
    states('stalled', 'unknown', 'pending');
    equal(voiceTargets(), [voiceMessage, voiceTarget(f.second, f.peer, 'River', 'reaction', 'wave', 'normal')]);
    equal(f.ledger, voiceDeletion);
    equal([saved(f.first), saved(f.second)], [[true, []], [false, ['wave/normal']]]);
  });

  await test('voice reaction with access loss after dispatch stays unknown and stops the queue', () => {
    f.reset(voiceKind);
    f.addReaction(f.addRow(f.first, f.peer));
    f.addRow(f.second);
    f.behavior.reaction = chip => {
      voiceAccess().dataset.access = 'denied';
      chip.setAttribute('aria-pressed', 'false');
    };
    review();
    confirm();
    clock.drain();
    clock.fireCancelled();
    run.resume();
    run.skip();
    states('stopped', 'unknown', 'pending');
    equal(voiceTargets(), [voiceReaction, voiceTarget(f.second, f.operator, 'River', 'message')]);
    equal(f.ledger, [voiceClick('reaction', f.first, 'wave', 'normal')]);
    equal([saved(f.first), saved(f.second)], [[false, ['wave/normal']], [false, []]]);
  });

  const permission = () => f.scene.querySelector('[aria-label="Effective Manage Messages"]');
  const control = id => document.getElementById(id);
  const moderatorSettings = (selectedAuthors = [], extra = {}) => ({
    ...f.settings, moderator: true, selectedAuthors, ...extra
  });
  const moderatorConfirm = () => run.confirm(true, true, 'DELETE', true, 'MODERATOR DELETE');

  for (const kind of ['one-to-one', 'group-dm', 'server-announcement', 'public-thread',
    'private-thread', 'forum-post', 'voice-chat', 'unknown']) {
    await test('moderator unavailable in ' + kind, () => {
      f.reset(kind, true);
      f.addRow(f.first, f.peer);
      equal(review(moderatorSettings([f.peer])), null);
      equal([control('moderator').disabled, control('moderator').checked, f.ledger], [true, false, []]);
    });
  }

  for (const [label, change] of [
    ['missing', el => el.remove()],
    ['ambiguous', el => el.after(el.cloneNode(true))],
    ['wrong operator', el => { el.dataset.account = f.peer; }],
    ['wrong channel', el => { el.dataset.channel = otherChannel; }],
    ['wrong server', el => { el.dataset.server = otherServer; }],
    ['hidden', el => { el.hidden = true; }],
    ['denied override', el => { el.dataset.effective = 'denied'; }],
    ['conflicting visible text', el => { el.textContent = 'Manage Messages denied'; }]
  ]) {
    await test('moderator authority ' + label + ' with privileged controls', () => {
      f.reset('server-text', true);
      f.addRow(f.first, f.peer);
      change(permission());
      equal(review(moderatorSettings([f.peer])), null);
      equal([control('moderator').disabled, f.ledger, saved(f.first)], [true, [], [false, []]]);
    });
  }

  for (const [label, change] of [
    ['missing account link', row => row.querySelector('[aria-label="Author"]').removeAttribute('href')],
    ['missing author', row => row.querySelector('[aria-label="Author"]').remove()],
    ['conflicting channel', row => { row.dataset.channel = otherChannel; }],
    ['missing message and author identity', row => {
      delete row.dataset.message;
      row.querySelector('[aria-label="Author"]').removeAttribute('href');
    }],
    ['missing row identity', row => { delete row.dataset.author; }],
    ['conflicting account IDs', row => { row.dataset.author = f.operator; }],
    ['two profiles', row => {
      const author = row.querySelector('[aria-label="Author"]');
      const copy = author.cloneNode(true);
      copy.href = '/users/' + f.member;
      author.after(copy);
    }],
    ['duplicated message ID', row => row.after(row.cloneNode(true))]
  ]) {
    await test('moderator unresolved matching row · ' + label, () => {
      f.reset('server-text', true);
      f.addRow(f.first, f.member);
      change(f.addRow(f.second, f.peer));
      review(moderatorSettings([f.member]));
      equal(run.moderator.unresolved, true);
      equal(moderatorConfirm(), false);
      states('review', 'pending');
      equal([scopedTargets(), f.ledger], [[serverTarget(f.first, f.member, 'River', 'message')], []]);
    });
  }

  for (const selection of [[f.peer], [f.member, f.peer]]) {
    await test('moderator exact selection · ' + selection.join(' '), () => {
      f.reset('server-text', true);
      const name = ' River ';
      f.addRow(f.first, f.peer, name);
      f.addRow(f.second, f.peer, name);
      const other = f.addRow(third, f.member, name);
      f.addReaction(other, 'star');
      f.addReaction(other, 'heart').dataset.account = f.member;
      f.addRow(fourth, f.peer, 'River');
      f.addRow('300000000000005', f.peer, ' river ');
      f.addRow('300000000000006', f.peer, name, '2026-03-09T12:00:00Z');
      const selected = [...selection];
      review(moderatorSettings(selected, { displayName: name, rangeMode: 'date',
        fromDate: '2026-03-08', toDate: '2026-03-08' }));
      selected.length = 0;
      equal(run.moderator, {
        permission: { server: f.server, channel: f.channel, operator: f.operator, name: 'Manage Messages', effective: 'granted' },
        authors: [{ id: f.peer, count: 2 }, { id: f.member, count: 1 }], selectedAuthors: selection, unresolved: false
      });
      equal([run.moderator, run.moderator.permission, run.moderator.authors, ...run.moderator.authors,
        run.moderator.selectedAuthors, run.targets, ...run.targets].every(Object.isFrozen), true);
      const both = selection.includes(f.member);
      equal(scopedTargets(), [serverTarget(f.first, f.peer, name, 'message'), serverTarget(f.second, f.peer, name, 'message'),
        both ? serverTarget(third, f.member, name, 'message') : serverTarget(third, f.member, name, 'reaction', 'star', 'normal')]);
      equal(moderatorConfirm(), true);
      clock.drain();
      states('complete', 'confirmed', 'confirmed', 'confirmed');
      equal(f.ledger, [...deletionLedger(f.first), ...deletionLedger(f.second),
        ...(both ? deletionLedger(third) : [['reaction', third, 'star', 'normal']])]);
      equal([saved(third), saved(fourth)], [[both, both ? ['star/normal', 'heart/normal'] : ['heart/normal']], [false, []]]);
      equal(control('moderator').checked, false);
    });
  }

  await test('moderator opt-in and selection never carry into a new normal run', () => {
    f.reset('server-text', true);
    f.addRow(f.first, f.peer);
    const mismatch = f.addRow(f.second, f.operator, 'River ');
    f.addReaction(mismatch);
    review(moderatorSettings([f.peer]));
    review();
    equal([control('moderator').checked, run.moderator], [false, false]);
    equal(scopedTargets(), [serverTarget(f.second, f.operator, 'River ', 'reaction', 'wave', 'normal')]);
    confirm();
    clock.drain();
    states('complete', 'confirmed');
    equal([f.ledger, saved(f.first)], [[['reaction', f.second, 'wave', 'normal']], [false, []]]);
  });

  await test('moderator requires explicit identified authors and every confirmation', () => {
    f.reset('server-text', true);
    f.addRow(f.first, f.peer);
    f.addReaction(f.addRow(f.second, f.member, 'Other'));
    review(moderatorSettings());
    equal(moderatorConfirm(), false);
    equal(review(moderatorSettings([f.operator])), null);
    review(moderatorSettings([f.peer]));
    for (const args of [
      [true, true, 'DELETE'], [true, true, 'DELETE', false, 'MODERATOR DELETE'],
      [true, true, 'DELETE', true, 'moderator delete'], [true, true, 'DELETE', true, 'MODERATOR DELETE '],
      [false, true, 'DELETE', true, 'MODERATOR DELETE'], [true, false, 'DELETE', true, 'MODERATOR DELETE'],
      [true, true, 'delete', true, 'MODERATOR DELETE']
    ]) equal(run.confirm(...args), false);
    states('review', 'pending', 'pending');
    equal(f.ledger, []);
  });

  const phaseClicks = { review: 0, delay: 0, hover: 0, menu: 1, dialog: 2, outcome: 3 };
  for (const phase of Object.keys(phaseClicks)) {
    for (const [reason, mutate] of [
      ['mode changed', () => {
        control('moderator').checked = false;
        control('moderator').dispatchEvent(new Event('input', { bubbles: true }));
      }],
      ['author selection changed', () => {
        const author = control('authors').querySelector('input:checked');
        author.checked = false;
        author.dispatchEvent(new Event('input', { bubbles: true }));
      }],
      ['effective permission lost and restored', () => {
        permission().dataset.effective = 'denied';
        permission().dataset.effective = 'granted';
      }],
      ['conflicting author restored', () => {
        const row = f.historyList().lastElementChild;
        row.dataset.author = f.operator;
        row.dataset.author = f.peer;
      }]
    ]) {
      await test('moderator ' + phase + ' · ' + reason, async () => {
        f.reset('server-text', true);
        f.addRow(f.first, f.peer);
        f.addRow(f.second, f.peer);
        f.behavior.confirm = () => {};
        review(moderatorSettings([f.peer]));
        if (phase !== 'review') {
          equal(moderatorConfirm(), true);
          while (run.state.phase !== phase) clock.step();
        }
        mutate();
        await Promise.resolve();
        clock.drain();
        clock.fireCancelled();
        equal(moderatorConfirm(), false);
        run.resume();
        run.skip();
        states('stopped', phase === 'outcome' ? 'unknown' : 'pending', 'pending');
        equal(scopedTargets(), [serverTarget(f.first, f.peer, 'River', 'message'), serverTarget(f.second, f.peer, 'River', 'message')]);
        equal(f.ledger, deletionLedger(f.first).slice(0, phaseClicks[phase]));
        equal([saved(f.first), saved(f.second)], [[false, []], [false, []]]);
      });
    }
  }

  for (const [label, mutate] of [
    ['navigation', () => history.replaceState(null, '', '#/channels/' + f.server + '/' + otherChannel)],
    ['transient competing operator', () => {
      const account = f.scene.querySelector('[aria-label="Current account"]');
      const duplicate = account.cloneNode(true);
      account.after(duplicate);
      duplicate.remove();
    }],
    ['transient competing history', () => {
      const duplicate = f.historyList().cloneNode(true);
      f.historyList().after(duplicate);
      duplicate.remove();
    }],
    ['late matching author', () => f.addRow(third, f.member)],
    ['recycled target', () => {
      const row = f.historyList().firstElementChild;
      row.replaceWith(row.cloneNode(true));
    }],
    ['sent time changed', () => { f.historyList().querySelector('time').dateTime = '2026-03-09T12:00:00Z'; }],
    ['name changed', () => { f.historyList().querySelector('[aria-label="Author"]').textContent = 'river'; }],
    ['silent mode edit', () => { control('moderator').checked = false; }],
    ['silent author edit', () => { control('authors').querySelector('input').checked = false; }]
  ]) {
    await test('moderator frozen review expires · ' + label, () => {
      f.reset('server-text', true);
      f.addRow(f.first, f.peer);
      review(moderatorSettings([f.peer]));
      equal(moderatorConfirm(), true);
      mutate();
      clock.drain();
      states('stopped', 'pending');
      equal(scopedTargets(), [serverTarget(f.first, f.peer, 'River', 'message')]);
      equal([f.ledger, saved(f.first)], [[], [false, []]]);
    });
  }

  await test('moderator rejects a wrong-author confirmation control', () => {
    f.reset('server-text', true);
    f.addRow(f.first, f.peer);
    review(moderatorSettings([f.peer]));
    equal(moderatorConfirm(), true);
    while (run.state.phase !== 'dialog') clock.step();
    f.scene.querySelector('[aria-label="Confirm delete message"]').dataset.author = f.member;
    clock.drain();
    states('stopped', 'failed');
    equal([f.ledger, saved(f.first)], [deletionLedger(f.first).slice(0, 2), [false, []]]);
  });

  await test('moderator unverified disappearance prevents a second dispatch', () => {
    f.reset('server-text', true);
    f.addRow(f.first, f.peer);
    f.addRow(f.second, f.member);
    f.behavior.confirm = (_, row) => row.remove();
    review(moderatorSettings([f.peer, f.member]));
    equal(moderatorConfirm(), true);
    clock.drain();
    run.resume();
    run.skip();
    states('stopped', 'unknown', 'pending');
    equal([f.ledger, saved(f.first), saved(f.second)], [deletionLedger(f.first), [false, []], [false, []]]);
  });

  for (const phase of ['delay', 'outcome']) {
    await test('moderator own reaction · revoked while paused in ' + phase, async () => {
      f.reset('server-text', true);
      const retained = f.addRow(f.first, f.peer, 'Other');
      f.addReaction(retained);
      f.addReaction(retained, 'heart').dataset.account = f.peer;
      f.addRow(f.second, f.member);
      f.behavior.reaction = () => {};
      review(moderatorSettings([f.member]));
      equal(scopedTargets(), [serverTarget(f.first, f.peer, 'Other', 'reaction', 'wave', 'normal'),
        serverTarget(f.second, f.member, 'River', 'message')]);
      equal(moderatorConfirm(), true);
      if (phase === 'outcome') clock.step();
      run.pause();
      permission().dataset.effective = 'denied';
      await Promise.resolve();
      run.resume();
      run.skip();
      clock.fireCancelled();
      states('stopped', phase === 'outcome' ? 'unknown' : 'pending', 'pending');
      equal(f.ledger, phase === 'outcome' ? [['reaction', f.first, 'wave', 'normal']] : []);
      equal([saved(f.first), saved(f.second)], [[false, ['wave/normal', 'heart/normal']], [false, []]]);
    });
  }

  await test('normal server deletion rejects an author link conflicting with the row identity', () => {
    f.reset('server-text', true);
    const row = f.addRow(f.first, f.peer);
    row.querySelector('[aria-label="Author"]').href = '/users/' + f.operator;
    review();
    equal(scopedTargets(), []);
    equal(run.confirm(true, true, 'DELETE'), false);
    equal([f.ledger, saved(f.first)], [[], [false, []]]);
  });

  function reconcile({ total, settled, remaining, percent, counts, items }) {
    equal(Object.values(counts).reduce((sum, count) => sum + count, 0), total);
    equal(items.length, total);
    equal(remaining, counts.pending);
    equal(settled, counts.confirmed + counts.skipped + counts.failed + counts.unknown);
    equal(percent, total ? Math.floor(settled * 100 / total) : 0);
  }

  await test('review snapshots are immutable and keep fixture controls private', () => {
    f.addRow(f.first);
    f.addRow(f.second, f.peer);
    review();
    const before = run.state;
    for (const value of [run, run.selection, run.conversation, run.targets, run.targets[0], run.exclusions,
      run.exclusions[0], before, before.items, before.items[0], before.items[0].target, before.counts, before.outcomes]) {
      equal(Object.isFrozen(value), true);
    }
    equal('row' in run.targets[0] || 'control' in run.targets[0], false);
    equal(run.exclusions[0].reason, 'Message belongs to another account.');
    reconcile(before);
    confirm();
    clock.drain();
    reconcile(run.state);
    equal([before.outcomes, run.state.outcomes], [['pending'], ['confirmed']]);
  });

  await test('review with zero targets completes without a confirmation or dispatch', () => {
    review();
    equal(run.confirm(true, true, 'DELETE'), false);
    run.finishEmpty();
    const state = run.state;
    reconcile(state);
    equal([state.mode, state.total, state.estimateMs, f.ledger], ['complete', 0, null, []]);
  });

  await test('a blocked target leaves settled progress unchanged until skipped, retried or stopped', () => {
    const row = f.addRow(f.first);
    f.addRow(f.second);
    review();
    confirm();
    clock.step();
    row.querySelector('button').disabled = true;
    clock.drain();
    const blocked = run.state;
    reconcile(blocked);
    equal([blocked.total, blocked.settled, blocked.counts.failed, blocked.remaining, blocked.estimateMs],
      [2, 0, 0, 2, null]);
    equal(blocked.items[0].reason, 'Missing fresh scoped opener');
    clock.time += 10000;
    equal(run.state.elapsedMs, blocked.elapsedMs);
    run.skip();
    reconcile(run.state);
    equal([run.state.percent, run.state.counts.skipped, run.state.remaining], [50, 1, 1]);
    run.stop();
    reconcile(run.state);
    equal([run.state.outcomes, run.state.percent, run.state.remaining, f.ledger],
      [['skipped', 'unattempted'], 50, 0, []]);
  });

  for (const [outcome, feedback] of [
    ['failed', (button, row) => f.receipt(button, row, 'message', 'refused')],
    ['unknown', (_, row) => row.remove()]
  ]) {
    await test('terminal ' + outcome + ' accounts for the exact item and an untouched tail', () => {
      f.addRow(f.first);
      f.addRow(f.second);
      f.behavior.confirm = feedback;
      review();
      confirm();
      clock.drain();
      const state = run.state;
      reconcile(state);
      equal([state.terminal, state.canResume, state.canSkip, state.outcomes, state.percent, state.remaining, state.estimateMs],
        [true, false, false, [outcome, 'unattempted'], 50, 0, null]);
      equal(Boolean(state.items[0].reason), true);
      run.resume();
      run.skip();
      equal(clicks(), ['more', 'menu', 'confirm']);
    });
  }

  await test('estimates require two verified samples and exclude paused time', () => {
    const row = f.addRow(f.first, f.peer);
    for (const emoji of ['wave', 'star', 'spark', 'heart']) f.addReaction(row, emoji);
    review();
    confirm();
    equal(run.state.estimateMs, null);
    clock.step();
    run.pause();
    const paused = run.state.elapsedMs;
    clock.time += 120000;
    clock.fireCancelled();
    equal([run.state.elapsedMs, run.state.estimateMs], [paused, null]);
    run.resume();
    clock.step();
    equal([run.state.settled, run.state.estimateMs], [1, null]);
    clock.step();
    clock.step();
    const running = run.state;
    reconcile(running);
    equal([running.settled, running.estimateMs, running.elapsedMs], [2, clock.time - 120000, clock.time - 120000]);
    run.pause();
    clock.time += 120000;
    equal([run.state.elapsedMs, run.state.estimateMs], [running.elapsedMs, null]);
    run.resume();
    equal(run.state.estimateMs, running.estimateMs);
    run.stop();
    equal([run.state.elapsedMs, run.state.estimateMs, run.state.outcomes],
      [running.elapsedMs, null, ['confirmed', 'confirmed', 'unattempted', 'unattempted']]);
  });

  await test('reentrant pause, resume and duplicate callback cannot replay a dispatch', () => {
    const row = stage('dialog');
    const callback = clock.waiting.values().next().value.callback;
    f.behavior.confirm = (button, target) => {
      callback();
      run.pause();
      run.resume();
      f.receipt(button, target, 'message', 'deleted');
      row.remove();
      clock.step();
      equal(run.state.outcomes, ['pending']);
    };
    clock.step();
    callback();
    clock.fireCancelled();
    clock.drain();
    equal([run.state.outcomes, clicks()], [['confirmed'], ['more', 'menu', 'confirm']]);
  });

  await test('a replacement opened inside a stop notification owns the queue', () => {
    f.addRow(f.first);
    let newest;
    const firstRun = ConversationReview.open(f.panel, f.settings, () => {
      if (firstRun.state.mode === 'stopped') newest = ConversationReview.open(f.panel, f.settings, undefined, clock);
    }, clock);
    equal(firstRun.confirm(true, true, 'DELETE'), true);
    equal(ConversationReview.open(f.panel, f.settings, undefined, clock), null);
    equal(firstRun.state.outcomes, ['unattempted']);
    equal(newest.confirm(true, true, 'DELETE'), true);
    clock.fireCancelled();
    clock.drain();
    equal([newest.state.outcomes, clicks()], [['confirmed'], ['more', 'menu', 'confirm']]);
  });

  function inChangedTimeZone(check) {
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function () {
      return { ...original.call(this), timeZone: 'Etc/UTC' };
    };
    try { check(); } finally { Intl.DateTimeFormat.prototype.resolvedOptions = original; }
  }

  const dated = { ...f.settings, rangeMode: 'date', fromDate: '2026-03-08', toDate: '2026-03-08' };
  const timeZoneError = 'Local time zone or resolved date range changed. Start a new review.';

  await test('a time-zone change before confirmation clears the form and requires a new review', () => {
    f.addRow(f.first);
    review(dated);
    const before = run;
    equal([before.selection.timeZone, before.selection.from, before.selection.to], [
      'America/New_York', Date.parse('2026-03-08T05:00:00Z'), Date.parse('2026-03-09T03:59:59.999Z')
    ]);
    f.panel.querySelector('#continue').click();
    const irreversible = f.panel.querySelector('#irreversible');
    const conversation = f.panel.querySelector('#selected-conversation');
    const typed = f.panel.querySelector('#typed');
    irreversible.checked = conversation.checked = true;
    typed.value = 'DELETE';
    typed.dispatchEvent(new Event('input', { bubbles: true }));
    const button = f.panel.querySelector('#confirm');
    equal(button.disabled, false);
    inChangedTimeZone(() => {
      button.click();
      equal([before.state.mode, before.state.reason, before.state.outcomes, clicks()],
        ['stopped', timeZoneError, ['unattempted'], []]);
      equal([irreversible.checked, conversation.checked, typed.value, button.disabled], [false, false, '', true]);
      review(dated);
      equal(run.selection.timeZone, 'Etc/UTC');
      equal(before.confirm(true, true, 'DELETE'), false);
      equal([run.state.mode, clicks()], ['review', []]);
    });
  });

  for (const [label, phase, pauseFirst, expectedClicks, outcomes] of [
    ['during execution', 'menu', false, ['more'], ['unattempted', 'unattempted']],
    ['while paused', 'delay', true, [], ['unattempted', 'unattempted']],
    ['after dispatch', 'outcome', false, ['more', 'menu', 'confirm'], ['unknown', 'unattempted']]
  ]) {
    await test('a time-zone change ' + label + ' prevents further gestures', () => {
      f.addRow(f.first);
      f.addRow(f.second);
      f.behavior.confirm = () => {};
      review(phase === 'delay' ? f.settings : dated);
      confirm();
      while (run.state.phase !== phase && run.state.mode === 'running') clock.step();
      equal([run.state.phase, clicks()], [phase, expectedClicks]);
      if (pauseFirst) run.pause();
      inChangedTimeZone(() => {
        if (pauseFirst) run.resume();
        else clock.step();
        clock.fireCancelled();
        clock.drain();
        equal([run.state.mode, run.state.reason, run.state.outcomes, clicks()],
          ['stopped', timeZoneError, outcomes, expectedClicks]);
      });
      run.resume();
      clock.drain();
      equal(clicks(), expectedClicks);
    });
  }

  for (const hours of [0, 23]) {
    await test('a changed date boundary expires the review even with the same time-zone name · ' + hours, () => {
      f.addRow(f.first);
      review(dated);
      const original = Date.prototype.setHours;
      Date.prototype.setHours = function (...args) {
        const result = original.apply(this, args);
        return args[0] === hours ? this.setTime(result + 3600000) : result;
      };
      try {
        equal(run.confirm(true, true, 'DELETE'), false);
        equal([run.state.mode, run.state.reason, run.state.outcomes, clicks()],
          ['stopped', timeZoneError, ['unattempted'], []]);
      } finally {
        Date.prototype.setHours = original;
      }
    });
  }

  for (const kind of ['one-to-one', 'group-dm', 'server-announcement']) {
    await test(kind + ' rejects a reaction chip moved from a different retained message', () => {
      f.reset(kind);
      const source = f.addRow(f.first, f.peer);
      const destination = f.addRow(f.second, f.peer);
      destination.querySelector('[aria-label="Reactions"]').append(f.addReaction(source));
      review();
      equal(targets(), []);
      run.finishEmpty();
      clock.drain();
      equal([run.state.mode, f.ledger, [...f.records.get(f.first).reactions]], ['complete', [], ['wave/normal']]);
    });

    await test(kind + ' refuses a confirmation control with conflicting target evidence', () => {
      f.reset(kind);
      stage('dialog');
      const button = f.scene.querySelector('[aria-label="Confirm delete message"]');
      button.dataset.message = f.second;
      clock.drain();
      states('stalled', 'blocked');
      equal(f.ledger, [['more', f.first], ['menu', f.first]]);
      equal(f.records.get(f.first).deleted, false);
    });
  }

  await test('announcement excludes a row whose declared author conflicts with its profile', () => {
    f.reset('server-announcement');
    f.addRow(f.first).dataset.author = f.peer;
    review();
    equal(targets(), []);
    run.finishEmpty();
    equal([run.state.settled, f.ledger], [0, []]);
  });

  return results;
})()
