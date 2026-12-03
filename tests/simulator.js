// Controller and simulated gestures for the disposable offline fixture.
const ConversationReview = (() => {
  'use strict';

  const evidence = ConversationEvidence;
  const moreActions = ':scope > button[aria-label="More actions"]';
  let active;
  let openRequest = 0;
  // A late popup/receipt from a closed run must never satisfy a new attempt.
  const usedLinks = new Set();
  const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

  function describe(ctx) {
    return Object.freeze({
      kind: ctx.kind, server: ctx.server, channel: ctx.channel, peer: ctx.peerId, operator: ctx.operatorId,
      ...(ctx.roster && { title: ctx.title, members: Object.freeze(ctx.membership.split(' ')) }),
      ...(ctx.parent && { parent: ctx.parent, parentKind: ctx.parentKind, layout: ctx.layout, title: ctx.title }),
      ...(ctx.chatPaneId && { chatPaneId: ctx.chatPaneId, title: ctx.title }),
      ...(ctx.membership && ctx.parent && { membership: ctx.membership }),
      ...(ctx.starterId && { starter: ctx.starterId })
    });
  }

  function inspect(panel) {
    const ctx = evidence.context(panel);
    return Object.freeze({
      conversation: ctx ? describe(ctx) : null,
      canModerate: Boolean(evidence.moderatorPermission(ctx)),
      timeZone: localTimeZone()
    });
  }

  function open(panel, settings, changed = () => {}, clock = window, selectionCurrent = () => true) {
    const request = ++openRequest;
    active?.stop('Review replaced');
    if (request !== openRequest) return null;
    const ctx = evidence.context(panel);
    const timeZone = localTimeZone();
    const filter = evidence.filters(settings, ctx?.kind);
    if (!ctx || !filter) return null;

    const permission = filter.moderator && evidence.moderatorPermission(ctx);
    if (filter.moderator && !permission) return null;
    const matches = permission && evidence.matchingAuthors(ctx, filter);
    if (permission && filter.selectedAuthors.some(id => !matches.authors.some(author => author.id === id))) return null;
    const moderator = permission && Object.freeze({
      permission: Object.freeze({ server: ctx.server, channel: ctx.channel, operator: ctx.operatorId,
        name: 'Manage Messages', effective: permission.dataset.effective }),
      authors: matches.authors, selectedAuthors: filter.selectedAuthors, unresolved: matches.unresolved
    });
    const { targets, exclusions } = evidence.plan(ctx, filter);
    const reviewedTargets = Object.freeze(targets.map(({ row, control, ...target }) => Object.freeze(target)));
    const outcomes = targets.map(() => 'pending');
    const reasons = targets.map(() => '');
    const selection = Object.freeze({
      displayName: filter.displayName, deleteMessages: filter.deleteMessages, undoReactions: filter.undoReactions,
      moderator: filter.moderator, selectedAuthors: filter.selectedAuthors,
      rangeMode: settings.rangeMode,
      fromDate: typeof settings.fromDate === 'string' ? settings.fromDate : '',
      toDate: typeof settings.toDate === 'string' ? settings.toDate : '',
      timeZone, from: filter.from, to: filter.to
    });
    const bindings = Object.values(ctx).filter(value => value instanceof Element);
    const scopedPane = Boolean(ctx.parent || ctx.chatPaneId);
    const trackOutcome = filter.moderator || ctx.kind === 'forum-post' || Boolean(ctx.chatPaneId);
    const serverRows = new Set(ctx.server ? targets.map(target => target.row) : []);
    if (moderator) {
      for (const row of matches.rows) serverRows.add(row);
    }
    const confirmedDeletions = new Set();
    const changedRows = new Set();
    const scopedChips = new Map();
    if (trackOutcome) {
      for (const target of targets) {
        if (target.kind !== 'reaction') continue;
        if (!scopedChips.has(target.row)) scopedChips.set(target.row, []);
        scopedChips.get(target.row).push(target);
      }
    }
    const changedChips = new Set();
    let mode = 'review';
    let phase = 'delay';
    let reason = '';
    let index = 0;
    let timer;
    let generation = 0;
    let polls = 0;
    let dispatched = false;
    let opener;
    let surfaceId;
    let priorSurfaces;
    let boundSurface;
    let surfaceChanged;
    let receiptId;
    let priorReceipts;
    let validating = false;
    let advancing = false;
    let elapsed = 0;
    let runningSince;
    let itemStartedAt = 0;
    let sampleTime = 0;
    let samples = 0;
    const now = clock === window ? () => performance.now() : () => clock.now();

    function elapsedTime() {
      return elapsed + (mode === 'running' ? now() - runningSince : 0);
    }

    function transition(nextMode) {
      if (mode === 'running') elapsed = elapsedTime();
      if (nextMode === 'running') runningSince = now();
      mode = nextMode;
    }

    function snapshot() {
      const interrupted = mode === 'paused' || mode === 'stalled';
      const canResume = interrupted && (!dispatched || outcomes[index] === 'pending');
      const terminal = mode === 'complete' || mode === 'stopped' || (mode === 'stalled' && !canResume);
      const dispositions = Object.freeze(outcomes.map(outcome => terminal && outcome === 'pending' ? 'unattempted' : outcome));
      const counts = { confirmed: 0, skipped: 0, failed: 0, unknown: 0, unattempted: 0, pending: 0 };
      for (const outcome of dispositions) counts[outcome]++;
      const total = targets.length;
      const settled = total - counts.pending - counts.unattempted;
      const remaining = counts.pending;
      return Object.freeze({
        mode, phase, reason, index, terminal, canResume, canSkip: interrupted && !dispatched,
        outcomes: dispositions, counts: Object.freeze(counts),
        items: Object.freeze(reviewedTargets.map((target, i) => Object.freeze({
          target, outcome: dispositions[i], reason: reasons[i]
        }))),
        current: mode === 'review' || terminal ? null : reviewedTargets[index],
        total, settled, remaining, percent: total ? Math.floor(settled * 100 / total) : 0,
        elapsedMs: elapsedTime(),
        estimateMs: mode === 'running' && samples >= 2 && sampleTime > 0 ? remaining * sampleTime / samples : null
      });
    }

    const changes = new MutationObserver(validateContext);
    const lifetime = new AbortController();
    const listen = { signal: lifetime.signal };
    changes.observe(document.documentElement, {
      attributeOldValue: true, childList: true, subtree: true, characterData: true
    });
    window.addEventListener('pagehide', invalidate, listen);
    window.addEventListener('hashchange', invalidate, listen);
    window.addEventListener('popstate', invalidate, listen);
    window.navigation?.addEventListener('navigate', invalidate, listen);
    const run = Object.freeze({
      conversation: describe(ctx), moderator, selection, exclusions, targets: reviewedTargets,
      confirm, finishEmpty, pause, resume, skip, stop,
      get state() { return snapshot(); }
    });
    active = run;
    return run;

    function invalidate() { stop('Context changed. Start a new review.'); }

    function validateContext(records = []) {
      if (active !== run || validating) return false;
      let selected;
      validating = true;
      try {
        selected = selectionCurrent(selection);
      } finally {
        validating = false;
      }
      if (active !== run) return false;
      if (!selected) {
        stop('Filters or author selection changed. Start a new review.');
        return false;
      }
      const { from, to } = evidence.dateBounds(selection);
      if (localTimeZone() !== selection.timeZone || from !== selection.from || to !== selection.to) {
        stop('Local time zone or resolved date range changed. Start a new review.');
        return false;
      }
      const current = evidence.context(panel);
      const mutations = [...records, ...changes.takeRecords()];
      const lostBinding = mutations.some(record => {
        if (ctx.roster?.contains(record.target) || ctx.groupName?.contains(record.target) ||
            (scopedPane && evidence.paneContextChanged(ctx, record))) return true;
        if (record.type === 'attributes') return bindings.some(el => record.target.contains(el));
        return Array.from(record.removedNodes).some(node => bindings.some(el => node.contains(el)));
      });
      if (lostBinding || !current || Object.keys(ctx).some(key => ctx[key] !== current[key]) ||
          (moderator && moderatorScopeChanged(current, mutations))) {
        invalidate();
        return false;
      }
      for (const record of mutations) {
        if (serverRows.has(record.target) && evidence.sourceChanged(record)) changedRows.add(record.target);
        if (scopedPane || moderator) trackScopedRows(record);
      }
      if (moderator && (changedRows.size || changedChips.size)) {
        invalidate();
        return false;
      }
      if (phase === 'menu' || phase === 'dialog') trackSurface(mutations, surfaceId);
      if (phase === 'outcome' && trackOutcome) trackSurface(mutations, receiptId);
      return true;
    }

    function moderatorScopeChanged(current, mutations) {
      if (evidence.moderatorPermission(current) !== permission) return true;
      // A permission or navigation change expires the review even if it reverted before observation.
      if (mutations.some(record => evidence.moderatorContextChanged(ctx, record))) return true;
      const live = evidence.matchingAuthors(current, filter);
      if (live.unresolved !== matches.unresolved || [...live.rows].some(row => !matches.rows.has(row))) return true;
      const deleting = dispatched && targets[index]?.kind === 'message' ? targets[index].row : null;
      return [...matches.rows].some(row => !live.rows.has(row) && !confirmedDeletions.has(row) &&
        !(row === deleting && !row.isConnected));
    }

    function trackScopedRows(record) {
      if (record.type === 'childList') {
        for (const row of record.addedNodes) {
          if (serverRows.has(row)) changedRows.add(row);
        }
        if (record.target === ctx.root) {
          const removalExpected = dispatched && targets[index]?.kind === 'message' ? targets[index].row : null;
          for (const row of record.removedNodes) {
            if (row !== removalExpected && serverRows.has(row)) changedRows.add(row);
          }
          return;
        }
      }
      const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      const row = element?.closest('li');
      if (serverRows.has(row) && evidence.scopedRowChanged(record, row, ctx.kind)) changedRows.add(row);
      for (const target of scopedChips.get(row) ?? []) {
        if (evidence.scopedReactionChanged(record, target)) changedChips.add(target.control);
        if ((ctx.chatPaneId || moderator) && record.target === target.control && record.attributeName === 'aria-pressed' &&
            !(dispatched && targets[index] === target && record.oldValue === 'true' &&
              target.control.getAttribute('aria-pressed') === 'false')) changedChips.add(target.control);
      }
    }

    function trackSurface(mutations, expectedId) {
      const selector = '#' + CSS.escape(expectedId);
      for (const mutation of mutations) {
        if (boundSurface && mutation.type === 'attributes' &&
            ((scopedPane && mutation.target === boundSurface) || (moderator && boundSurface.contains(mutation.target)))) {
          surfaceChanged = true;
        }
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const match = node.matches(selector) ? node : node.querySelector(selector);
          if (match && boundSurface && match !== boundSurface) surfaceChanged = true;
          if (match) boundSurface = match;
        }
        if (boundSurface && Array.from(mutation.removedNodes).some(node => node.contains(boundSurface))) {
          surfaceChanged = true;
        }
      }
    }

    function cancelWait() {
      generation++;
      clock.clearTimeout(timer);
    }

    function finish(nextMode, message) {
      cancelWait();
      changes.disconnect();
      lifetime.abort();
      if (active === run) active = null;
      transition(nextMode);
      reason = message;
      changed();
    }

    function stop(message = 'Stopped') {
      if (active !== run) return;
      if (outcomes[index] === 'pending') {
        if (dispatched) {
          outcomes[index] = 'unknown';
          reasons[index] = 'Simulation was dispatched before its outcome could be verified.';
        } else if (mode === 'stalled') {
          outcomes[index] = 'failed';
        }
      }
      finish('stopped', message);
    }

    function schedule(delay, notify = true) {
      cancelWait();
      const token = generation;
      timer = clock.setTimeout(() => {
        if (token !== generation || mode !== 'running') return;
        const callback = ++generation;
        timer = undefined;
        // A handler may resume the queue while its original gesture is still on the stack.
        if (advancing) return schedule(delay, false);
        advancing = true;
        try {
          if (validateContext() && callback === generation && mode === 'running') advance();
        } catch {
          if (mode === 'running' && callback === generation) stall('Simulation was interrupted.');
        } finally {
          advancing = false;
        }
      }, delay);
      if (notify) changed();
    }

    function waitAgain(message) {
      if (++polls >= 25) stall(message);
      else schedule(100);
    }

    function stall(message) {
      reasons[index] = message;
      if (dispatched) outcomes[index] = 'unknown';
      else if (moderator) outcomes[index] = 'failed';
      if (moderator) return finish('stopped', message);
      transition('stalled');
      reason = message;
      changed();
    }

    function deliberateDelay() { return 1000 + Math.floor(Math.random() * 1001); }

    function beginItem() {
      dispatched = false;
      opener = null;
      boundSurface = null;
      priorSurfaces = null;
      priorReceipts = null;
      reason = '';
      if (index === targets.length) return finish('complete', 'Reviewed set exhausted');
      phase = 'delay';
      itemStartedAt = elapsedTime();
      transition('running');
      schedule(deliberateDelay());
    }

    function confirm(irreversible, selectedConversation, text, moderatorAck, moderatorText) {
      if (mode !== 'review' || !validateContext() || !targets.length ||
          (moderator && (moderator.unresolved || !moderator.selectedAuthors.length ||
            moderatorAck !== true || moderatorText !== 'MODERATOR DELETE')) ||
          irreversible !== true || selectedConversation !== true || text !== 'DELETE') return false;
      beginItem();
      return true;
    }

    function finishEmpty() {
      if (mode !== 'review' || targets.length || !validateContext()) return;
      finish('complete', 'No eligible targets were reviewed.');
    }

    function pause() {
      if (mode !== 'running' || !validateContext()) return;
      cancelWait();
      transition('paused');
      changed();
    }

    function resume() {
      if (!run.state.canResume || !validateContext()) return;
      transition('running');
      reason = '';
      reasons[index] = '';
      polls = 0;
      // Resume the same phase. A timed-out menu/dialog is inspected again;
      // its opener is never clicked twice.
      schedule(phase === 'delay' ? deliberateDelay() : 100);
    }

    function skip() {
      if (!run.state.canSkip || !validateContext()) return;
      reasons[index] = reasons[index] ? 'Skipped by the operator after a block. ' + reasons[index] : 'Skipped by the operator.';
      outcomes[index++] = 'skipped';
      beginItem();
    }

    function perform(gesture, delay) {
      const token = generation;
      gesture();
      if (token === generation && mode === 'running' && validateContext() && token === generation) schedule(delay);
    }

    function openPopup(button, next) {
      const expected = evidence.enabled(button) && evidence.link(button, 'aria-controls');
      if (!expected || usedLinks.has(expected) || button.getAttribute('aria-haspopup') !== next) {
        return stall('Missing fresh scoped opener');
      }
      usedLinks.add(expected);
      surfaceId = expected;
      boundSurface = null;
      surfaceChanged = false;
      opener = button;
      priorSurfaces = new Set(document.querySelectorAll('[role="menu"], [role="dialog"], [aria-modal="true"]'));
      // Set the phase before dispatch. A synchronous Pause/Stop must survive
      // the handler and Resume must never dispatch the same opener again.
      phase = next;
      polls = 0;
      perform(() => button.click(), 100);
    }

    function commit(button) {
      if (!evidence.enabled(button)) return stall('Control unavailable');
      receiptId = evidence.link(button, 'aria-details');
      if (!receiptId || usedLinks.has(receiptId)) return stall('Missing fresh outcome binding');
      usedLinks.add(receiptId);
      priorReceipts = new Set(ctx.feedback.children);
      if (trackOutcome) {
        boundSurface = null;
        surfaceChanged = false;
      }
      dispatched = true;
      phase = 'outcome';
      polls = 0;
      perform(() => button.click(), 100);
    }

    function observeOutcome(target, row) {
      if (trackOutcome && surfaceChanged) return stall('Expected outcome evidence changed');
      const result = evidence.receipt(ctx, receiptId, target, priorReceipts);
      if (result === 'refused') {
        if (!row || (target.kind === 'reaction' && !evidence.reaction(row, target, true))) {
          return stall('Refusal conflicts with the observed target state');
        }
        outcomes[index] = 'failed';
        transition('stalled');
        reasons[index] = reason = 'Simulated action explicitly refused.';
        return changed();
      }
      // Deletion needs an affirmative bound receipt. Virtualization alone
      // supplies none. A reaction needs an observable selected -> unselected
      // transition on the same identified host, emoji, variant and account.
      const rowGone = !ctx.root.querySelector(':scope > [data-message="' + target.message + '"]');
      const confirmed = target.kind === 'message'
        ? result === 'deleted' && rowGone && !target.row.isConnected
        : row && evidence.reaction(row, target, false);
      if (!confirmed) return waitAgain('Outcome unknown. Review stopped at this item.');
      if (moderator && target.kind === 'message') confirmedDeletions.add(target.row);
      sampleTime += elapsedTime() - itemStartedAt;
      samples++;
      reasons[index] = '';
      outcomes[index++] = 'confirmed';
      beginItem();
    }

    function advance() {
      const target = targets[index];
      if (changedRows.has(target.row)) {
        return stall(scopedPane ? 'Reviewed row evidence changed' : 'Reviewed source or publication evidence changed');
      }
      if (changedChips.has(target.control)) return stall('Reviewed reaction evidence changed');
      const row = evidence.resolve(ctx, target, filter);
      if (phase === 'outcome') return observeOutcome(target, row);
      if (!row) return stall('Reviewed row unavailable or changed');

      if (phase === 'delay' || phase === 'hover') {
        if (evidence.openSurfaces().length) return stall('Unexpected open menu or dialog');
        if (target.kind === 'reaction') return commit(evidence.reaction(row, target, true));
        if (phase === 'delay') {
          phase = 'hover';
          perform(() => row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })), 350);
          return;
        }
        return openPopup(evidence.messageControl(ctx, row, moreActions, 'open-message-actions', target), 'menu');
      }

      if (surfaceChanged) return stall(scopedPane ? 'Expected surface changed' : 'Expected surface was replaced');
      const open = evidence.openSurfaces();
      if (!open.length) return waitAgain('Expected a unique target-bound ' + phase);
      const surface = evidence.popup(ctx, phase, surfaceId, target, open);
      if (!surface || surface !== boundSurface || priorSurfaces.has(surface) ||
          opener.getAttribute('aria-controls') !== surfaceId) {
        return stall('Unrelated, stale or ambiguous surface');
      }
      if (phase === 'menu') {
        if (!evidence.enabled(opener) ||
            opener !== evidence.messageControl(ctx, row, moreActions, 'open-message-actions', target)) {
          return stall('Row opener changed');
        }
        return openPopup(evidence.messageControl(ctx, surface,
          ':scope > button[role="menuitem"][aria-label="Delete message"]', 'open-delete-dialog', target), 'dialog');
      }
      return commit(evidence.messageControl(ctx, surface, ':scope > button[aria-label="Confirm delete message"]', 'confirm-delete', target));
    }
  }

  return Object.freeze({ inspect, filterError: evidence.filterError, open });
})();
