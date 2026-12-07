(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (location.protocol !== 'chrome-extension:') return;
  let pending = false, report, inspecting = false;
  const recording = () => $('record-diagnostics').checked;
  function filter() {
    const everything = $('all').checked, fromDate = $('from').value, toDate = $('to').value;
    const {from,to} = ReviewFilters.dateBounds({rangeMode:'date', fromDate, toDate});
    return {recordDiagnostics:recording(), kind:$('kind').value, displayName:$('display-name').value, everything, fromDate, toDate, from:everything ? null : from, to:everything ? null : to,
      messages:$('messages').checked, reactions:$('reactions').checked, zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  }
  function refresh() {
    const f = filter();
    $('settings').disabled = inspecting || pending;
    $('record-diagnostics').disabled = pending || inspecting;
    $('recover-diagnostics').disabled = inspecting || pending;
    $('run-diagnostics').disabled = !recording() || inspecting || pending;
    $('export-diagnostics').disabled = !report || inspecting || pending;
    $('from').disabled = f.everything;
    $('to').disabled = f.everything;
    const valid = ['one-to-one','server-text'].includes(f.kind) && (!f.messages || f.displayName.trim()) && (f.everything || f.from <= f.to) && (f.messages || f.reactions);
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
        func:(settings,url) => globalThis.launchDiscordWiper(settings,url), args:[filter(),tab.url]});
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
  $('record-diagnostics').addEventListener('change', () => {
    $('diagnostics').hidden = !recording();
    report = null;
    refresh();
    if (recording()) inspect(false);
  });
  $('run-diagnostics').onclick = () => inspect(true);
  $('recover-diagnostics').onclick = () => inspect(false,true);
  async function inspect(collect,recover = false) {
    if ((!recording() && !recover) || inspecting || pending) return;
    inspecting = true;
    report = null;
    $('status').textContent = collect ? 'Inspecting the open Discord view…' : 'Checking for a recorded report…';
    refresh();
    try {
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
      if (!tab?.url || !/^https:\/\/discord\.com\/channels(?:[/?#]|$)/.test(tab.url)) {
        $('status').textContent = 'Open the extension from a Discord Web channels view.';
        return;
      }
      const [probe] = await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},
        func:() => !!globalThis.discordWiperDiagnostics});
      const target = {tabId:tab.id,documentIds:[probe.documentId]};
      if (!probe.result && collect) await chrome.scripting.executeScript({target,files:['live/dom.js','live/diagnostics.js']});
      const [{result}] = await chrome.scripting.executeScript({target, args:[collect], func:fresh => {
        if (globalThis.discordWiperActionInProgress?.()) return {status:'busy'};
        if (fresh) return discordWiperDiagnostics.snapshot();
        const report = globalThis.discordWiperDiagnostics?.latest();
        return report ? {status:'complete', report} : {status:'empty'};
      }});
      if (result?.status === 'busy') {
        $('status').textContent = 'Stop or finish the active Discord run before inspecting this tab.';
      } else if (result?.status === 'complete') {
        report = {...result.report, extensionVersion:chrome.runtime.getManifest().version};
        $('diagnostics').hidden = false;
        $('status').textContent = report.executionDiagnostics ? 'Recorded scan timeline available. Export the sanitized JSON report.' :
          'Passive snapshot only. Enable Record Diagnostics before opening review to capture a scan timeline.';
      } else if (result?.status === 'empty') {
        $('status').textContent = 'No recorded scan in this tab document. Enable Record Diagnostics before opening review.';
      } else {
        $('status').textContent = 'Reopen the extension from the active Discord Web channels view and try again.';
      }
    } catch {
      $('status').textContent = 'Diagnostics could not inspect this tab. Reopen the extension from Discord Web and try again.';
    } finally {
      inspecting = false;
      refresh();
    }
  }
  $('export-diagnostics').onclick = () => {
    if (!report || inspecting || pending) return;
    const file = new Blob([JSON.stringify(report,null,2) + '\n'], {type:'application/json'});
    const link = $('diagnostic-download');
    const url = URL.createObjectURL(file);
    link.href = url;
    link.click();
    link.removeAttribute('href');
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  refresh();
})();
