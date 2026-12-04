(() => {
  'use strict';
  const cases = [];
  function check(label, fn) {
    fn();
    cases.push(label);
  }
  function assert(condition) {
    if (!condition) throw new Error('Unexpected preview state.');
  }
  const settings = {
    displayName: 'River', deleteMessages: true, undoReactions: true, moderator: false,
    selectedAuthors: [], rangeMode: 'everything', fromDate: '', toDate: ''
  };
  const clock = () => {
    let callback;
    return { now: () => 0, setTimeout(fn) { callback = fn; }, clearTimeout() {},
      fire() { callback(); }, get pending() { return callback; } };
  };
  const confirm = run => run.confirm(true, true, 'DELETE', true, 'MODERATOR DELETE');

  check('frozen invented review and reconciled dispositions', () => {
    const binding = PreviewEvidence.example('group-dm');
    const review = PreviewEvidence.review(binding, settings);
    assert([binding.rows, binding.rows[1].reaction, review, review.selection, review.conversation.members,
      review.targets, ...review.targets, review.exclusions, ...review.exclusions].every(Object.isFrozen));
    assert(review.loaded === 3 && review.targets.map(t => t.kind).join() === 'message,reaction,message');
    const c = clock();
    const run = PreviewSimulation.open(review, () => '', () => {}, c);
    run.confirm(true, true, 'delete');
    assert(!c.pending && run.state.mode === 'review');
    confirm(run);
    const stale = c.pending;
    run.pause();
    run.skip();
    stale();
    assert(run.state.counts.skipped === 1 && run.state.remaining === 2);
    run.resume();
    const firstStep = c.pending;
    c.fire();
    firstStep();
    assert(run.state.counts.confirmed === 1);
    run.stop();
    c.fire();
    assert(run.state.items.map(i => i.outcome).join() === 'skipped,confirmed,unattempted');
    assert(run.state.total === 3 && run.state.settled === 2 && run.state.liveActions === 0);
  });
  for (const [label, execute, expected] of [
    ['synthetic refusal', () => ({ outcome: 'failed', reason: 'Invented refusal.' }), 'failed'],
    ['indeterminate simulation', () => null, 'unknown'],
    ['synthetic exception', () => { throw new Error(); }, 'failed']
  ]) {
    check(label, () => {
      const c = clock();
      const review = PreviewEvidence.review(PreviewEvidence.example('forum-post'), settings);
      const run = PreviewSimulation.open(review, () => '', () => {}, c, execute);
      confirm(run);
      c.fire();
      run.resume();
      c.fire();
      assert(run.state.terminal && run.state.items.map(i => i.outcome).join() === expected + ',unattempted,unattempted');
      assert(run.state.liveActions === 0);
    });
  }
  for (const [label, replace] of [
    ['permission', b => ({ ...b, canModerate: false })],
    ['operator', b => ({ ...b, conversation: { ...b.conversation, operator: 'other' } })],
    ['scope', () => PreviewEvidence.example('server-announcement')],
    ['history replacement', () => PreviewEvidence.example('server-text')]
  ]) {
    check('invented ' + label + ' invalidates a pending step', () => {
      const c = clock();
      let binding = PreviewEvidence.example('server-text');
      const config = { ...settings, moderator: true, selectedAuthors: [binding.rows[1].author], undoReactions: false };
      const run = PreviewPage.open(() => binding, config, () => {}, () => true, c);
      run.confirm(true, true, 'DELETE', true, 'moderator delete');
      assert(run.state.mode === 'review');
      confirm(run);
      assert(run.state.mode === 'running');
      binding = replace(binding);
      c.fire();
      assert(run.state.mode === 'stopped' && run.state.counts.unattempted === 1 && run.state.settled === 0);
    });
  }

  check('unsupported and ambiguous input cannot produce a review', () => {
    for (const kind of ['unknown', 'ambiguous', 'toString']) {
      const binding = PreviewEvidence.example(kind);
      assert(binding.unavailable && PreviewEvidence.review(binding, settings) === null);
    }
  });
  check('copied sample values confer no evidence authority', () => {
    const copy = { ...PreviewEvidence.example('server-text') };
    assert(!PreviewEvidence.inspect(copy).conversation && PreviewEvidence.review(copy, settings) === null);
  });
  check('moderation requires a scoped grant and explicit matching accounts', () => {
    for (const kind of ['one-to-one', 'private-thread', 'voice-chat', 'server-text']) {
      assert(!PreviewEvidence.review(PreviewEvidence.example(kind), {
        ...settings, moderator: true, selectedAuthors: ['100000000009999']
      }));
    }
  });
  check('nested delivery of the same timer computes each reviewed target once', () => {
    const c = clock();
    const review = PreviewEvidence.review(PreviewEvidence.example('one-to-one'), settings);
    const computed = [];
    const run = PreviewSimulation.open(review, () => '', () => {}, c, target => {
      computed.push(target.message);
      if (computed.length === 1) c.fire();
      return { outcome: 'confirmed', reason: 'Computed once.' };
    });
    confirm(run);
    for (const target of review.targets) c.fire();
    assert(computed.join() === review.targets.map(target => target.message).join());
    assert(run.state.mode === 'complete' && run.state.counts.confirmed === review.targets.length);
  });

  for (const outcome of ['failed', 'unknown']) {
    check('final ' + outcome + ' result keeps the reviewed keys and cannot replay', () => {
      const c = clock();
      const review = PreviewEvidence.review(PreviewEvidence.example('server-text'), settings);
      const computed = [];
      const run = PreviewSimulation.open(review, () => '', () => {}, c, target => {
        computed.push(target);
        return { outcome: computed.length === review.targets.length ? outcome : 'confirmed', reason: 'Test result.' };
      });
      confirm(run);
      for (const target of review.targets) c.fire();
      run.resume();
      run.skip();
      confirm(run);
      c.fire();
      assert(computed.length === review.targets.length && computed.every((target, i) => target === review.targets[i]));
      const state = run.state;
      assert(state.terminal && state.settled === 3 && state.remaining === 0 && state.percent === 100);
      assert(state.items.map(item => item.outcome).join() === 'confirmed,confirmed,' + outcome);
      assert(state.items.every((item, i) => item.target === computed[i]) && state.liveActions === 0);
    });
  }

  return cases;
})();
