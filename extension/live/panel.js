(() => {
  'use strict';
  if (globalThis.launchDiscordWiper) return;
  let open = false;
  // Only the extension popup invokes this entry point, in the top frame's isolated world.
  globalThis.launchDiscordWiper = (settings, url) => {
    if (window !== window.top || document.hidden || location.origin !== 'https://discord.com' ||
        location.href !== url || !DiscordWiperDOM.activeRoute()) return 'changed';
    if (open) return 'existing';
    const host = document.createElement('div');
    const root = host.attachShadow({mode:'closed'});
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      :host { all: initial !important; position: fixed !important; inset: auto 10px 10px auto !important;
        width: min(350px, calc(100vw - 20px)) !important; z-index: 2147483647 !important; display: block !important; }
      * { box-sizing: border-box; }
      section { color-scheme: light dark; background: Canvas; color: CanvasText; border: 1px solid GrayText;
        border-radius: 8px; box-shadow: 0 3px 20px #0004; padding: 14px; overflow: auto;
        max-height: min(72vh, 640px); overflow-wrap: anywhere; font: 14px/1.4 system-ui, sans-serif; }
      h2, h3, p, label, progress { margin: 0 0 8px; }
      h2 { font-size: 19px; } h3 { font-size: 16px; }
      label, input[type=text], progress { display: block; } input[type=text], progress { width: 100%; }
      input, button { font: inherit; } button { padding: 5px 9px; margin: 2px; }
      button:enabled { cursor: pointer; } [hidden] { display: none !important; }
    `);
    root.adoptedStyleSheets = [sheet];
    function add(parent, tag, text = '') {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    }
    const panel = add(root,'section');
    panel.setAttribute('aria-label','Discord Message Wiper');
    for (const type of ['click','pointerdown','pointerup','mousedown','mouseup','keydown','keyup','keypress','input','change']) {
      root.addEventListener(type, e => e.stopPropagation());
    }
    let session;
    function button(parent, label, action) {
      const el = add(parent,'button',label);
      el.type = 'button';
      el.onclick = event => {
        if (!event.isTrusted || el.disabled || !host.isConnected || !document.hasFocus() || document.hidden) return;
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (document.elementFromPoint(x,y) === host && root.elementFromPoint(x,y) === el) action();
      };
      return el;
    }
    function checkbox(parent, text) {
      const label = add(parent,'label');
      const input = add(label,'input');
      input.type = 'checkbox';
      label.append(' ' + text);
      return input;
    }
    add(panel,'h2','Discord Message Wiper');
    add(panel,'p',(settings.messages ? 'Delete messages by “' + settings.displayName + '”' : '') +
      (settings.messages && settings.reactions ? ' · ' : '') + (settings.reactions ? 'Remove my reactions' : '') +
      ' · ' + (settings.everything ? 'Everything currently loaded' : settings.fromDate + ' through ' + settings.toDate + ' (' + settings.zone + ')'));
    const recording = add(panel,'p');
    const unknown = add(panel,'div');
    const review = add(panel,'div');
    const scope = add(review,'h3');
    const counts = add(review,'p');
    const warning = add(review,'p');
    add(review,'p','Deleted messages are permanently removed.');
    const ack = checkbox(review,'I understand these actions are irreversible.');
    const typed = add(add(review,'label','Type DELETE to confirm'),'input');
    typed.type = 'text';
    typed.autocomplete = 'off';
    typed.spellcheck = false;
    let keys = [], revision, blocked;
    const start = button(review,'Start', () => {
      const msg = {cmd:'start',keys,revision,ack:ack.checked,typed:typed.value};
      resetConsent();
      session.command(msg);
    });
    function refreshConsent() {
      start.disabled = blocked || !keys.length || !ack.checked || typed.value !== 'DELETE';
    }
    function resetConsent() {
      ack.checked = false;
      typed.value = '';
      refreshConsent();
    }
    review.addEventListener('input', refreshConsent);
    const progress = add(panel,'div');
    add(progress,'h3','Progress');
    const meter = add(progress,'progress');
    meter.setAttribute('aria-label','Settled targets');
    const done = add(progress,'p');
    const commands = {};
    for (const cmd of ['pause','resume','skip','stop']) {
      commands[cmd] = button(progress,cmd[0].toUpperCase() + cmd.slice(1), () => session.command({cmd}));
    }
    const outcomes = add(progress,'p');
    const status = add(panel,'p');
    status.setAttribute('role','status');
    const scan = button(panel,'Scan again', () => session.command({cmd:'scan',filter:settings}));
    button(panel,'Close review', () => session.close());

    function quantity(n,noun) {
      return n + ' ' + noun + (n === 1 ? '' : 's');
    }
    function render(msg) {
      const busy = ['scanning','paused','running'].includes(msg.state);
      recording.hidden = !msg.recording;
      recording.textContent = msg.recording && msg.state === 'ended' ? 'Scan diagnostics recorded for this tab.' : 'Recording scan diagnostics in this tab.';
      scan.disabled = busy;
      review.hidden = msg.state !== 'review';
      progress.hidden = !msg.total;
      unknown.replaceChildren();
      if (msg.unresolved.length) {
        add(unknown,'h3','Resolve unknown actions');
        add(unknown,'p','Check the exact target in Discord and dismiss any open menu or confirmation before recording its outcome.');
      }
      for (const action of msg.unresolved) {
        const check = checkbox(unknown,'I checked and resolved the outcome for ' + action.key + '.');
        const record = button(unknown,'Record manual reconciliation', () => {
          if (check.checked) session.command({cmd:'reconcile',rowId:action.rowId,attempt:action.attempt,checked:true});
        });
        check.disabled = busy;
        record.disabled = true;
        check.onchange = () => { record.disabled = !check.checked || busy; };
      }
      if (msg.state === 'review') {
        revision = msg.revision;
        scope.textContent = msg.kind + ' · ' + msg.title;
        const {messages,reactions,held,admittedReactions,hitTestable,excludedReactions,dynamic} = msg.counts;
        counts.textContent = 'Scan ' + msg.documentScan + ' · Review ' + revision + ' · ' +
          quantity(messages,'message') + ' · ' + quantity(reactions,'standalone reaction') + '. ' +
          quantity(msg.loaded,'loaded row') + ' inspected. ' + quantity(msg.excluded,'row') + ' lacked usable evidence.';
        for (const [reason,count] of Object.entries(msg.exclusions)) counts.textContent += ' ' + reason + ' (' + count + ').';
        if (msg.incompleteReactionRows) counts.textContent += ' Incomplete reaction evidence on ' + quantity(msg.incompleteReactionRows,'row') + '.';
        for (const [reason,count] of Object.entries(msg.reactionExclusions)) {
          counts.textContent += ' ' + reason + ' (' + count + (count === 1 ? ' row)' : ' rows)');
        }
        if (dynamic.initialRows || dynamic.visited) {
          const {initialRows,visited,rows,selectedNormal,selectedSuper} = dynamic;
          counts.textContent += ' Initially simplified: ' + quantity(initialRows,'row') +
            '. Checked in the message viewport: ' + visited + '. Fully verified during observation: ' +
            quantity(rows,'row') + ', ' + quantity(selectedNormal,'selected normal reaction') + ' and ' +
            quantity(selectedSuper,'selected Super Reaction') + '.';
        }
        if (excludedReactions) counts.textContent += ' Excluded from review: ' + quantity(excludedReactions,'previously recognized reaction') + '.';
        const admitted = msg.targets.filter(t => !t.held);
        if (reactions) counts.textContent += ' At last check, ' + quantity(hitTestable,'reaction control') + ' passed hit testing. ' +
          quantity(held,'reaction') + ' held for recognition only.' + (msg.suspended ? '' :
            ' Start includes ' + quantity(messages,'message') + ' and ' + quantity(admittedReactions,'reaction') + '.');
        keys = admitted.map(t => t.key);
        const needsTest = admitted.some(t => !msg.proven.includes(t.capability));
        ack.disabled = typed.disabled = msg.suspended;
        blocked = msg.suspended || (needsTest && keys.length !== 1);
        ack.nextSibling.textContent = needsTest ? ' I confirm this is a controlled test conversation and understand these actions are irreversible.' :
          ' I confirm this conversation and understand these actions are irreversible.';
        warning.textContent = msg.suspended ? '' : blocked ? 'Start requires exactly one eligible target for an experimental operation. Use a disposable conversation or a narrower date range.' :
          needsTest ? 'Experimental single-target test. Confirm only in a controlled conversation with a disposable target.' : '';
        if (keys.length) counts.textContent += ' Allow at least ' + keys.length +
          (keys.length === 1 ? ' second' : ' seconds') + ' for pacing, plus Discord response time.';
        resetConsent();
        status.textContent = msg.suspended ? 'Verifying reaction artwork. Start is unavailable. Confirm again after verification.' :
          keys.length ? '' : held ? 'Reviewed reactions are held from execution.' :
          'No matching targets with sufficient evidence.';
      } else {
        meter.max = msg.total || 1;
        meter.value = msg.results.length;
        done.textContent = msg.results.length + ' of ' + msg.total + ' settled · ' + (msg.total - msg.results.length) +
          (msg.state === 'ended' ? ' unattempted' : ' remaining');
        const totals = msg.outcomes;
        outcomes.textContent = 'Confirmed deletions: ' + totals.messages + ' · Confirmed reaction removals: ' + totals.reactions +
          ' · Skipped: ' + totals.Skipped + ' · Failed: ' + totals.Failed + ' · Unknown: ' + totals.Unknown;
        commands.pause.disabled = msg.state !== 'running';
        commands.resume.disabled = msg.state !== 'paused';
        commands.skip.disabled = !msg.canSkip;
        commands.stop.disabled = !busy;
        status.textContent = msg.note;
      }
    }
    // Returning from another window or the toolbar always requires fresh consent.
    window.addEventListener('blur', resetConsent);
    const guard = new MutationObserver(() => session.close());
    const removal = new MutationObserver(records => {
      if (records.some(r => [...r.removedNodes].some(n => n === host || n.contains(host)))) session.close();
    });
    // Reposition only our panel. The executor rechecks the requested point before clicking.
    function uncover(x,y) {
      const {width,height} = host.getBoundingClientRect();
      for (const right of [false,true]) {
        for (const bottom of [false,true]) {
          const left = right ? innerWidth-width-10 : 10;
          const top = bottom ? innerHeight-height-10 : 10;
          if (x >= left && x <= left+width && y >= top && y <= top+height) continue;
          const inset = [bottom ? 'auto' : '10px', right ? '10px' : 'auto',
            bottom ? '10px' : 'auto', right ? 'auto' : '10px'].join(' ');
          sheet.cssRules[0].style.setProperty('inset',inset,'important');
          return;
        }
      }
    }
    session = globalThis.createDiscordWiperSession(render, () => {
      window.removeEventListener('blur', resetConsent);
      guard.disconnect();
      removal.disconnect();
      host.remove();
      open = false;
    }, host, uncover);
    if (!session) return 'existing';
    open = true;
    document.documentElement.append(host);
    guard.observe(host,{attributes:true, childList:true});
    removal.observe(document,{childList:true});
    removal.observe(document.documentElement,{childList:true});
    session.command({cmd:'scan',filter:settings});
    return 'opened';
  };
})();
