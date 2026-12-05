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
      h2, h3, p, details, label, progress { margin: 0 0 8px; }
      h2 { font-size: 19px; } h3 { font-size: 16px; }
      label, input[type=text], progress { display: block; } input[type=text], progress { width: 100%; }
      input, button { font: inherit; } button { padding: 5px 9px; margin: 2px; }
      #targets, ul { overflow: auto; max-height: 9em; } ul { padding-left: 1.5em; }
      summary, button:enabled { cursor: pointer; } [hidden] { display: none !important; }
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
    const unknown = add(panel,'div');
    const review = add(panel,'div');
    const scope = add(review,'h3');
    const counts = add(review,'p');
    const details = add(review,'details');
    const summary = add(details,'summary');
    const list = add(details,'div');
    list.id = 'targets';
    const selectionCount = add(review,'p');
    const trial = checkbox(review,'This is a controlled test conversation. Test one selected target.');
    const ack = checkbox(review,'I confirm this conversation and understand the selected actions cannot be undone by the extension.');
    const typed = add(add(review,'label','Type DELETE to confirm'),'input');
    typed.type = 'text';
    typed.autocomplete = 'off';
    typed.spellcheck = false;
    let choices = [], revision;
    function selected() { return choices.filter(c => !c.input || c.input.checked); }
    const start = button(review,'Act on reviewed targets', () => {
      const keys = selected().map(c => c.target.key);
      const msg = {cmd:'start',keys,revision,ack:ack.checked,trial:trial.checked,typed:typed.value};
      resetConsent();
      session.command(msg);
    });
    function refreshConsent() {
      const chosen = selected();
      selectionCount.textContent = chosen.length + ' of ' + choices.length + ' reviewed targets included.';
      const needsTrial = chosen.some(c => !c.proven);
      trial.parentElement.hidden = !needsTrial;
      start.disabled = !chosen.length || !ack.checked || typed.value !== 'DELETE' ||
        (needsTrial && (chosen.length !== 1 || !trial.checked));
    }
    function resetConsent() {
      trial.checked = ack.checked = false;
      typed.value = '';
      refreshConsent();
    }
    review.addEventListener('input', e => {
      if (list.contains(e.target)) resetConsent();
      else refreshConsent();
    });
    const progress = add(panel,'div');
    add(progress,'h3','Progress');
    const meter = add(progress,'progress');
    meter.setAttribute('aria-label','Settled targets');
    const done = add(progress,'p');
    const commands = {};
    for (const cmd of ['pause','resume','skip','stop']) {
      commands[cmd] = button(progress,cmd[0].toUpperCase() + cmd.slice(1), () => session.command({cmd}));
    }
    const outcomes = add(progress,'ul');
    const status = add(panel,'p');
    status.setAttribute('role','status');
    const scan = button(panel,'Scan again', () => session.command({cmd:'scan',filter:settings}));
    const exportTrace = button(panel,'Export Execution Diagnostics', () => {
      const report = session.report();
      if (!report) return;
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)], {type:'application/json'}));
      link.href = url;
      link.download = 'discord-wiper-execution.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),1000);
    });
    button(panel,'Close review', () => session.close());

    function render(msg) {
      const busy = ['paused','running'].includes(msg.state);
      scan.disabled = busy;
      exportTrace.hidden = msg.state !== 'ended' || !session.report();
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
        scope.textContent = msg.kind + ' · ' + msg.title + ' · ' + msg.channel;
        const messages = msg.targets.filter(t => t.kind === 'message').length;
        const reactions = msg.targets.length - messages;
        counts.textContent = messages + (messages === 1 ? ' message · ' : ' messages · ') +
          reactions + (reactions === 1 ? ' standalone reaction. ' : ' standalone reactions. ') +
          msg.loaded + ' loaded rows inspected. ' + msg.excluded + ' rows lacked usable evidence.';
        for (const [reason,count] of Object.entries(msg.exclusions)) counts.textContent += ' ' + reason + ' (' + count + ').';
        if (msg.incompleteReactionRows) counts.textContent += ' Unverified reaction controls on ' + msg.incompleteReactionRows + ' row(s).';
        list.replaceChildren();
        const trialNeeded = msg.targets.some(t => !msg.proven.includes(t.capability));
        summary.textContent = trialNeeded ? 'Inspect targets and choose one for a controlled test' : 'Inspect included targets';
        choices = msg.targets.map(target => {
          const proven = msg.proven.includes(target.capability);
          const action = target.kind === 'message' ? 'Delete message' : 'Remove ' + target.variant + ' reaction ' + target.emojiName + ' (' + target.emoji + ')';
          const description = action + ' · ' + target.name + ' (' + target.author + ') · ' +
            new Date(target.time).toLocaleString() + ' · message ' + target.id;
          let input;
          if (trialNeeded) {
            input = checkbox(list,description);
            input.checked = msg.targets.length === 1 || proven;
          } else {
            add(list,'p',description);
          }
          return {input, target, proven};
        });
        details.open = choices.length > 1 && choices.some(c => !c.proven);
        resetConsent();
        status.textContent = choices.length ? 'Review the matches. Each unverified operation requires a single-target test.' :
          'No matching targets with sufficient evidence.';
      } else {
        meter.max = msg.total || 1;
        meter.value = msg.results.length;
        done.textContent = msg.results.length + ' of ' + msg.total + ' settled · ' + (msg.total - msg.results.length) +
          (msg.state === 'ended' ? ' unattempted' : ' remaining');
        outcomes.replaceChildren();
        for (const r of msg.results) add(outcomes,'li',r.outcome + ' · ' + r.key);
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
