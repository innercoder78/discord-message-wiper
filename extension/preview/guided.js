// Render immutable review data and send commands through the supplied session commands.
const GuidedOffline = (() => {
  'use strict';

  const kinds = {
    'one-to-one': 'I confirm this is a one-on-one DM.',
    'group-dm': 'I confirm this is the selected group DM.',
    'server-text': 'I confirm this is the selected server text channel.',
    'server-announcement': 'I confirm this is the selected server announcement channel.',
    'public-thread': 'I confirm this is the selected public thread and parent channel.',
    'private-thread': 'I confirm this is the selected private thread and parent channel.',
    'forum-post': 'I confirm this is the selected post and parent forum.',
    'voice-chat': 'I confirm this is the open text chat for the selected voice channel.'
  };
  const metrics = {
    confirmed: 'Confirmed', skipped: 'Skipped', failed: 'Failed', unknown: 'Unknown',
    unattempted: 'Unattempted', remaining: 'Remaining'
  };
  const phases = {
    simulate: 'Computing an in-memory outcome', delay: 'Waiting before the next action', hover: 'Checking the message action opener',
    menu: 'Checking the message action menu', dialog: 'Checking the delete confirmation',
    outcome: 'Verifying the simulated outcome'
  };
  const count = (number, noun) => number + ' ' + noun + (number === 1 ? '' : 's');

  function conversationLabel(scope) {
    if (!scope) return 'Conversation could not be verified.';
    const { kind, server, parent, parentKind, channel, title, members, peer } = scope;
    if (kind === 'one-to-one') return 'Fixture DM ' + channel + ' · peer ' + peer;
    if (kind === 'group-dm') return 'Fixture group DM ' + channel + ' · ' + title + ' · members ' + members.join(', ');
    const type = (parentKind ?? kind) === 'server-announcement' ? 'announcement' : 'text';
    const id = 'Fixture server ' + server + ' · ';
    if (kind === 'forum-post') return id + 'parent forum ' + parent + ' · post ' + channel + ' · ' + title;
    if (kind === 'voice-chat') return id + 'voice channel ' + channel + ' text chat · ' + title;
    if (parent) return id + 'parent ' + type + ' channel ' + parent + ' · ' + kind.replace('-', ' ') + ' ' + channel + ' · ' + title;
    return id + type + ' channel ' + channel;
  }

  function definition(label, value) {
    const group = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    group.append(term, description);
    return group;
  }

  function targetLabel(target) {
    const action = target.kind === 'message' ? 'Delete message' : 'Undo ' + target.emoji + ' (' + target.variant + ')';
    return action + ' · ' + target.message + ' · ' + target.name + ' (' + target.author + ')';
  }

  function listing(label, entries, isOpen = false) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    const list = document.createElement('ul');
    details.open = isOpen;
    summary.textContent = label;
    list.className = 'item-list';
    for (const entry of entries) {
      const item = document.createElement('li');
      item.textContent = entry;
      list.append(item);
    }
    details.append(summary, list);
    return details;
  }

  function duration(ms) {
    const seconds = Math.ceil(ms / 1000);
    if (seconds < 60) return seconds + ' s';
    const minutes = Math.floor(seconds / 60);
    return minutes + ' min ' + (seconds % 60) + ' s';
  }

  function mount(panel, commands) {
    const get = id => panel.querySelector('#' + id);
    const confirmationIds = ['irreversible', 'selected-conversation', 'typed', 'moderator-ack', 'moderator-typed'];
    let run;
    let stage = 1;
    let executing = false;
    let ticker;
    let outcomeText;
    let metricText;
    let timingText;
    let live;

    const checked = id => get(id).checked;
    const selectedAuthors = () => Array.from(get('authors').querySelectorAll('input:checked'), input => input.value);
    function settings() {
      return {
        displayName: get('name').value, moderator: checked('moderator'), selectedAuthors: selectedAuthors(),
        deleteMessages: checked('messages'), undoReactions: checked('reactions'),
        rangeMode: checked('all') ? 'everything' : 'date', fromDate: get('from').value, toDate: get('to').value
      };
    }

    function isCurrent(snapshot, selectedKind) {
      const current = settings();
      return panel.isConnected && get('conversation').value === selectedKind &&
        ['displayName', 'moderator', 'deleteMessages', 'undoReactions', 'rangeMode', 'fromDate', 'toDate']
          .every(key => current[key] === snapshot[key]) &&
        current.selectedAuthors.length === snapshot.selectedAuthors.length &&
        snapshot.selectedAuthors.every(id => current.selectedAuthors.includes(id));
    }

    function setText(id, value) {
      const element = get(id);
      if (element.textContent !== value) element.textContent = value;
    }

    function focus(id) { get(id).focus(); }

    function acknowledge() {
      return confirmationIds.map(id => {
        const input = get(id);
        return input.type === 'checkbox' ? input.checked : input.value;
      });
    }

    function clearConfirmation() {
      for (const id of confirmationIds) {
        const input = get(id);
        input.removeAttribute('aria-invalid');
        if (input.type === 'checkbox') input.checked = false;
        else input.value = '';
      }
      setText('confirm-error', '');
      get('confirm').disabled = true;
    }

    function setStep(next, heading) {
      stage = next;
      panel.querySelectorAll('.steps li').forEach((step, i) => {
        if (i + 1 === stage) step.setAttribute('aria-current', 'step');
        else step.removeAttribute('aria-current');
      });
      get('settings-step').hidden = stage !== 1;
      get('review-step').hidden = stage !== 2;
      get('confirmation-step').hidden = stage !== 3 || executing;
      get('run-panel').hidden = stage !== 4 && !executing;
      if (heading) focus(heading);
    }

    function settingsError(message = '', field) {
      for (const id of ['name', 'messages', 'reactions', 'from', 'to']) {
        const element = get(id);
        element.removeAttribute('aria-invalid');
        element.removeAttribute('aria-describedby');
      }
      if (field) {
        get(field).setAttribute('aria-invalid', 'true');
        get(field).setAttribute('aria-describedby', 'settings-error');
      }
      setText('settings-error', message);
      if (field) focus(field);
    }

    function showScope(review) {
      const selection = review?.selection ?? settings();
      const conversation = review?.conversation ?? live.conversation;
      const rows = [
        definition('Conversation', conversationLabel(conversation)),
        definition('Operator', conversation?.operator ?? 'Unverified'),
        definition('Mode', review?.moderator || selection.moderator ? 'Moderator Mode' : 'Normal mode'),
        definition('Local time zone', selection.timeZone ?? live.timeZone),
        definition('Date range', selection.rangeMode === 'everything' ? 'All loaded dates'
          : (selection.fromDate || 'Start date') + ' through ' + (selection.toDate || 'end date') + ' · inclusive')
      ];
      if (review) {
        const messages = review.targets.filter(target => target.kind === 'message').length;
        rows.push(
          definition('Exact display name', selection.displayName),
          definition('Reviewed actions', count(messages, 'message') + ' · ' +
            count(review.targets.length - messages, 'standalone reaction'))
        );
      }
      if (review?.loaded !== undefined) rows.push(definition('Loaded invented rows', review.loaded));
      if (review?.moderator) {
        rows.push(definition('Authorization', 'Effective Manage Messages granted at review'),
          definition('Selected authors', review.moderator.selectedAuthors.join(', ') || 'None selected'));
      }
      get('plan').replaceChildren(...rows);
    }

    function refreshScope() {
      if (!panel.isConnected) return;
      live = commands.inspect();
      get('moderator').disabled = !live.canModerate;
      if (stage !== 1) return;
      if (!live.canModerate) get('moderator').checked = false;
      setText('mode-help', live.canModerate
        ? 'Effective Manage Messages is granted in this fixture channel.'
        : 'Moderator Mode requires an ordinary server text channel and an explicit permission grant.');
      get('moderator-warning').hidden = !checked('moderator');
      setText('message-label', checked('moderator') ? 'Delete messages by selected authors' : 'Delete my messages');
      showScope();
      if (live.unavailable) settingsError(live.unavailable);
      get('review').disabled = Boolean(live.unavailable);
    }

    function showAuthors(moderator) {
      get('moderator-options').hidden = !moderator;
      get('moderator-confirmation').hidden = !moderator;
      const items = [];
      for (const { id, count: messages } of moderator?.authors ?? []) {
        const label = document.createElement('label');
        label.className = 'check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = id;
        input.checked = moderator.selectedAuthors.includes(id);
        label.append(input, 'Account ' + id + ' · ' + count(messages, 'message'));
        items.push(label);
      }
      if (moderator?.unresolved) items.push('Matching authorship is unresolved. Confirmation is blocked.');
      else if (moderator && !items.length) items.push('No matching authors.');
      get('authors').replaceChildren(...items);
    }

    function showReview(review) {
      showAuthors(review.moderator);
      showScope(review);
      setText('conversation-ack', kinds[review.conversation.kind]);
      const total = review.targets.length;
      const authorsRequired = review.moderator && (!review.moderator.selectedAuthors.length || review.moderator.unresolved);
      setText('review-notice', authorsRequired ? 'Confirmation requires a verified author selection.'
        : total ? count(total, 'eligible action') + ' in the loaded history.' : 'No eligible actions in the loaded history.');
      get('continue').disabled = Boolean(authorsRequired);
      setText('continue', total ? 'Continue to confirmation' : 'View outcome');
      const entries = review.targets.map(target => targetLabel(target) + ' · ' + new Date(target.time).toLocaleString());
      const excluded = review.exclusions.map(item => item.row + ' · ' + item.action + ' · ' + item.reason);
      get('review-lists').replaceChildren(
        ...(entries.length ? [listing('Eligible targets (' + entries.length + ')', entries, true)] : []),
        ...(excluded.length ? [listing('Exclusions (' + excluded.length + ')', excluded, !total)] : [])
      );
    }

    function showTime(state) {
      const elapsed = duration(Math.floor(state.elapsedMs / 1000) * 1000);
      const estimate = state.estimateMs === null ? 'Unavailable' : duration(state.estimateMs);
      if (timingText === elapsed + estimate) return;
      timingText = elapsed + estimate;
      get('timing').replaceChildren(definition('Elapsed active time', elapsed), definition('Approx. time remaining', estimate));
    }

    function showProgress(state) {
      const { counts, current, index, remaining, settled, total, percent } = state;
      const meter = get('meter');
      if (meter.max !== (total || 1)) meter.max = total || 1;
      if (meter.value !== settled) meter.value = settled;
      const valueText = settled + ' of ' + total + ' settled';
      if (meter.getAttribute('aria-valuetext') !== valueText) meter.setAttribute('aria-valuetext', valueText);
      setText('percentage', percent + '%');
      const heading = state.mode === 'stalled' ? (state.terminal ? 'Simulation halted' : 'Simulation blocked')
        : state.mode === 'complete' ? 'Simulation complete'
        : state.mode === 'stopped' ? 'Simulation stopped'
        : state.mode === 'paused' ? 'Simulation paused' : 'Simulating';
      setText('progress', [heading, current && ('Item ' + (index + 1) + ' of ' + total + ' · ' + targetLabel(current)),
        current && phases[state.phase], state.reason, settled + ' of ' + total + ' settled', 'confirmed ' + counts.confirmed]
        .filter(Boolean).join(' · '));
      const summary = JSON.stringify(counts);
      if (metricText !== summary) {
        metricText = summary;
        get('counts').replaceChildren(...Object.entries(metrics).map(([key, label]) =>
          definition(label, key === 'remaining' ? remaining : counts[key])));
      }
      showTime(state);
      const entries = state.items.filter(item => item.outcome !== 'pending' || item.reason).map(item =>
        targetLabel(item.target) + ' · ' + (item.outcome === 'pending' ? 'Blocked' : metrics[item.outcome]) +
        (item.reason ? ' · ' + item.reason : ''));
      const text = JSON.stringify(entries);
      if (text !== outcomeText) {
        const container = get('outcomes');
        const previous = container.querySelector('details');
        const hadFocus = previous?.contains(document.activeElement);
        container.replaceChildren(...(entries.length
          ? [listing('Item outcomes (' + entries.length + ')', entries, state.terminal || previous?.open)] : []));
        if (hadFocus) (container.querySelector('summary') ?? get('run-heading')).focus();
        outcomeText = text;
      }
      get('pause').toggleAttribute('disabled', state.mode !== 'running');
      get('resume').toggleAttribute('disabled', !state.canResume);
      get('skip').toggleAttribute('disabled', !state.canSkip);
      for (const id of ['pause', 'resume', 'skip']) get(id).toggleAttribute('hidden', state.terminal);
      get('stop').toggleAttribute('hidden', state.mode === 'stopped' || state.mode === 'complete');
      get('restart').toggleAttribute('hidden', !state.terminal);
    }

    function render(clock) {
      if (!run || !panel.isConnected) return;
      const state = run.state;
      if (state.mode === 'review') return;
      const next = state.terminal ? 4 : 3;
      const heading = next !== stage || get('run-panel').hidden ? 'run-heading' : null;
      const previousFocus = document.activeElement;
      executing = !state.terminal;
      setText('run-heading', state.terminal ? 'Simulation outcome' : 'Simulation progress');
      if (state.terminal) {
        clearConfirmation();
        if (state.mode !== 'stalled') get('moderator').checked = false;
      }
      if (heading) setStep(next, heading);
      showProgress(state);
      if (!heading && previousFocus === get('pause') && state.mode === 'stalled') focus('resume');
      clearInterval(ticker);
      if (clock === window && state.mode === 'running') {
        ticker = setInterval(() => showTime(run.state), 1000);
      }
    }

    function leaveReview(message = '', heading = true) {
      const old = run;
      run = null;
      old?.stop(message || 'Review closed.');
      clearInterval(ticker);
      executing = false;
      clearConfirmation();
      showAuthors(null);
      for (const id of ['review-lists', 'review-notice', 'outcomes', 'progress', 'counts', 'timing', 'percentage']) {
        get(id).replaceChildren();
      }
      get('meter').value = 0;
      get('meter').max = 1;
      get('meter').removeAttribute('aria-valuetext');
      outcomeText = metricText = timingText = undefined;
      setStep(1, heading ? 'settings-heading' : null);
      refreshScope();
      settingsError(message || live.unavailable);
    }

    function review(options, clock = window, heading = true) {
      const selectedKind = get('conversation').value;
      const old = run;
      run = null;
      old?.stop('Review replaced');
      clearInterval(ticker);
      executing = false;
      get('outcomes').replaceChildren();
      outcomeText = metricText = timingText = undefined;
      clearConfirmation();
      get('name').value = options.displayName ?? '';
      get('moderator').checked = options.moderator ?? false;
      get('messages').checked = options.deleteMessages;
      get('reactions').checked = options.undoReactions;
      get('all').checked = options.rangeMode === 'everything';
      get('from').value = options.fromDate ?? '';
      get('to').value = options.toDate ?? '';
      get('dates').hidden = checked('all');
      let next;
      next = commands.open(options, () => {
        if (run === next) render(clock);
      }, clock, snapshot => isCurrent(snapshot, selectedKind));
      run = next;
      if (run) {
        showReview(run);
        setStep(2, heading ? 'review-heading' : null);
      } else {
        leaveReview(commands.inspect().unavailable || 'Conversation, authorization or filters could not be verified.', heading);
      }
      return next;
    }

    get('settings').onsubmit = event => {
      event.preventDefault();
      const selection = settings();
      const error = commands.filterError(selection);
      if (error) {
        settingsError(error.message, error.field);
        return;
      }
      review(selection);
    };
    get('conversation').onchange = () => commands.select(get('conversation').value);
    get('settings').oninput = event => {
      if (event.target.id === 'conversation') return;
      if (run && run.state.mode !== 'review') {
        if (!run.state.terminal) run.stop('Settings changed. Start a new review.');
        return;
      }
      if (run) {
        leaveReview('Settings changed. Review loaded targets again.');
        return;
      }
      get('dates').hidden = checked('all');
      if (stage === 1) {
        settingsError();
        refreshScope();
      }
    };
    get('authors').oninput = event => {
      if (stage !== 2 || run?.state.mode !== 'review') {
        run?.stop('Author selection changed. Start a new review.');
        return;
      }
      const author = event.target.value;
      review(settings(), window, false);
      get('authors').querySelector('input[value="' + CSS.escape(author) + '"]')?.focus();
    };
    get('edit').onclick = () => leaveReview();
    get('back').onclick = () => {
      clearConfirmation();
      setStep(2, 'review-heading');
    };
    get('continue').onclick = () => {
      if (run?.state.mode !== 'review') return;
      if (run.targets.length) setStep(3, 'confirm-heading');
      else run.finishEmpty();
    };
    get('confirmation').oninput = () => {
      const [irreversible, conversation, text, moderator, moderatorText] = acknowledge();
      const invalidText = Boolean(text && text !== 'DELETE');
      const invalidModeratorText = Boolean(moderatorText && moderatorText !== 'MODERATOR DELETE');
      get('typed').setAttribute('aria-invalid', String(invalidText));
      get('moderator-typed').setAttribute('aria-invalid', String(invalidModeratorText));
      setText('confirm-error', invalidText ? 'Enter DELETE exactly as shown.'
        : invalidModeratorText ? 'Enter MODERATOR DELETE exactly as shown.' : '');
      get('confirm').disabled = !(run?.state.mode === 'review' && irreversible && conversation && text === 'DELETE' &&
        (!run.moderator || (moderator && moderatorText === 'MODERATOR DELETE')));
    };
    get('confirmation').onsubmit = event => {
      event.preventDefault();
      if (stage === 3 && !executing) run?.confirm(...acknowledge());
    };
    for (const [id, next] of [['pause', 'resume'], ['resume', 'pause'], ['skip', 'pause'], ['stop', 'run-heading']]) {
      get(id).onclick = () => {
        run?.[id]();
        if (stage === 3) focus(next);
      };
    }
    get('restart').onclick = () => leaveReview();
    function close() {
      const old = run;
      run = null;
      old?.stop('Closed');
      clearInterval(ticker);
      clearConfirmation();
      panel.remove();
      const closed = document.getElementById('closed');
      closed.hidden = false;
      closed.querySelector('h1').focus();
    }
    get('close').onclick = close;

    return Object.freeze({
      close, reset(kind) {
        get('conversation').value = kind;
        get('moderator').checked = false;
        leaveReview('', false);
      },
      stop(reason) { run?.stop(reason); },
      refreshScope, review
    });
  }

  return Object.freeze({ mount });
})();
