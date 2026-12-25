(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (location.protocol !== 'chrome-extension:') return;
  let pending = false, inspecting = false;
  const recording = () => $('debug-mode').checked && $('record-diagnostics').checked;
  const DEBUG_KEY = 'discordWiperDebugMode';
  const KINDS = [
    ['one-to-one', 'Direct Messages'],
    ['group-dm', 'Group Direct Messages'],
    ['server-text', 'Server Text Channels'],
    ['server-announcement', 'Announcement Channels'],
    ['public-thread', 'Public Threads'],
    ['private-thread', 'Private Threads'],
    ['forum-post', 'Forum Posts'],
    ['voice-chat', 'Voice Channel Text Chat'],
  ];
  function debugEnabled() {
    try { return localStorage.getItem(DEBUG_KEY) === '1'; } catch { return false; }
  }
  function persistDebug(on) {
    try {
      if (on) localStorage.setItem(DEBUG_KEY, '1');
      else localStorage.removeItem(DEBUG_KEY);
    } catch {}
  }
  function applyKinds() {
    const select = $('kind');
    const previous = select.value;
    const kinds = $('debug-mode').checked ? KINDS : KINDS.slice(0, 1);
    select.replaceChildren(...kinds.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    select.value = kinds.some(([value]) => value === previous) ? previous : 'one-to-one';
  }
  function applyDiagnosticControls() {
    const on = $('debug-mode').checked;
    $('record-diagnostics-control').hidden = !on;
    $('diagnostics').hidden = !on;
    if (!on) {
      $('record-diagnostics').checked = false;
      $('diagnostic-status').hidden = true;
      $('diagnostic-status').textContent = '';
    }
  }
  function applyDebugMode() {
    applyKinds();
    applyDiagnosticControls();
  }
  // Chromium also returns an empty value for incomplete native segments.
  // Recheck on blur even when the edit produced no input event.
  for (const field of [$('from'),$('to')]) {
    function showEmptyState() {
      field.classList.toggle('empty', !field.value && field.validity.valid && !field.validity.badInput);
    }
    // Native date fields can have keyboard focus on a segment even with
    // the calendar open. Reveal segments for keyboard editing only. Some
    // partial edits fire no input event, so let native validity win too.
    field.addEventListener('pointerdown', () => field.classList.remove('editing'));
    field.addEventListener('keydown', event => {
      if (event.key === 'Escape' || event.key === 'F4' || (event.altKey && event.key === 'ArrowDown')) {
        field.classList.remove('editing');
      } else if (/^(?:[0-9]|Arrow.*|Home|End|PageUp|PageDown|Tab)$/.test(event.key)) {
        field.classList.add('editing');
      }
    });
    field.addEventListener('keyup', event => {
      if (event.key === 'Tab') field.classList.add('editing');
      if (event.key === 'Backspace' || event.key === 'Delete') {
        field.classList.remove('editing');
        showEmptyState();
      }
    });
    field.addEventListener('input', () => {
      field.classList.remove('editing');
      showEmptyState();
    });
    field.addEventListener('change', showEmptyState);
    field.addEventListener('blur', () => {
      field.classList.remove('editing');
      showEmptyState();
    });
    showEmptyState();
  }
  function filter() {
    const everything = $('all').checked, fromDate = $('from').value, toDate = $('to').value;
    const {from,to} = ReviewFilters.dateBounds({rangeMode:'date', fromDate, toDate});
    return {recordDiagnostics:recording(), debugMode:$('debug-mode').checked, kind:$('kind').value, displayName:$('display-name').value, everything, fromDate, toDate, from:everything ? null : from, to:everything ? null : to,
      messages:$('messages').checked, reactions:$('reactions').checked, zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  }
  function refresh() {
    const f = filter();
    $('settings').disabled = inspecting || pending;
    $('record-diagnostics').disabled = pending || inspecting;
    $('run-diagnostics').disabled = inspecting || pending;
    $('export-diagnostics').disabled = inspecting || pending;
    $('from').disabled = f.everything;
    $('to').disabled = f.everything;
    const allowed = $('debug-mode').checked ? ['one-to-one','server-text'] : ['one-to-one'];
    const valid = allowed.includes(f.kind) && (!f.messages || f.displayName.trim()) && (f.everything || f.from <= f.to) && (f.messages || f.reactions);
    $('scan').disabled = inspecting || pending || !valid;
  }
  $('settings').addEventListener('input', () => {
    const f = filter();
    $('status').textContent = !f.messages && !f.reactions ? 'Select at least one action.' :
      f.messages && !f.displayName.trim() ? 'Enter the exact Display Name shown on your messages.' :
      !f.everything && !(f.from <= f.to) ? 'Enter valid From and To dates in order, or select everything currently loaded.' : 'Ready to open review.';
    refresh();
  });
  $('scan').onclick = async () => {
    refresh();
    if ($('scan').disabled) return;
    const settings = filter();
    pending = true;
    refresh();
    try {
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
      if (!tab?.url || !/^https:\/\/discord\.com\/channels\/(?:@me|\d{15,22})\/\d{15,22}(?:[/?#]|$)/.test(tab.url)) {
        throw new Error('Open the extension from a Discord Web conversation.');
      }
      const [probe] = await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},
        func:() => !!globalThis.launchDiscordWiper});
      const target = {tabId:tab.id,documentIds:[probe.documentId]};
      if (!probe.result) await chrome.scripting.executeScript({target,
        files:['live/filters.js','live/dom.js','live/diagnostics.js','live/trace.js','live/session.js','live/panel.js']});
      const [{result}] = await chrome.scripting.executeScript({target,
        func:(settings,url) => globalThis.launchDiscordWiper(settings,url), args:[settings,tab.url]});
      if (result === 'opened') return window.close();
      $('status').textContent = result === 'existing' ? 'A review is already open in this tab. Close it before changing settings.' :
        'The conversation changed. Reopen the extension from the intended tab.';
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      pending = false;
      refresh();
    }
  };
  function diagnosticStatus(message) {
    const status = $('diagnostic-status');
    status.hidden = false;
    status.textContent = message;
  }
  function download(report) {
    const file = new Blob([JSON.stringify(report,null,2) + '\n'],
      {type:'application/json'});
    const link = $('diagnostic-download');
    const url = URL.createObjectURL(file);
    try {
      link.href = url;
      link.click();
    } finally {
      link.removeAttribute('href');
      setTimeout(() => URL.revokeObjectURL(url),1000);
    }
  }
  async function inspect(collect) {
    if (!$('debug-mode').checked || inspecting || pending) return;
    inspecting = true;
    diagnosticStatus(collect ? 'Inspecting the open Discord view…' : 'Retrieving the latest diagnostic report…');
    refresh();
    try {
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
      if (!tab?.url || !/^https:\/\/discord\.com\/channels(?:[/?#]|$)/.test(tab.url)) {
        diagnosticStatus('Open the extension from a Discord Web channels view.');
        return;
      }
      const [probe] = await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},
        func:() => !!globalThis.discordWiperDiagnostics});
      if (!probe?.documentId) throw new Error();
      const target = {tabId:tab.id,documentIds:[probe.documentId]};
      if (!probe.result && collect) await chrome.scripting.executeScript({target,files:['live/dom.js','live/diagnostics.js']});
      const [{result}] = await chrome.scripting.executeScript({target, args:[collect,tab.url], func:(fresh,url) => {
        if (location.href !== url || document.hidden) return {status:'changed'};
        if (globalThis.discordWiperActionInProgress?.()) return {status:'busy'};
        if (fresh) return discordWiperDiagnostics.snapshot();
        const report = globalThis.discordWiperDiagnostics?.latest();
        return report ? {status:'complete', report} : {status:'empty'};
      }});
      if (result?.status === 'busy') {
        diagnosticStatus('A scan or execution is active or paused. Finish or close it before inspecting or exporting.');
      } else if (result?.status === 'complete' && result.report) {
        const type = result.report.executionDiagnostics ? 'Recorded scan timeline' : 'Passive snapshot only (no scan timeline)';
        if (collect) {
          diagnosticStatus(type + ' available to export.');
        } else {
          try {
            download({...result.report,extensionVersion:chrome.runtime.getManifest().version});
            diagnosticStatus(type + ' — JSON download requested.');
          } catch {
            diagnosticStatus(type + ' retrieved. Could not start the JSON download.');
          }
        }
      } else if (result?.status === 'empty') {
        diagnosticStatus('No diagnostic report is available in this tab document.');
      } else {
        diagnosticStatus('Could not retrieve diagnostics from this view. Reopen the toolbar in the intended tab.');
      }
    } catch {
      diagnosticStatus('Diagnostic retrieval failed. Reopen the toolbar in the intended Discord tab and try again.');
    } finally {
      inspecting = false;
      refresh();
    }
  }
  $('run-diagnostics').onclick = () => inspect(true);
  $('export-diagnostics').onclick = () => inspect(false);
  $('debug-mode').checked = debugEnabled();
  applyDebugMode();
  $('debug-mode').addEventListener('change', () => {
    persistDebug($('debug-mode').checked);
    applyDebugMode();
    refresh();
  });
  refresh();
})();
