// Evaluated inside the inert fixture page by run.py.
(async () => {
  'use strict';
  const f = fixture;
  const results = [];
  let clock;
  let run;

  class ManualClock {
    constructor() { this.waiting = new Map(); this.cancelled = []; this.sequence = 0; }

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

  function states(mode, ...outcomes) { equal([run.state.mode, ...run.state.outcomes], [mode, ...outcomes]); }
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
    states('stalled', 'failed');
    equal(clicks(), []);
  });
  await test('research 8 · final missing dialog stalls and retries observation only', () => {
    f.behavior.menu = () => {};
    stage('dialog');
    clock.drain();
    states('stalled', 'failed');
    run.resume();
    clock.drain();
    states('stalled', 'failed');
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
    f.addReaction(row, 'wave', 'super');
    review({ ...f.settings, deleteMessages: false });
    first.parentElement.append(first);
    confirm();
    clock.drain();
    states('complete', 'confirmed', 'confirmed');
    equal(f.ledger, [['reaction', f.first, 'wave', 'normal'], ['reaction', f.first, 'wave', 'super']]);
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
    states('stalled', 'failed');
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
      states('stalled', 'failed');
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
        states('stalled', 'failed');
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
    states('stalled', 'failed');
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
    states('stalled', 'failed');
    f.surface('menu', row.querySelector('[aria-haspopup]'), row);
    run.resume();
    clock.drain();
    equal(clicks(), ['more']);
    states('stalled', 'failed');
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
      states('stalled', 'failed');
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

  return results;
})()
