(() => {
  'use strict';
  if (globalThis.discordWiperListening) return;
  globalThis.discordWiperListening = true;
  const d = globalThis.DiscordWiperDOM;
  let active;
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== 'discord-wiper' || port.sender?.id !== chrome.runtime.id ||
        port.sender.url !== chrome.runtime.getURL('popup/popup.html')) return;
    active?.();
    const signal = new AbortController();
    let bound, filter, plan = [], queue = [], index = 0, revision = 0;
    let state = 'settings', phase, timer, deadline, remaining, opener, menu, dialog, dispatched;
    let results = [], existingSurfaces, previousReceipts, unselectedSince, dialogId;
    const proven = new Set();
    function post(message) { port.postMessage(message); }
    function update(note) {
      post({state, note, revision, index, total: queue.length, results: [...results],
        canSkip: state === 'paused' && phase === 'ready', proven: [...proven]});
    }
    function end(note) {
      clearTimeout(timer);
      if (dispatched && index < queue.length) {
        proven.delete(queue[index].capability);
        results.push({key: queue[index].key, outcome: 'Unknown'});
      }
      dispatched = false;
      state = 'ended';
      update(note);
    }
    function expire(note) {
      proven.clear();
      bound = null;
      plan = [];
      end(note);
    }
    function close() {
      if (signal.signal.aborted) return;
      clearTimeout(timer);
      observer.disconnect();
      signal.abort();
      if (active === close) active = null;
      port.disconnect();
    }
    active = close;
    const observer = new MutationObserver(records => {
      if (!bound) return;
      const anchors = [bound.list,bound.main,bound.nav,bound.panel,bound.composer];
      if (records.some(r => Array.from(r.removedNodes).some(n => anchors.some(a => n.contains(a))))) {
        expire('Conversation controls were replaced. Scan again.');
        return;
      }
      const watched = state === 'review' ? plan :
        ['paused','running'].includes(state) ? queue.slice(index + (phase === 'outcome' ? 1 : 0)) : [];
      if (records.some(r => watched.some(t => Array.from(r.removedNodes).some(n => n.contains(t.row) || (t.control && n.contains(t.control))) ||
          (r.type === 'attributes' && r.attributeName === 'id' && r.target === t.row)))) {
        expire('A reviewed row or reaction was replaced. Scan again.');
        return;
      }
      try { checkScope(); } catch (error) { expire(error.message); }
    });
    observer.observe(document.documentElement, {subtree:true, childList:true, attributes:true,
      attributeFilter:['id','aria-selected','aria-current','aria-disabled','class','src','href','contenteditable','aria-label','hidden']});
    function navigation() { if (bound) expire('Conversation or tab changed. Scan again.'); }
    window.navigation?.addEventListener('navigate', navigation, {signal:signal.signal});
    window.addEventListener('popstate', navigation, {signal:signal.signal});
    window.addEventListener('pagehide', close, {signal:signal.signal});
    document.addEventListener('visibilitychange', navigation, {signal:signal.signal});
    port.onDisconnect.addListener(close);

    function checkScope() {
      if (!bound || !d.sameScope(bound, d.scope())) d.reject('Conversation, account or access changed. Scan again.');
      if (Intl.DateTimeFormat().resolvedOptions().timeZone !== filter.zone || (!filter.everything &&
          (ReviewFilters.boundary(filter.fromDate,false) !== filter.from || ReviewFilters.boundary(filter.toDate,true) !== filter.to))) d.reject('Local date rules changed. Scan again.');
    }
    function scan(settings) {
      clearTimeout(timer);
      const next = d.scope();
      if (!bound || !d.sameScope(bound,next)) proven.clear();
      bound = next;
      filter = settings;
      if (typeof filter.everything !== 'boolean' || !filter.messages && !filter.reactions ||
          (!filter.everything && !(Number.isFinite(filter.from) && Number.isFinite(filter.to) && filter.from <= filter.to))) d.reject('Select valid dates or everything currently loaded.');
      if (filter.messages && (typeof filter.displayName !== 'string' || !filter.displayName.trim())) d.reject('Enter the exact Display Name for message deletion.');
      checkScope();
      if (d.visible(document,d.surfaces).length) d.reject('Close the open menu or dialog before scanning.');
      const nodes = d.all(bound.list,d.rows);
      const ids = new Set();
      let excluded = 0;
      plan = [];
      for (const row of nodes) {
        if (ids.has(row.id)) d.reject('Two loaded rows have the same identity. Scan stopped.');
        ids.add(row.id);
        const host = d.rowInfo(row,bound);
        if (!host) { excluded++; continue; }
        if (!filter.everything && !ReviewFilters.inDateRange(host.time,filter)) continue;
        if (filter.messages && host.author === bound.operator && host.name === filter.displayName) {
          plan.push({...host, kind:'message', capability:'message', rowId:row.id, key:host.id});
        } else if (filter.reactions) {
          const chips = d.reactions(host);
          for (const chip of chips.filter(c => c.enabled && c.pressed === 'true')) {
            if (chips.filter(c => c.emoji === chip.emoji && c.variant === chip.variant).length !== 1) d.reject('A selected reaction has ambiguous identity.');
            plan.push({...host, kind:'reaction', key:host.id + '/' + chip.emoji + '/' + chip.variant, rowId:row.id,
              capability:'reaction/' + chip.variant, emoji:chip.emoji, variant:chip.variant,
              control:chip.control, emojiName:chip.name});
          }
        }
      }
      revision++;
      state = 'review';
      results = [];
      queue = [];
      index = 0;
      post({state, revision, title:bound.title, channel:bound.channel, kind:bound.peer ? 'One-on-one DM' : 'Server text channel',
        excluded, loaded:nodes.length, proven:[...proven],
        targets:plan.map(({key,kind,capability,id,author,time,name,emoji,emojiName,variant}) => ({key,kind,capability,id,author,time,name,emoji,emojiName,variant}))});
    }
    function hostFor(t) {
      const row = d.single(d.all(bound.list,'[id="' + t.rowId + '"]'));
      const live = row === t.row && d.rowInfo(row,bound);
      if (!live || live.id !== t.id || live.time !== t.time || live.author !== t.author || live.name !== t.name ||
          (t.kind === 'message' && (live.author !== bound.operator || live.name !== filter.displayName))) d.reject('Reviewed row, author or timestamp changed. Scan again.');
      return live;
    }
    function chipFor(t,host) {
      const chip = d.single(d.reactions(host).filter(c => c.emoji === t.emoji && c.variant === t.variant));
      if (!chip?.enabled || chip.control !== t.control) d.reject('Reviewed reaction control changed or disappeared.');
      return chip;
    }
    function click(el) {
      if (!d.enabled(el)) d.reject('The required Discord control is unavailable.');
      const r = el.getBoundingClientRect();
      if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) d.reject('The required Discord control is covered or outside the viewport.');
      el.click();
    }
    function nextPhase(name) {
      phase = name;
      deadline = performance.now() + 3500;
      if (name !== 'ready') update({
        controls:'Checking the row controls.', menu:'Checking the message menu.',
        dialog:'Checking the message-specific confirmation.', outcome:'Waiting for Discord to confirm the action.'
      }[name]);
    }
    function ready() {
      opener = menu = dialog = null;
      unselectedSince = null;
      nextPhase('ready');
      timer = setTimeout(tick,1000);
    }
    function settle(t,outcome) {
      results.push({key:t.key,outcome});
      dispatched = false;
      index++;
      if (index === queue.length) return end('Finished the selected targets.');
      ready();
      update('Waiting for the next target.');
    }
    function step(t) {
      const layers = d.visible(document,d.surfaces);
      if (phase === 'outcome') {
        if (t.kind === 'reaction') {
          if (layers.length) d.reject('An unexpected Discord surface opened.');
          const pressed = chipFor(t,hostFor(t)).pressed;
          if (pressed === 'true' && unselectedSince === null) return;
          if (pressed !== 'false') d.reject('Discord did not retain the unselected reaction state.');
          if (unselectedSince === null) unselectedSince = performance.now();
          if (performance.now() - unselectedSince < 750) return;
        } else {
          if (layers.length && (layers.length !== 1 || layers[0] !== dialog)) d.reject('An unexpected Discord surface opened.');
          const receipts = d.visible(document,d.feedback).filter(el => !previousReceipts.has(el) &&
            /^message deleted[.!]?$/i.test(el.getAttribute('aria-label') || ''));
          if (receipts.length > 1) d.reject('Discord displayed ambiguous deletion feedback.');
          if (!receipts.length) return;
          if (receipts[0].getAttribute('aria-details') !== t.rowId) d.reject('The deletion feedback does not identify the reviewed message.');
          if (layers.length || !d.boundToRow(receipts[0],t,false)) return;
        }
        proven.add(t.capability);
        return settle(t,'Confirmed');
      }
      const host = hostFor(t);
      const chip = t.kind === 'reaction' && chipFor(t,host);
      if (chip && chip.pressed !== 'true') d.reject('The reviewed reaction is no longer selected.');
      if (phase === 'ready') {
        if (layers.length) d.reject('Close the unexpected menu or dialog and scan again.');
        (chip ? chip.control : host.row).scrollIntoView({block:'center',behavior:'instant'});
        host.row.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
        nextPhase('controls');
      } else if (phase === 'controls') {
        if (layers.length) d.reject('An unexpected menu or dialog opened.');
        if (chip) {
          dispatched = true;
          click(chip.control);
          nextPhase('outcome');
        } else {
          opener = d.single(d.controls(host).filter(el => /^(More|More Options|More message actions)$/i.test(d.label(el))));
          if (!opener) return;
          existingSurfaces = new Set(d.all(document,d.surfaces));
          click(opener);
          nextPhase('menu');
        }
      } else if (phase === 'menu') {
        if (!layers.length) return;
        menu = d.single(layers);
        if (!menu?.matches('[role="menu"]') || existingSurfaces.has(menu) ||
            !d.linkedMenu(menu,opener,t)) d.reject('Discord did not bind the open menu to the reviewed row.');
        const items = d.surfaceControls(menu,'[role="menuitem"]').filter(d.enabled);
        if (!d.single(items.filter(el => /^Edit Message$/i.test(d.label(el))))) {
          d.reject('Discord does not offer author editing on this exact message.');
        }
        const item = d.single(items.filter(el => /^Delete Message$/i.test(d.label(el))));
        if (!item) d.reject('This message has no unique Delete Message control.');
        existingSurfaces = new Set(d.all(document,d.surfaces));
        dialogId = item.getAttribute('aria-controls');
        dispatched = true; // A changed client might apply this choice without a dialog.
        click(item);
        nextPhase('dialog');
      } else if (phase === 'dialog') {
        if (!layers.length || (layers.length === 1 && layers[0] === menu)) return;
        dialog = d.single(layers);
        if (!dialog?.matches('[role="dialog"],[aria-modal="true"]') || existingSurfaces.has(dialog) ||
            !d.boundToRow(dialog,t,true) || (dialogId !== null && (dialog.id !== dialogId || !d.uniqueId(dialog)))) {
          d.reject('The confirmation does not independently identify this message. Check Discord before proceeding.');
        }
        const heading = d.single(d.surfaceControls(dialog,'h1,h2,h3,[role="heading"]'));
        if (!heading || !/^Delete Message$/i.test(heading.textContent.trim())) d.reject('The confirmation has no unique Delete Message heading.');
        const button = d.single(d.surfaceControls(dialog,'button,[role="button"]').filter(el => /^Delete$/i.test(d.label(el))));
        previousReceipts = new Set(d.all(document,d.feedback));
        click(button);
        nextPhase('outcome');
      }
    }
    function tick() {
      if (state !== 'running') return;
      const current = index;
      try {
        checkScope();
        step(queue[index]);
        if (state !== 'running' || index !== current) return;
        if (performance.now() >= deadline) d.reject(phase === 'outcome' ? 'Discord did not confirm this exact action. The queue stopped.' : 'A required Discord control did not appear. The queue stopped.');
        timer = setTimeout(tick,150);
      } catch (error) {
        proven.delete(queue[index].capability);
        if (!dispatched) results.push({key:queue[index].key,outcome:'Failed'});
        end(error.message);
      }
    }
    port.onMessage.addListener(msg => {
      try {
        if (msg.cmd === 'scan' && !['running','paused'].includes(state)) return scan(msg.filter);
        if (msg.cmd === 'start' && state === 'review' && msg.revision === revision) {
          checkScope();
          if (msg.typed !== 'DELETE' || msg.ack !== true || !Array.isArray(msg.keys)) d.reject('Confirmation is incomplete.');
          queue = plan.filter(t => msg.keys.includes(t.key));
          if (!queue.length || queue.length !== msg.keys.length ||
              (queue.some(t => !proven.has(t.capability)) && (queue.length !== 1 || msg.trial !== true))) d.reject('First verify one selected target in a controlled conversation.');
          for (const t of queue) {
            const host = hostFor(t);
            if (t.kind === 'reaction' && chipFor(t,host).pressed !== 'true') d.reject('Reaction selection changed.');
          }
          state = 'running';
          ready();
          update('Waiting for the first target.');
        } else if (msg.cmd === 'pause' && state === 'running') {
          clearTimeout(timer);
          remaining = Math.max(0,deadline - performance.now());
          state = 'paused';
          update('Paused.');
        } else if (msg.cmd === 'resume' && state === 'paused') {
          checkScope();
          state = 'running';
          deadline = performance.now() + remaining;
          timer = setTimeout(tick,200);
          update('Resuming the same target.');
        } else if (msg.cmd === 'skip' && state === 'paused' && phase === 'ready') {
          checkScope();
          settle(queue[index],'Skipped');
          clearTimeout(timer);
          remaining = 3500;
        } else if (msg.cmd === 'stop' && ['running','paused'].includes(state)) end('Stopped. Remaining targets were left untouched.');
      } catch (error) { expire(error.message); }
    });
  });
})();
