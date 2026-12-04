// Compute an outcome from one reviewed value. Never read or modify a conversation.
const PreviewSimulation = (() => {
  'use strict';

  function simulate(target) {
    if (target.kind === 'message' || target.kind === 'reaction') {
      return { outcome: 'confirmed', reason: 'Simulated from the invented review.' };
    }
    return { outcome: 'failed', reason: 'Unsupported simulated operation.' };
  }

  function open(review, current, changed, clock, execute = simulate) {
    const { selection, targets, moderator } = review;
    const items = targets.map(target => ({ target, outcome: 'pending', reason: '' }));
    let mode = 'review';
    let reason = '';
    let index = 0;
    let generation = 0;
    let timer;
    let activeMs = 0;
    let startedAt = 0;
    let confirmedMs = 0;
    let sampleStart = 0;
    const elapsed = () => activeMs + (mode === 'running' ? clock.now() - startedAt : 0);
    const terminal = () => mode === 'complete' || mode === 'stopped' || mode === 'stalled';

    function transition(next, detail = '') {
      clock.clearTimeout(timer);
      generation++;
      activeMs = elapsed();
      if (next === 'running') startedAt = clock.now();
      mode = next;
      reason = detail;
      if (terminal()) {
        for (const item of items.slice(index)) {
          item.outcome = 'unattempted';
          item.reason = 'Simulation ended before this item.';
        }
      }
      changed();
    }

    function stop(detail = 'Stopped by the operator.') {
      if (!terminal()) transition('stopped', detail);
    }

    function valid(token = generation) {
      if (generation !== token || terminal()) return false;
      const error = current(selection);
      if (error) stop(error);
      return generation === token && !terminal();
    }

    function advance() {
      const token = ++generation;
      timer = clock.setTimeout(() => {
        if (mode !== 'running' || generation !== token) return;
        const attempt = ++generation;
        if (!valid(attempt)) return;
        let result;
        try {
          result = execute(targets[index]);
        } catch {
          result = { outcome: 'failed', reason: 'The simulation could not compute a result.' };
        }
        if (!valid(attempt)) return;
        if (!['confirmed', 'failed', 'unknown'].includes(result?.outcome)) {
          result = { outcome: 'unknown', reason: 'The simulation returned an indeterminate result.' };
        }
        items[index].outcome = result.outcome;
        items[index].reason = result.reason;
        index++;
        if (result.outcome !== 'confirmed') {
          transition('stalled', result.reason);
          return;
        }
        confirmedMs += elapsed() - sampleStart;
        nextItem();
      }, 650);
    }

    function nextItem() {
      if (index === items.length) {
        transition('complete');
        return;
      }
      sampleStart = elapsed();
      if (mode === 'running') advance();
      changed();
    }

    function start() {
      const token = generation + 1;
      transition('running');
      if (generation === token) advance();
    }

    function state() {
      const counts = { confirmed: 0, failed: 0, skipped: 0, unknown: 0, unattempted: 0, pending: 0 };
      for (const item of items) counts[item.outcome]++;
      const total = items.length;
      const remaining = counts.pending;
      const settled = total - remaining - counts.unattempted;
      return Object.freeze({
        mode, reason, terminal: terminal(), phase: 'simulate', index, total, remaining, settled,
        percent: total ? Math.floor(100 * settled / total) : 0, liveActions: 0,
        current: mode === 'review' || terminal() ? null : targets[index],
        canResume: mode === 'paused', canSkip: mode === 'paused',
        counts: Object.freeze(counts), items: Object.freeze(items.map(item => Object.freeze({ ...item }))),
        elapsedMs: elapsed(), estimateMs: mode === 'running' && counts.confirmed >= 2 && confirmedMs > 0
          ? remaining * confirmedMs / counts.confirmed : null
      });
    }

    return Object.freeze({
      ...review, get state() { return state(); }, stop,
      confirm(irreversible, scope, text, acknowledged, phrase) {
        if (mode !== 'review' || !valid() || !targets.length) return;
        if (irreversible !== true || scope !== true || text !== 'DELETE') return;
        if (moderator && (!moderator.selectedAuthors.length || acknowledged !== true || phrase !== 'MODERATOR DELETE')) return;
        start();
      },
      finishEmpty() {
        if (mode === 'review' && !targets.length && valid() && (!moderator || moderator.selectedAuthors.length)) transition('complete');
      },
      pause() { if (mode === 'running' && valid()) transition('paused'); },
      resume() { if (mode === 'paused' && valid()) start(); },
      skip() {
        if (mode !== 'paused' || !valid()) return;
        Object.assign(items[index++], { outcome: 'skipped', reason: 'Skipped by the operator.' });
        nextItem();
      }
    });
  }

  return Object.freeze({ open });
})();
