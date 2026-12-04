const PreviewPage = (() => {
  'use strict';

  // Each immutable example belongs to one selection in this document.
  function open(read, settings, changed, selectionCurrent, clock) {
    const binding = read();
    const review = PreviewEvidence.review(binding, settings);
    if (!review) return null;
    return PreviewSimulation.open(review, selection => {
      const latest = read();
      if (selection.moderator && !latest?.canModerate) return 'The invented permission grant changed.';
      if (latest?.conversation?.operator !== binding.conversation.operator) return 'The invented operator changed.';
      if (latest !== binding) return 'The reviewed conversation or history changed.';
      if (!selectionCurrent(selection)) return 'Filters or author selection changed. Start a new review.';
      const { from, to } = ReviewFilters.dateBounds(selection);
      if (selection.timeZone !== PreviewEvidence.timeZone() || from !== selection.from || to !== selection.to) {
        return 'Local time zone or resolved date range changed. Start a new review.';
      }
      return '';
    }, changed, clock);
  }

  function mount(panel) {
    let binding = PreviewEvidence.example('one-to-one');
    let run;
    const clock = {
      now: () => performance.now(),
      setTimeout: (callback, delay) => window.setTimeout(callback, delay),
      clearTimeout: timer => window.clearTimeout(timer)
    };
    const guide = GuidedOffline.mount(panel, {
      inspect: () => PreviewEvidence.inspect(binding),
      filterError: ReviewFilters.filterError,
      select(kind) {
        binding = PreviewEvidence.example(kind);
        guide.reset(kind);
      },
      open(settings, changed, _clock, selectionCurrent) {
        run = open(() => binding, settings, changed, selectionCurrent, clock);
        return run;
      }
    });
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    const invalidate = () => run?.stop('Navigation ended the reviewed scope.');
    window.navigation?.addEventListener('navigate', invalidate, options);
    window.addEventListener('hashchange', invalidate, options);
    window.addEventListener('popstate', invalidate, options);
    window.addEventListener('pagehide', guide.close, options);
    panel.querySelector('#close').addEventListener('click', dispose, options);
    window.addEventListener('pagehide', dispose, options);
    function dispose() {
      lifetime.abort();
      run = null;
      binding = null;
    }
    panel.hidden = false;
    guide.reset(binding.conversation.kind);
  }

  return Object.freeze({ open, mount });
})();

if (location.protocol === 'chrome-extension:' && window === window.top) {
  PreviewPage.mount(document.getElementById('ddmw-overlay'));
}
