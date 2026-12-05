(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (location.protocol !== 'chrome-extension:') return;
  let port, revision, targets = [], proven = [], state = 'settings', pending = false;
  const selected = () => Array.from($('targets').querySelectorAll('input:checked'), el => targets[Number(el.value)]);
  function filter() {
    const everything = $('all').checked, fromDate = $('from').value, toDate = $('to').value;
    const {from,to} = ReviewFilters.dateBounds({rangeMode:'date', fromDate, toDate});
    return {kind:$('kind').value, displayName:$('display-name').value, everything, fromDate, toDate, from, to,
      messages:$('messages').checked, reactions:$('reactions').checked, zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  }
  function refresh() {
    const f = filter();
    $('from').disabled = f.everything;
    $('to').disabled = f.everything;
    const valid = ['one-to-one','server-text'].includes(f.kind) && (!f.messages || f.displayName.trim()) && (f.everything || f.from <= f.to) && (f.messages || f.reactions);
    $('scan').disabled = pending || !valid;
    const choice = selected();
    const needsTrial = choice.some(t => !proven.includes(t.capability));
    $('trial-label').hidden = !needsTrial;
    $('start').disabled = state !== 'review' || !choice.length || !$('ack').checked || $('typed').value !== 'DELETE' ||
      (needsTrial && (choice.length !== 1 || !$('trial').checked));
  }
  function clearConsent() {
    $('typed').value = '';
    $('ack').checked = false;
    $('trial').checked = false;
  }
  function settingsChanged() {
    clearConsent();
    revision = null;
    $('plan').hidden = true;
    $('progress').hidden = true;
    const f = filter();
    $('status').textContent = !f.messages && !f.reactions ? 'Select at least one action.' :
      f.messages && !f.displayName.trim() ? 'Enter the exact Display Name shown on your messages.' :
      !f.everything && !(f.from <= f.to) ? 'Enter valid From and To dates in order, or select everything currently loaded.' : 'Ready to scan.';
    refresh();
  }
  $('settings').addEventListener('input',settingsChanged);
  $('plan').addEventListener('input',e => {
    if ($('targets').contains(e.target)) clearConsent();
    refresh();
  });
  function showReconciliation(actions) {
    const busy = ['running','paused'].includes(state);
    $('reconciliation').hidden = !actions.length;
    $('unknown-actions').replaceChildren(...actions.map(action => {
      const item = document.createElement('div');
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.disabled = busy;
      label.append(check, ' I checked and resolved the outcome for ' + action.key + '.');
      const button = document.createElement('button');
      button.textContent = 'Record manual reconciliation';
      button.disabled = true;
      check.onchange = () => { button.disabled = !check.checked; };
      button.onclick = () => {
        if (!check.checked || button.disabled) return;
        button.disabled = true;
        port?.postMessage({cmd:'reconcile',rowId:action.rowId,attempt:action.attempt,checked:true});
      };
      item.append(label,button);
      return item;
    }));
  }
  function receive(msg) {
    pending = false;
    state = msg.state;
    $('settings').disabled = ['running','paused'].includes(state);
    $('plan').hidden = state !== 'review';
    showReconciliation(msg.unresolved);
    if (state === 'review') {
      clearConsent();
      ({revision,targets,proven} = msg);
      $('progress').hidden = true;
      $('scope').textContent = msg.kind + ' · ' + msg.title + ' · ' + msg.channel;
      const messages = targets.filter(t => t.kind === 'message').length;
      const reactions = targets.length - messages;
      $('counts').textContent = messages + (messages === 1 ? ' message · ' : ' messages · ') +
        reactions + (reactions === 1 ? ' standalone reaction. ' : ' standalone reactions. ') +
        msg.loaded + ' loaded rows inspected. ' + msg.excluded + ' rows lacked usable evidence.';
      const reasons = Object.entries(msg.exclusions).map(([reason,count]) => reason + ' (' + count + ')');
      if (reasons.length) $('counts').textContent += ' Missing or unsupported evidence included ' + reasons.join(', ') + '.';
      if (msg.incompleteReactionRows) $('counts').textContent += ' Some reaction controls had no verifiable selection on ' +
        msg.incompleteReactionRows + ' row(s).';
      if (!msg.loaded) $('counts').textContent += ' No recognizable message rows are loaded. Scroll the conversation and scan again.';
      const choices = targets.map((t,i) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = String(i);
        input.checked = targets.length === 1 || proven.includes(t.capability);
        const emoji = t.emoji?.startsWith('custom/') ? t.emojiName + ' (' + t.emoji + ')' : t.emojiName;
        label.append(input, ' ' + (t.kind === 'message' ? 'Delete message' : 'Remove ' + t.variant + ' reaction ' + emoji) + ' · ' +
          t.name + ' (' + t.author + ') · ' + new Date(t.time).toLocaleString() + ' · message ' + t.id);
        return label;
      });
      $('targets').replaceChildren(...choices);
      $('status').textContent = targets.length ? 'Inspect the targets. Each unverified action requires a single-target controlled test.' : 'No matching targets with sufficient evidence.';
      if (msg.unresolved.length) $('status').textContent += ' Messages with unknown actions are excluded until reconciled.';
    } else {
      $('progress').hidden = !msg.total;
      $('meter').max = msg.total || 1;
      $('meter').value = msg.results.length;
      $('done').textContent = msg.results.length + ' of ' + msg.total + ' settled · ' +
        (msg.total - msg.results.length) + (state === 'ended' ? ' unattempted' : ' remaining');
      $('outcomes').replaceChildren(...msg.results.map(r => {
        const li = document.createElement('li');
        li.textContent = r.outcome + ' · ' + r.key;
        return li;
      }));
      $('pause').disabled = state !== 'running';
      $('resume').disabled = state !== 'paused';
      $('skip').disabled = !msg.canSkip;
      $('stop').disabled = !['running','paused'].includes(state);
      $('status').textContent = msg.note;
    }
    refresh();
  }
  async function connect() {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab?.url || !/^https:\/\/discord\.com\/channels\/(?:@me|\d{15,22})\/\d{15,22}(?:[/?#]|$)/.test(tab.url)) throw new Error('Open the extension from a Discord Web conversation.');
    const target = {tabId:tab.id,frameIds:[0]};
    const [probe] = await chrome.scripting.executeScript({target,func:() => globalThis.discordWiperListening === true});
    if (!probe.result) await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[probe.documentId]},
      files:['live/filters.js','live/dom.js','live/session.js']});
    port = chrome.tabs.connect(tab.id,{documentId:probe.documentId,name:'discord-wiper'});
    port.onMessage.addListener(receive);
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      port = null;
      pending = false;
      state = 'settings';
      $('settings').disabled = false;
      $('plan').hidden = true;
      showReconciliation([]);
      for (const id of ['pause','resume','skip','stop']) $(id).disabled = true;
      $('status').textContent = 'Disconnected. Check Discord for any pending action before scanning again.';
      refresh();
    });
  }
  $('scan').onclick = async () => {
    pending = true;
    $('settings').disabled = true;
    $('plan').hidden = true;
    $('status').textContent = 'Inspecting loaded messages…';
    refresh();
    try {
      if (!port) await connect();
      port.postMessage({cmd:'scan',filter:filter()});
    } catch (error) {
      pending = false;
      $('settings').disabled = false;
      $('status').textContent = error.message;
      refresh();
    }
  };
  $('start').onclick = () => {
    refresh();
    if ($('start').disabled) return;
    $('start').disabled = true;
    port.postMessage({cmd:'start',revision,typed:$('typed').value,ack:$('ack').checked,
      trial:$('trial').checked,keys:selected().map(t => t.key)});
    clearConsent();
  };
  for (const cmd of ['pause','resume','skip','stop']) $(cmd).onclick = () => port?.postMessage({cmd});
  window.addEventListener('pagehide',() => port?.disconnect(),{once:true});
  refresh();
})();
