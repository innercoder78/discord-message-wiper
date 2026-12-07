(() => {
  'use strict';
  if (globalThis.createDiscordWiperSession) return;
  const d = globalThis.DiscordWiperDOM;
  // Keep unresolved actions for this tab document, across in-page reviews.
  const unresolved = new Map();
  let attemptId = 0;
  let active;
  globalThis.discordWiperActionInProgress = () => active?.isActing() === true;
  // Called only inside the extension's isolated world. The page has no message or event command bridge.
  globalThis.createDiscordWiperSession = (render, unmount, panelHost, uncover) => {
    if (active) return null;
    const signal = new AbortController();
    let bound, filter, plan = [], queue = [], index = 0, revision = 0;
    let state = 'settings', phase, timer, deadline, remaining, opener, menu, dialog, outstanding;
    let observation;
    let results = [], existingSurfaces, previousReceipts, unselectedSince, dialogId;
    // One bounded record per target. Only fixed vocabulary, counts and booleans
    // enter the retained report. Never keep elements, target keys or exceptions.
    let evidence, trace, report, revealAfter, traceFinished;
    function log(type, collect) { if (!traceFinished) trace?.event(type,collect); }
    function clearPanel(el) {
      if (!uncover || !el) return false;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width/2, y = r.top + r.height/2;
      if (document.elementFromPoint(x,y) !== panelHost) return false;
      log('panel covers point', () => trace.position(el));
      uncover(x,y);
      log('panel reposition checked', () => trace.position(el));
      return true;
    }
    function moreState(host) {
      const result = d.inspectMore(host);
      log('More candidates', () => ({counts:result.counts, candidates:result.matches.slice(0,6).map(el => ({
        owned:result.owned.includes(el), state:d.clickability(el), ...trace.position(el)
      }))}));
      return result;
    }
    function retainFailure(reason) {
      if (!evidence) return;
      log('execution failure', () => ({phase, reason, outcome:outstanding ? 'Unknown' : 'Failed', evidence}));
      if (report) report.lastExecutionFailure = {...evidence, phase, reason, outcome:outstanding ? 'Unknown' : 'Failed'};
      evidence = null;
    }
    const safeReason = error => error instanceof d.EvidenceError ? error.message : 'An execution check failed.';
    const proven = new Set();
    function post(message) {
      if (signal.signal.aborted) return;
      const path = location.pathname;
      const pending = [...unresolved.values()].filter(t => path === t.path || path.startsWith(t.path + '/'));
      render({...message, unresolved:pending.map(({attempt,key,rowId}) => ({attempt,key,rowId}))});
    }
    function update(note) {
      const outcomes = {messages:0, reactions:0, Failed:0, Skipped:0, Unknown:0};
      results.forEach(({outcome},i) => {
        if (outcome === 'Confirmed') outcomes[queue[i].kind === 'message' ? 'messages' : 'reactions']++;
        else outcomes[outcome]++;
      });
      post({state, note, outcomes, revision, index, total: queue.length, results: [...results],
        canSkip: state === 'paused' && phase === 'ready', proven: [...proven]});
    }
    function markUnknown() {
      if (!outstanding) return;
      log('unresolved action', () => ({outcome:'Unknown', row:trace.ref(queue[index].row)}));
      unresolved.set(outstanding.rowId,outstanding);
      proven.delete(queue[index].capability);
      results.push({key:outstanding.key, outcome:'Unknown'});
      outstanding = null;
    }
    function end(note) {
      observation = null;
      reactionObserver.disconnect();
      clearTimeout(timer);
      trace?.finishAction();
      markUnknown();
      state = 'ended';
      log('ended', () => ({reason:note, settled:results.length, remaining:queue.length-results.length}));
      traceFinished = true;
      update(note);
    }
    function expire(note) {
      retainFailure(note);
      proven.clear();
      bound = null;
      plan = [];
      end(note);
    }
    function close() {
      if (signal.signal.aborted) return;
      clearTimeout(timer);
      const previousState = state;
      trace?.finishAction();
      if (outstanding) retainFailure('Review closed during an outstanding action.');
      markUnknown();
      log('review closed', () => ({state:previousState,phase,settled:results.length}));
      traceFinished = true;
      state = 'ended';
      observer.disconnect();
      reactionObserver.disconnect();
      signal.abort();
      if (active?.close === close) active = null;
      unmount();
    }
    active = {close, isActing: () => ['running','paused'].includes(state)};
    // An interruption can begin and end between two timer ticks. Observe the
    // reviewed row only while waiting for a reaction outcome.
    function breakStability() {
      if (unselectedSince !== null && evidence) {
        evidence.stabilityRestarts = (evidence.stabilityRestarts || 0) + 1;
      }
      unselectedSince = null;
    }
    const reactionObserver = new MutationObserver(breakStability);
    const observer = new MutationObserver(records => {
      if (!bound) return;
      const anchors = [bound.list,bound.main,bound.nav,bound.panel,bound.self,bound.composer];
      if (records.some(r => Array.from(r.removedNodes).some(n => anchors.some(a => n.contains(a))))) {
        expire('Conversation controls were replaced. Scan again.');
        return;
      }
      const target = queue[index];
      const checkingReaction = outstanding && phase === 'outcome' && target?.kind === 'reaction';
      if (checkingReaction && records.some(r => r.type === 'attributes' && r.target.contains(target.row))) {
        breakStability();
      }
      if (observation) {
        for (const r of records) {
          if (r.type === 'attributes' && r.attributeName === 'id' && observation.rows.has(r.target)) {
            expire('A loaded scan row changed identity. Scan again.');
            return;
          }
          for (const node of r.removedNodes) {
            if ([...observation.rows].some(row => node.contains(row))) {
              expire('A loaded scan row was replaced. Scan again.');
              return;
            }
            for (const t of plan) {
              if (t.control && node.contains(t.control)) observation.invalidControls.add(t.control);
            }
          }
        }
      }
      const watched = state === 'review' ? plan :
        ['paused','running'].includes(state) ? queue.slice(index + (phase === 'outcome' && !checkingReaction ? 1 : 0)) : [];
      if (records.some(r => watched.some(t => Array.from(r.removedNodes).some(n => n.contains(t.row) || (t.control && n.contains(t.control))) ||
          (r.type === 'attributes' && r.attributeName === 'id' && r.target === t.row)))) {
        expire('A reviewed row or reaction was replaced. Scan again.');
        return;
      }
      try {
        checkScope();
        if (state === 'review' || observation) {
          for (const t of plan) {
            if (!t.control || !records.some(r => t.row.contains(r.target) || r.target.contains(t.row) ||
                t.authorRow.contains(r.target))) continue;
            const chip = exactChip(t,d.reactions(hostFor(t)));
            if (chip?.pressed === 'true') continue;
            if (!observation) d.reject('Reviewed reaction control changed or disappeared.');
            observation.invalidControls.add(t.control);
          }
        }
      } catch (error) { expire(safeReason(error)); }
    });
    observer.observe(document.documentElement, {subtree:true, childList:true, attributes:true, characterData:true});
    function navigation() { if (bound) expire('Conversation or tab changed. Scan again.'); }
    window.navigation?.addEventListener('navigate', navigation, {signal:signal.signal});
    window.addEventListener('popstate', navigation, {signal:signal.signal});
    window.addEventListener('blur', () => {
      if (['scanning','running','paused'].includes(state)) expire('The Discord tab lost focus. Review the conversation again.');
    }, {signal:signal.signal});
    window.addEventListener('pagehide', close, {signal:signal.signal});
    document.addEventListener('visibilitychange', navigation, {signal:signal.signal});

    function checkScope() {
      if (!bound || !d.sameScope(bound, d.scope(filter.kind))) d.reject('Conversation, account or access changed. Scan again.');
      if (Intl.DateTimeFormat().resolvedOptions().timeZone !== filter.zone || (!filter.everything &&
          (ReviewFilters.boundary(filter.fromDate,false) !== filter.from || ReviewFilters.boundary(filter.toDate,true) !== filter.to))) d.reject('Local date rules changed. Scan again.');
    }
    // Only move a scrollport inside the bound main pane. Never scroll the page,
    // request more history, or search for a replacement row by message ID.
    function historyScroller() {
      for (let el = bound.list; bound.main.contains(el); el = el.parentElement) {
        if (/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY) && el.clientHeight &&
            el.scrollHeight > el.clientHeight) return el;
      }
      return null;
    }
    function observeSimplified(pending, scroller, observed, finish) {
      const until = performance.now() + 5000;
      let cursor = 0, rowDeadline;
      function inspect(first) {
        try {
          checkScope();
          if (historyScroller() !== scroller || d.visible(document,d.surfaces).length) {
            d.reject('The message viewport or active surface changed. Scan again.');
          }
          if (cursor >= Math.min(pending.length,8) || performance.now() >= until) return finish();
          const host = pending[cursor];
          const reading = d.reactions(hostFor(host));
          if (first) {
            observed.visited++;
            rowDeadline = performance.now() + 500;
            const presentation = reading.simplified[0];
            if (presentation) {
              const rect = presentation.getBoundingClientRect(), pane = scroller.getBoundingClientRect();
              if (rect.top < pane.top + scroller.clientTop || rect.bottom > pane.top + scroller.clientTop + scroller.clientHeight) {
                scroller.scrollTo({top:scroller.scrollTop + rect.top + rect.height/2 - pane.top -
                  scroller.clientTop - scroller.clientHeight/2, behavior:'instant'});
              }
            }
          }
          const interactive = !reading.simplified.length && !reading.reasons.size && reading.verified.length > 0;
          if (!interactive && performance.now() < rowDeadline) {
            timer = setTimeout(() => inspect(false),100);
          } else {
            if (interactive) {
              observed.rows++;
              for (const chip of reading.verified.filter(c => c.enabled && c.pressed === 'true')) {
                if (chip.variant === 'super') observed.selectedSuper++;
                else observed.selectedNormal++;
              }
              log('interactive reactions observed', () => ({row:trace.ref(host.row)}));
            }
            cursor++;
            timer = setTimeout(() => inspect(true),0);
          }
        } catch (error) { expire(safeReason(error)); }
      }
      inspect(true);
    }
    function scan(settings) {
      queue = [];
      results = [];
      index = 0;
      evidence = null;
      traceFinished = false;
      trace = settings?.recordDiagnostics === true ? createDiscordWiperTrace(panelHost) : null;
      report = trace ? discordWiperDiagnostics.begin(trace) : null;
      log('scan', () => ({everything:settings.everything === true, messages:settings.messages === true, reactions:settings.reactions === true}));
      clearTimeout(timer);
      if (!['one-to-one','server-text'].includes(settings?.kind)) d.reject('Choose an available conversation type before scanning.');
      const next = d.scope(settings.kind);
      if (!bound || !d.sameScope(bound,next)) proven.clear();
      bound = next;
      filter = Object.freeze({...settings});
      log('scope verified', () => ({kind:bound.peer ? 'one-to-one' : 'server-text', history:trace.ref(bound.list), accountControl:trace.ref(bound.self)}));
      if (typeof filter.everything !== 'boolean' || !filter.messages && !filter.reactions ||
          (!filter.everything && !(Number.isFinite(filter.from) && Number.isFinite(filter.to) && filter.from <= filter.to))) d.reject('Select valid dates or everything currently loaded.');
      if (filter.messages && (typeof filter.displayName !== 'string' || !filter.displayName.trim())) d.reject('Enter the exact Display Name for message deletion.');
      checkScope();
      if (d.visible(document,d.surfaces).length) d.reject('Close the open menu or dialog before scanning.');
      const nodes = d.all(bound.list,d.rows);
      const ids = new Set();
      let excluded = 0, incompleteReactionRows = 0;
      const exclusions = {};
      const reasonsByHost = new Map();
      const reactionHosts = [], pending = [];
      const observed = {visited:0, rows:0, selectedNormal:0, selectedSuper:0};
      function exclude(reason) {
        exclusions[reason] = (exclusions[reason] || 0) + 1;
        return null;
      }
      plan = [];
      for (const row of nodes) {
        if (ids.has(row.id)) d.reject('Two loaded rows have the same identity. Scan stopped.');
        ids.add(row.id);
        if (unresolved.has(row.id)) {
          log('row held', () => ({row:trace.ref(row)}));
          continue;
        }
        const host = d.rowInfo(row,bound,reason => {
          log('row excluded', () => ({row:trace.ref(row),reason}));
          return exclude(reason);
        });
        if (!host) { excluded++; continue; }
        const inRange = filter.everything || ReviewFilters.inDateRange(host.time,filter);
        log('eligibility', () => ({row:trace.ref(row), authorRow:trace.ref(host.authorRow), inRange,
          own:host.author === bound.operator, nameMatch:host.name === filter.displayName}));
        if (!inRange) continue;
        if (filter.messages && host.author === bound.operator && host.name === filter.displayName) {
          log('message eligible', () => ({row:trace.ref(row)}));
          plan.push({...host, kind:'message', capability:'message', rowId:row.id, key:host.id});
        } else if (filter.reactions) {
          host.rowId = row.id;
          const {verified, reasons, simplified} = d.reactions(host);
          reactionHosts.push(host);
          reasonsByHost.set(row,reasons);
          if (simplified.length) pending.push(host);
          for (const chip of verified.filter(c => c.enabled && c.pressed === 'true')) {
            log('reaction eligible', () => ({row:trace.ref(row), chip:trace.ref(chip.control), variant:chip.variant}));
            plan.push({...host, kind:'reaction', key:host.id + '/' + chip.emoji + '/' + chip.variant, rowId:row.id,
              capability:'reaction/' + chip.variant, emoji:chip.emoji, variant:chip.variant,
              countedLabel:chip.countedLabel, control:chip.control, group:chip.group, strip:chip.strip, accessories:chip.accessories});
          }
        }
      }
      function finish() {
        const reactionExclusions = {};
        if (observation) {
          // Intersect the original bindings with the final evidence. A newly
          // interactive control contributes recognition counts only.
          const finalReadings = new Map();
          for (const host of reactionHosts) {
            const reading = d.reactions(hostFor(host));
            reasonsByHost.set(host.row,reading.reasons);
            finalReadings.set(host.row,reading);
          }
          plan = plan.filter(t => {
            if (!t.control) {
              hostFor(t);
              return true;
            }
            const chip = exactChip(t,finalReadings.get(t.row));
            if (!observation.invalidControls.has(t.control) && chip?.pressed === 'true') return true;
            reasonsByHost.get(t.row).add('An initially verified reaction control changed during scanning.');
            return false;
          });
          observation = null;
        }
        for (const [row,reasons] of reasonsByHost) {
          if (reasons.size) incompleteReactionRows++;
          for (const reason of reasons) {
            reactionExclusions[reason] = (reactionExclusions[reason] || 0) + 1;
            log('reaction excluded', () => ({row:trace.ref(row), reason}));
          }
        }
        plan = Object.freeze(plan.map(t => Object.freeze(t)));
        const dynamic = {initialRows:pending.length,...observed};
        log('scan complete', () => ({loaded:nodes.length, excluded, eligible:plan.length, incompleteReactionRows, dynamic}));
        revision++;
        state = 'review';
        post({state, revision, title:bound.title, kind:bound.peer ? 'One-on-one DM' : 'Server text channel',
          excluded, exclusions, reactionExclusions, incompleteReactionRows, dynamic, loaded:nodes.length, proven:[...proven],
          targets:plan.map(({key,kind,capability,id,emoji,variant}) => ({key,kind,capability,id,emoji,variant}))});
      }
      const scroller = pending.length && historyScroller();
      if (!scroller) return finish();
      state = 'scanning';
      const rows = new Set([...reactionHosts,...plan].flatMap(host => [host.row,host.authorRow]));
      observation = {rows, invalidControls:new Set()};
      update('Checking reaction controls on already-loaded messages. Close review to cancel.');
      observeSimplified(pending,scroller,observed,finish);
    }
    function hostFor(t) {
      if (unresolved.has(t.rowId)) d.reject('Manually reconcile this message before acting on it.');
      const row = d.single(d.all(bound.list,'[id="' + t.rowId + '"]'));
      const live = row === t.row && d.rowInfo(row,bound);
      if (!live || ['id','time','author','name','authorRow','authorRowId','header','wrapper','stamp'].some(key => live[key] !== t[key]) ||
          (t.kind === 'message' && (live.author !== bound.operator || live.name !== filter.displayName))) d.reject('Reviewed row, author or timestamp changed. Scan again.');
      return live;
    }
    function chipFor(t,host, observeAnimation = false) {
      const reactions = d.reactions(host);
      const reading = reactions.readings.get(t.control);
      if (observeAnimation && reading?.animating && reading.group === t.group &&
          reading.strip === t.strip && reading.accessories === t.accessories) return reading;
      const chip = exactChip(t,reactions);
      if (!chip) d.reject('Reviewed reaction control changed or disappeared.');
      return chip;
    }
    function exactChip(t,reactions) {
      const chip = d.single(reactions.verified.filter(c => c.emoji === t.emoji && c.variant === t.variant));
      return chip?.enabled && chip.control === t.control &&
        chip.countedLabel === t.countedLabel && chip.group === t.group && chip.strip === t.strip &&
        chip.accessories === t.accessories ? chip : null;
    }
    function click(el, target) {
      clearPanel(el);
      const state = d.clickability(el);
      log('click check', () => ({phase,state, ...trace.position(el)}));
      evidence.clicks[phase] = state;
      if (state === 'obstructed') d.reject('The required Discord control is covered or outside the viewport.');
      if (state !== 'available') d.reject('The required Discord control is unavailable.');
      if (target?.kind === 'reaction') {
        if (chipFor(target,hostFor(target)).pressed !== 'true') d.reject('The reviewed reaction is no longer selected.');
        reactionObserver.observe(target.row, {subtree:true, attributes:true, characterData:true, childList:true});
      }
      if (target) {
        outstanding = {attempt:++attemptId, rowId:target.rowId, key:target.key, operator:bound.operator,
          path:'/channels/' + bound.guild + '/' + bound.channel};
      }
      log('dispatch', () => ({phase, outstanding:!!outstanding}));
      const selected = queue[index];
      if (selected.kind === 'message') trace?.watchAction(phase,el,selected);
      try { el.click(); }
      finally { trace?.afterDispatch(); }
    }
    function nextPhase(name) {
      phase = name;
      log('phase', () => ({phase, row:trace.ref(queue[index].row), operation:queue[index].kind}));
      deadline = performance.now() + 3500;
      if (name !== 'ready') update({
        controls:'Checking the row controls.', menu:'Checking the message menu.',
        dialog:'Checking the message-specific confirmation.', outcome:'Waiting for Discord to confirm the action.'
      }[name]);
    }
    function ready() {
      evidence = {kind:queue[index].kind, clicks:{}};
      opener = menu = dialog = null;
      revealAfter = 0;
      unselectedSince = null;
      nextPhase('ready');
      timer = setTimeout(tick,1000);
    }
    function settle(t,outcome) {
      reactionObserver.disconnect();
      trace?.finishAction();
      log('target settled', () => ({outcome, row:trace.ref(t.row), evidence}));
      evidence = null;
      results.push({key:t.key,outcome});
      outstanding = null;
      index++;
      if (index === queue.length) return end('Finished the selected targets.');
      ready();
      update('Waiting for the next target.');
    }
    function step(t) {
      const layers = d.visible(document,d.surfaces);
      evidence.visibleSurfaces = layers.length;
      if (t.kind === 'reaction' && performance.now() >= deadline) {
        d.reject(phase === 'outcome' ? 'Discord did not confirm the reaction before timeout.' : 'Reaction verification timed out.');
      }
      if (phase === 'outcome') {
        if (t.kind === 'reaction') {
          if (layers.length) d.reject('An unexpected Discord surface opened.');
          const chip = chipFor(t,hostFor(t),true);
          if (chip.animating) {
            evidence.animationObserved = true;
            unselectedSince = null;
            return;
          }
          const pressed = chip.pressed;
          evidence.reactionPressed = pressed === 'true';
          if (pressed === 'true' && !evidence.observedUnselected) return;
          if (pressed !== 'false') d.reject('Discord did not retain the unselected reaction state.');
          evidence.observedUnselected = true;
          if (unselectedSince === null) unselectedSince = performance.now();
          if (performance.now() - unselectedSince < 750) return;
        } else {
          if (layers.length && (layers.length !== 1 || layers[0] !== dialog)) d.reject('An unexpected Discord surface opened.');
          const receipts = d.visible(document,d.feedback).filter(el => !previousReceipts.has(el) &&
            /^message deleted[.!]?$/i.test(el.getAttribute('aria-label') || ''));
          evidence.receipt = {matches:receipts.length, rowDetached:!t.row.isConnected,
            bound:receipts.length === 1 && d.boundToRow(receipts[0],t,false)};
          log('receipt check', () => ({...evidence.receipt, previous:previousReceipts.size,
            detailsPresent:receipts.some(el => el.hasAttribute('aria-details')),
            detailsMatch:receipts.length === 1 && receipts[0].getAttribute('aria-details') === t.rowId,
            remainingRowIds:d.all(document,'#' + CSS.escape(t.rowId)).length}));
          if (receipts.length > 1) d.reject('Discord displayed ambiguous deletion feedback.');
          if (!receipts.length) return;
          if (receipts[0].getAttribute('aria-details') !== t.rowId) d.reject('The deletion feedback does not identify the reviewed message.');
          if (layers.length || !evidence.receipt.bound) return;
        }
        proven.add(t.capability);
        return settle(t,'Confirmed');
      }
      const host = hostFor(t);
      const chip = t.kind === 'reaction' && chipFor(t,host,true);
      if (chip?.animating) {
        evidence.animationObserved = true;
        return;
      }
      if (chip && chip.pressed !== 'true') d.reject('The reviewed reaction is no longer selected.');
      if (phase === 'ready') {
        log('target revalidated', () => ({row:trace.ref(host.row), authorRow:trace.ref(host.authorRow), stamp:trace.ref(host.stamp), own:host.author === bound.operator}));
        if (layers.length) d.reject('Close the unexpected menu or dialog and scan again.');
        log('before scroll', () => trace.position(chip ? chip.control : host.row));
        (chip ? chip.control : host.row).scrollIntoView({block:'center',behavior:'instant'});
        log('after scroll', () => trace.position(chip ? chip.control : host.row));
        nextPhase('controls');
        if (!chip) {
          const before = moreState(host);
          evidence.beforeReveal = before.counts;
          if (before.counts.owned > 1) d.reject('The reviewed row has competing More controls.');
          if (!before.counts.owned || before.counts.hidden) {
            clearPanel(host.row);
            if (d.clickability(host.row) === 'available') {
              host.row.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
              revealAfter = performance.now() + 350;
              log('row mouseover', () => trace.position(host.row));
            } else {
              log('row reveal obstructed', () => trace.position(host.row));
            }
          }
        }
      } else if (phase === 'controls') {
        if (layers.length) d.reject('An unexpected menu or dialog opened.');
        if (chip) {
          click(chip.control,t);
          nextPhase('outcome');
        } else {
          if (performance.now() < revealAfter) return;
          let inspected = moreState(host);
          if (inspected.counts.obstructed === 1 && clearPanel(inspected.control)) {
            inspected = moreState(host);
          }
          evidence.controls = inspected.counts;
          if (inspected.counts.owned > 1) d.reject('The reviewed row has competing More controls.');
          opener = inspected.opener;
          if (!opener && !evidence.focusTarget && (!inspected.counts.owned || inspected.counts.hidden)) {
            const focusTarget = [host.wrapper,host.row].find(el => el?.hasAttribute('tabindex') && d.clickability(el) === 'available');
            evidence.focusTarget = !focusTarget ? 'none' : focusTarget === host.row ? 'row' : 'wrapper';
            focusTarget?.focus({preventScroll:true});
            evidence.focusLanded = !!focusTarget && document.activeElement === focusTarget;
            log('focus checked', () => ({target:evidence.focusTarget, landed:evidence.focusLanded}));
            return;
          }
          if (!opener) return;
          existingSurfaces = new Set(d.all(document,d.surfaces));
          click(opener);
          nextPhase('menu');
        }
      } else if (phase === 'menu') {
        if (!layers.length) return;
        menu = d.single(layers);
        evidence.menu = {menuRole:!!menu?.matches('[role="menu"]'), fresh:!!menu && !existingSurfaces.has(menu)};
        if (evidence.menu.menuRole) Object.assign(evidence.menu,d.menuEvidence(menu,opener,t));
        if (!evidence.menu.fresh || !evidence.menu.linked) d.reject('Discord did not bind the open menu to the reviewed row.');
        const items = d.surfaceControls(menu,'[role="menuitem"]').filter(d.enabled);
        const edits = items.filter(el => /^Edit Message$/i.test(d.label(el)));
        const deletes = items.filter(el => /^Delete Message$/i.test(d.label(el)));
        evidence.menu.editMatches = edits.length;
        evidence.menu.deleteMatches = deletes.length;
        if (!d.single(edits)) {
          d.reject('Discord does not offer author editing on this exact message.');
        }
        const item = d.single(deletes);
        if (!item) d.reject('This message has no unique Delete Message control.');
        existingSurfaces = new Set(d.all(document,d.surfaces));
        dialogId = item.getAttribute('aria-controls');
        // A changed client might apply this choice without a dialog.
        click(item,t);
        nextPhase('dialog');
      } else if (phase === 'dialog') {
        if (!layers.length || (layers.length === 1 && layers[0] === menu)) return;
        dialog = d.single(layers);
        const confirmation = evidence.confirmation = {
          detailsPresent:!!dialog?.hasAttribute('aria-details'),
          dialogRole:!!dialog?.matches('[role="dialog"],[aria-modal="true"]'),
          fresh:!!dialog && !existingSurfaces.has(dialog),
          rowBound:!!dialog && d.boundToRow(dialog,t,true),
          controlsLink:dialogId === null ? 'absent' : dialog?.id === dialogId && d.uniqueId(dialog) ? 'matched' : 'conflict'
        };
        if (!confirmation.dialogRole || !confirmation.fresh || !confirmation.rowBound || confirmation.controlsLink === 'conflict') {
          d.reject('The confirmation does not independently identify this message. Check Discord before proceeding.');
        }
        const headings = d.surfaceControls(dialog,'h1,h2,h3,[role="heading"]');
        const heading = d.single(headings);
        confirmation.headings = headings.length;
        confirmation.deleteHeading = !!heading && /^Delete Message$/i.test(heading.textContent.trim());
        if (!confirmation.deleteHeading) d.reject('The confirmation has no unique Delete Message heading.');
        const buttons = d.surfaceControls(dialog,'button,[role="button"]').filter(el => /^Delete$/i.test(d.label(el)));
        confirmation.deleteButtons = buttons.length;
        const button = d.single(buttons);
        if (!button) d.reject('The confirmation has no unique Delete button.');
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
        if (!document.hasFocus()) d.reject('The Discord tab lost focus. Review the conversation again.');
        const checkedPhase = phase;
        try { step(queue[index]); }
        finally { log('execution check', () => ({phase:checkedPhase, scopeVerified:true, tabFocused:document.hasFocus(), evidence})); }
        if (state !== 'running' || index !== current) return;
        if (performance.now() >= deadline) {
          log('timeout', () => ({phase}));
          if (phase === 'controls' && evidence.controls) {
            const {owned, hidden, disabled, obstructed} = evidence.controls;
            if (!owned) d.reject('No More control matched the reviewed row and its action toolbar.');
            if (hidden) d.reject('The reviewed message’s More control is hidden and cannot be safely activated.');
            if (disabled) d.reject('The reviewed message’s More control is disabled.');
            if (obstructed) d.reject('The reviewed message’s More control is covered or outside the viewport.');
          }
          const reason = {
            menu:'The message menu did not appear.',
            dialog:'A confirmation for the reviewed message did not appear. Check the message in Discord.',
            outcome:'Discord did not confirm this exact action. Check the message or reaction before reconciling.'
          };
          d.reject(reason[phase] || 'The action timed out.');
        }
        timer = setTimeout(tick,150);
      } catch (error) {
        proven.delete(queue[index].capability);
        if (!outstanding) results.push({key:queue[index].key,outcome:'Failed'});
        retainFailure(safeReason(error));
        end(safeReason(error));
      }
    }
    function reconcile({rowId,attempt,checked}) {
      const action = unresolved.get(rowId);
      if (checked !== true || !action || action.attempt !== attempt) d.reject('Check the exact target in Discord before recording reconciliation.');
      const scope = d.scope();
      if (action.operator !== scope.operator || action.path !== '/channels/' + scope.guild + '/' + scope.channel) {
        d.reject('Reopen the original conversation with the same Discord account to reconcile this action.');
      }
      if (d.visible(document,d.surfaces).length) d.reject('Dismiss the open Discord menu or dialog before recording reconciliation.');
      unresolved.delete(rowId);
      expire('Manual reconciliation recorded. Scan again to review any new action.');
    }
    function command(msg) {
      if (signal.signal.aborted) return;
      if (['start','pause','resume','skip','stop'].includes(msg.cmd)) log('command', () => ({command:msg.cmd,state}));
      try {
        if (msg.cmd === 'scan' && !['scanning','running','paused'].includes(state)) return scan(msg.filter);
        if (msg.cmd === 'reconcile' && !['scanning','running','paused'].includes(state)) return reconcile(msg);
        if (msg.cmd === 'start' && state === 'review' && msg.revision === revision) {
          checkScope();
          if (msg.typed !== 'DELETE' || msg.ack !== true || !Array.isArray(msg.keys)) d.reject('Confirmation is incomplete.');
          if (!plan.length || msg.keys.length !== plan.length || plan.some((t,i) => msg.keys[i] !== t.key)) {
            d.reject('The command does not match the complete reviewed set. Scan again.');
          }
          if (plan.length !== 1 && plan.some(t => !proven.has(t.capability))) {
            d.reject('An experimental operation requires exactly one eligible target. Use a disposable conversation or narrower date range.');
          }
          queue = plan.slice();
          for (const t of queue) {
            const host = hostFor(t);
            if (t.kind === 'reaction' && chipFor(t,host).pressed !== 'true') d.reject('Reaction selection changed.');
          }
          state = 'running';
          ready();
          update('Waiting for the first target.');
        } else if (msg.cmd === 'pause' && state === 'running') {
          clearTimeout(timer);
          unselectedSince = null;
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
        } else if (msg.cmd === 'stop' && ['running','paused'].includes(state)) {
          if (outstanding) retainFailure('Stopped during an outstanding action.');
          evidence = null;
          end('Stopped. Remaining targets were left untouched.');
        }
      } catch (error) { expire(safeReason(error)); }
    }
    return {command, close};
  };
})();
