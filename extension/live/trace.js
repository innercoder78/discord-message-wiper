// Values supplied by the executor are fixed labels, counts and decisions.
// Page elements enter the report only through the structural allowlists below.
(() => {
  'use strict';
  if (globalThis.createDiscordWiperTrace) return;
  const tags = new Set('html body main ol ul li div span button a img svg path section input aside h1 h2 h3 h4 time dialog header footer p form'.split(' '));
  const roles = new Set('button menu menuitem menuitemcheckbox menuitemradio dialog alertdialog alert status log region toolbar group link textbox heading list listbox option tooltip presentation none'.split(' '));
  const stems = ['buttonContainer','buttons','wrapper','message','messageListItem','contents','button',
    'menu','item','submenu','separator','label','layer','layerContainer','overlay','modal','dialog','backdrop',
    'popout','popover','toast','notice','notification','status','alert','heading','header','footer','content','container'];
  const surfacePhase = {controls:'menu', menu:'confirmation', dialog:'feedback'};
  const surfaceHints = '[role~="menu"],[role~="dialog"],[role~="alertdialog"],[role~="alert"],[role~="status"],' +
    '[role~="log"],[aria-modal],[aria-live],dialog,[popover],' +
    ['menu','submenu','modal','dialog','popout','popover','toast','notice','notification','status','alert'].map(stem =>
      '[class^="' + stem + '_"],[class*=" ' + stem + '_"]').join(',');
  const controls = 'button,a,[role],[tabindex],[aria-label],[aria-labelledby],[aria-describedby],[aria-details],' +
    '[aria-controls],[aria-live],input,summary,h1,h2,h3,h4';
  const fields = ['role','aria-label','aria-roledescription','aria-description','aria-hidden','aria-expanded','aria-haspopup',
    'aria-modal','aria-disabled','aria-live','aria-atomic','aria-relevant','aria-busy','disabled','hidden','inert',
    'title','id','href','src','open','popover','data-state','data-popover','data-menu','data-message-id','data-list-item-id','data-testid'];
  const idPatterns = /^(?:message-(?:delete|edit|actions)|message|message-actions)$/;
  const generatedIds = /^(chat-messages|message-username|message-timestamp|message-content|message-accessories|message-reactions|actions|popout|uid)(?=-)/;
  const idShape = value => idPatterns.test(value) ? value : generatedIds.exec(value)?.[1] || 'redacted';
  const idrefs = ['aria-labelledby','aria-describedby','aria-details','aria-controls','aria-owns','aria-activedescendant','aria-errormessage','popovertarget','commandfor'];
  const states = new Set('true false menu dialog listbox tree grid polite assertive off 0 -1'.split(' '));
  const uiLabels = new Map(['More','More Options','More Message Actions','Message Actions','Edit Message','Delete Message',
    'Confirm Delete','Delete','Cancel','Close','Message Deleted','Message Deleted.','Message Deleted!','Message was deleted',
    'Message was deleted.','Dismiss','Copy Message Link','Reply','Forward','Add Reaction','Pin Message','Mark Unread']
    .map(label => [label.toLowerCase(),label]));
  const uiLabel = value => value.length <= 48 && uiLabels.get(value.trim().toLowerCase()) || 'redacted';
  const nodeLimit = 5;
  const mutationLimit = 32;
  const sampleLimit = 16;
  // This projection reads only sanitized attempt data. No production decision
  // consults it. Derive retry differences at export, outside verification timers.
  function coverage(attempt) {
    const m = attempt.completeness;
    return attempt.lifecycle.scan === 'complete' && !m.interrupted && !m.rowsOmitted &&
      !m.controlsOmitted && !m.referenceExhausted && !m.correlationExhausted &&
      !m.collectionFailures && !m.serializationFailures;
  }
  const live = c => c.present && c.connected && !c.recycled;
  const verified = c => live(c) && c.bound && c.last.verified && !!c.identity;
  function controlMonitoring(attempt,c) {
    if (!attempt.review || !c || !c.documentControl) return null;
    if (!live(c) || c.bound === false) return false;
    return c.monitored && !verified(c) ? null : c.monitored;
  }
  function activityOf(current,row,next,historical,complete,monitored) {
    if (next?.animationObserved) return 'control';
    if ((next || historical)?.ambiguousAnimation) return 'ambiguous';
    if (!next || !complete) return 'unknown';
    if (!row?.animationObserved) return monitored ? 'none observed' : 'unknown';
    const sibling = current.inventory.some(c => c.row === row.row && c !== next &&
      c.identity !== next.identity && c.animationObserved);
    return sibling ? 'sibling observed' : 'ambiguous';
  }
  const unique = items => items.length === 1 ? items[0] : null;
  function reactionsByIdentity(inventory) {
    const result = new Map();
    for (const c of inventory) {
      // Unidentified observations never collapse into one reaction.
      const key = c.identity || c;
      if (!result.has(key)) result.set(key,[]);
      result.get(key).push(c);
    }
    return result;
  }
  function changed(before,after) {
    return before == null || after == null ? null : before !== after;
  }
  function anyChange(changes,key,complete) {
    if (changes.some(c => c[key])) return true;
    return complete && changes.every(c => c[key] === false) ? false : null;
  }

  function retryComparison(current, previous) {
    if (!previous || current.correlation !== 'adjacent' ||
        current.documentScan !== previous.documentScan + 1) return {continuity:'unknown',complete:false};
    const delta = {};
    for (const key of ['loaded','recognized','reactions','held','admittedReactions']) {
      delta[key] = current.review && previous.review ? current.review[key]-previous.review[key] : null;
    }
    const rows = new Map(current.rows.filter(r => r.documentRow).map(r => [r.documentRow,r]));
    const chips = reactionsByIdentity(current.inventory);
    const complete = coverage(current) && coverage(previous);
    const changes = [];
    for (const history of reactionsByIdentity(previous.inventory).values()) {
      const prior = history.filter(verified);
      const old = prior.length ? unique(prior) : unique(history.filter(live)) || unique(history);
      const identity = history[0].identity;
      const rowId = history[0].documentRow;
      const before = rowId ? previous.rows.find(r => r.documentRow === rowId) : null;
      const row = rows.get(rowId);
      const candidates = (chips.get(identity) || []).filter(c => rowId && c.documentRow === rowId);
      const matches = candidates.filter(verified);
      const exact = unique(matches);
      const original = old?.documentControl && rowId ? current.inventory.filter(c =>
        c.documentRow === rowId && c.documentControl === old.documentControl) : [];
      const same = unique(original.filter(live));
      const recycled = !!(identity && same?.identity && same.identity !== identity);
      const available = candidates.filter(live);
      const ambiguous = matches.length > 1 || prior.length > 1 || (!exact && available.length > 1);
      const next = ambiguous ? null : exact || (!recycled && same) || unique(available);
      const historyOnly = !next && !ambiguous ? unique(candidates) : null;
      const missing = complete && rowId && !ambiguous && !next;
      const absence = missing && row?.last && !row.last.reasons.length && !row.last.simplified;
      const presence = ambiguous ? 'ambiguous' : exact ? 'verified identity' :
        next ? (same === next ? 'same control only' : 'historical identity only') : recycled ? 'identity changed' :
        !missing ? 'unknown' : historyOnly ? 'lost binding' :
        row?.last?.reasons.length ? 'row unreadable' : absence ? 'not rediscovered' :
        row?.skipped || (current.loadedComplete && !row ? 'outside loaded scope' : 'unknown');
      const bindingChanged = exact && !ambiguous && old?.documentControl && exact.documentControl ?
        old.documentControl !== exact.documentControl || old.documentStrip !== exact.documentStrip : null;
      const verifiedNow = next && (!next.last.verified || next.identity) ? !!verified(next) : null;
      const stripExclusion = row?.stripExclusion ?? null;
      const excluded = next ? (next.admitted ? null : next.excluded ?? null) :
        missing && !recycled ? historyOnly?.removedReason ?? null : null;
      const monitoredBefore = controlMonitoring(previous,old);
      const lost = stripExclusion || absence || presence === 'outside loaded scope' ||
        (missing && historyOnly && !live(historyOnly));
      const monitoredNow = next ? controlMonitoring(current,next) : lost ? false : null;
      const rowBefore = before?.rowMonitored ?? null, rowNow = row?.rowMonitored ?? null;
      const stripBefore = previous.review ? before?.monitored ?? null : null;
      const stripNow = current.review ? row?.monitored ?? null : null;
      const groupEvidence = next || historyOnly;
      const activity = activityOf(current,row,next,historyOnly,complete,monitoredNow);
      const wasMonitored = history.some(c => c.wasMonitored);
      changes.push({previous:old?.control ?? null,current:next?.control ?? null,presence,
        previousControls:history.length,currentCandidates:matches.length,identityChanged:recycled,
        verifiedBefore:old ? !!verified(old) : null,previouslyVerified:history.some(c => c.everVerified),verifiedNow,
        detached:original.length ? original.every(c => !c.connected) : null,bindingChanged,
        reviewedBefore:old?.reviewed ?? null,reviewedNow:next?.reviewed ?? null,
        admittedNow:next?.admitted ?? null,heldNow:next?.held ?? null,disposition:next?.disposition ?? historyOnly?.disposition ?? null,
        excluded,stripExclusion,rowExclusion:row?.exclusion ?? null,
        rowIncomplete:row?.last ? !!row.last.reasons.length : null,
        siblingExclusion:row && next ? current.inventory.some(c => c.row === row.row && c.present && c !== next && !!c.excluded) : null,
        previousExclusion:old?.excluded || before?.stripExclusion || null,
        monitoredBefore,wasMonitored,monitoredNow,
        monitoringChanged:monitoredBefore === null && wasMonitored && monitoredNow === false ?
          true : changed(monitoredBefore,monitoredNow),
        rowBefore,rowNow,rowMonitoringChanged:changed(rowBefore,rowNow),
        stripBefore,stripNow,stripMonitoringChanged:changed(stripBefore,stripNow),
        effectAtRetry:next?.original ? next.initialEffect ?? null : null,rowEffectAtRetry:row?.initial?.effect ?? null,
        animationBefore:history.some(c => c.animationObserved) ||
          (monitoredBefore && !before?.animationObserved ? false : null),activity,
        groupAnimation:groupEvidence?.groupAnimation || (activity === 'none observed' ? false : null),
        rowAnimationBefore:before?.last ? before.animationObserved : null,
        rowAnimation:row?.last ? row.animationObserved : null,
        animationAgain:activity === 'control' ? true : activity === 'none observed' ? false : null});
    }
    return {continuity:'verified scope',complete,previousScan:previous.lifecycle.scan,
      previousReview:previous.lifecycle.review,delta,changes,
      monitoringChanged:anyChange(changes,'monitoringChanged',complete),
      rowMonitoringChanged:anyChange(changes,'rowMonitoringChanged',complete),
      stripMonitoringChanged:anyChange(changes,'stripMonitoringChanged',complete),
      previouslyAffectedExcluded:changes.filter(c => c.wasMonitored &&
        (c.excluded || (c.stripExclusion && c.current !== null))).length,
      present:changes.filter(c => c.presence === 'verified identity').length,
      becameUnreadable:changes.filter(c => c.verifiedBefore && c.verifiedNow === false).length,
      becameVerified:changes.filter(c => !c.previouslyVerified && c.verifiedNow).length,
      changedBindings:changes.filter(c => c.bindingChanged).length};
  }

  globalThis.summarizeWiperAttempt = (attempt, previous) => {
    const {lifecycle,review,retained,animation,completeness} = attempt;
    const holds = lifecycle.holds || {};
    const compact = f => f && ({phase:f.phase,reason:f.reason,row:f.row,ms:f.ms});
    const incomplete = !!(attempt.omitted || attempt.surfaceChangesOmitted ||
      completeness.snapshot !== 'complete' || Object.entries(completeness).some(([key,value]) =>
        key !== 'snapshot' && key !== 'correlationUnavailable' && !!value));
    return {scan:lifecycle.scan,review:lifecycle.review,phase:lifecycle.phase,
      first:compact(retained.firstDecisive) || null,last:compact(retained.lastDecisive) || null,
      loaded:lifecycle.initialLoaded ?? null,finalLoaded:lifecycle.finalLoaded ?? null,
      recognized:review?.recognized ?? lifecycle.recognized,reviewed:review?.reactions ?? null,
      held:review?.held ?? null,admitted:review?.admittedReactions ?? null,
      exclusions:review?.reactionExclusions ?? null,holds,animation:{...animation},
      monitoredRows:attempt.rows.filter(r => r.rowMonitored).length,
      monitoredStrips:attempt.rows.filter(r => r.monitored).length,
      monitoredControls:attempt.inventory.filter(c => c.monitored).length,
      lostMonitoring:attempt.rows.filter(r => r.lostMonitoring).length,
      startBlocks:lifecycle.startBlocks,consent:lifecycle.consent,startRequested:lifecycle.startRequested,
      dispatched:lifecycle.dispatched,actionDispatched:lifecycle.actionDispatched,outcomes:lifecycle.outcomes,
      retry:retryComparison(attempt,previous),timelineOmitted:attempt.omitted,incomplete};
  };

  function scopeRecorder(d,ref,elapsed,retained,missing,limits) {
    const entries = new WeakMap(), baseline = new WeakMap();
    const disabled = el => !!el.closest(':disabled,[disabled],[aria-disabled="true"],[inert]');
    let history, delivery = 0, source;
    const count = n => Math.min(n,65535);
    const equal = (a,b) => a == null || b == null ? 'unavailable' : a === b ? 'matched' : 'conflicting';
    function read(fn) {
      try { return fn(); }
      catch (error) {
        if (!(error instanceof d.EvidenceError)) missing.collectionFailures++;
        return null;
      }
    }
    function anchors(candidate,bound) {
      return [['panel',bound.panel],['navigation',bound.nav],['composer',bound.composer],
        ...candidate.scope.slice(3).map(el => ['header',el]),['account',bound.self],
        ['history',bound.list],['main',bound.main]];
    }
    function watch(headings,bound) {
      const candidate = headings.find(c => c.nestedTime);
      if (!candidate) return;
      for (const [,anchor] of anchors(candidate,bound).slice(0,20)) {
        baseline.set(anchor,{shown:d.shown(anchor),enabled:d.enabled(anchor),disabled:disabled(anchor)});
      }
    }
    function batch(records,origin,observer) {
      delivery++;
      source = origin;
      history = new WeakMap();
      const targets = new Map();
      // A null oldValue means absence only for a fully paired, filtered
      // attribute history. A namespaced write or a gap is never guessed.
      for (const r of observer?.takeRecords() || []) {
        if (!targets.has(r.target)) targets.set(r.target,new Map());
        const names = targets.get(r.target);
        if (!names.has(r.attributeName)) names.set(r.attributeName,{old:[],writes:[]});
        names.get(r.attributeName).old.push(r.oldValue);
      }
      if (!targets.size) return;
      for (const r of records) {
        if (r.type === 'attributes' && r.attributeNamespace === null) {
          targets.get(r.target)?.get(r.attributeName)?.writes.push(r);
        }
      }
      for (const [target,names] of targets) for (const [name,{writes,old}] of names) {
        if (writes.length !== old.length) continue;
        const current = target.getAttributeNS(null,name);
        const restored = writes.length > 1 && old[0] === current && old.some(value => value !== current);
        const seen = new Set();
        let reversal = false;
        const changes = old.map((before,i) => {
          const after = i+1 < old.length ? old[i+1] : current;
          seen.add(before);
          if (before === after) return 'redundant';
          if (seen.has(after)) reversal = true;
          return before === null ? 'added' : after === null ? 'removed' : 'changed';
        });
        for (const [i,r] of writes.entries()) {
          const evidence = {change:changes[i],restored,reversal};
          if (target === document.documentElement && name === 'class' && i === 0) {
            const tokens = value => new Set((value || '').split(/[\t\n\f\r ]+/).filter(Boolean));
            const before = tokens(old[0]), after = tokens(old.length > 1 ? old[1] : current);
            evidence.added = count([...after].filter(t => !before.has(t)).length);
            evidence.removed = count([...before].filter(t => !after.has(t)).length);
          }
          history.set(r,evidence);
        }
      }
    }
    function node(el) {
      return {ref:ref(el),type:el instanceof Element ? 'element' : el.nodeType === Node.TEXT_NODE ?
        'text' : el.nodeType === Node.COMMENT_NODE ? 'comment' : 'other',
        tag:tags.has(el.localName) ? el.localName : 'other',connected:el.isConnected};
    }
    function attribute(name) {
      if (['class','style'].includes(name)) return 'presentation';
      if (['aria-current','aria-selected'].includes(name)) return 'selection';
      if (['hidden','aria-hidden','aria-readonly','aria-disabled','disabled','contenteditable','inert'].includes(name)) return 'access';
      if (['src','srcset','data-author-id','data-user-id'].includes(name)) return 'account';
      return d.attributeKind(name);
    }
    function structure(r,records,branch,anchor,all,resolved) {
      const {type,target,attributeName:name} = r;
      const parents = [];
      let parent = target.parentElement;
      while (parent && parents.length < 6) {
        parents.push(node(parent));
        parent = parent.parentElement;
      }
      const writes = records.filter(item => item.target === target && item.type === type &&
        item.attributeName === name && item.attributeNamespace === r.attributeNamespace);
      const roots = nodes => Array.from(nodes).slice(0,4).map(node);
      const relation = el => el === target ? 'direct' : el.contains(target) ? 'descendant' :
        target.contains(el) ? 'ancestor' : 'outside';
      const touched = (el,key) => records.some(item => item.type === 'childList' &&
        Array.from(item[key]).some(root => root.contains(el)));
      const describe = ([role,el]) => {
        const inserted = touched(el,'addedNodes'), removed = touched(el,'removedNodes');
        const current = resolved[role];
        return {role,...node(el),relation:relation(el),inserted,removed,moved:inserted && removed,
          replaced:removed && current ? current !== el && touched(current,'addedNodes') : null};
      };
      const matched = all.find(([,el]) => el === anchor);
      const details = all.slice(0,16).map(describe);
      const result = {branch,anchor:matched && describe(matched),anchors:details,type,
        index:count(records.indexOf(r)),records:count(records.length),target:node(target),parents,
        added:count(r.addedNodes.length),removed:count(r.removedNodes.length),
        addedRoots:roots(r.addedNodes),removedRoots:roots(r.removedNodes),
        truncated:all.length > 16 || r.addedNodes.length > 4 || r.removedNodes.length > 4 ||
          records.length > 65535 || !!parent,
        writes:count(writes.length),repeated:writes.length > 1};
      if (name) {
        const evidence = history?.get(r);
        Object.assign(result,{attribute:['aria-current','aria-readonly','hidden'].includes(name) ? name : safeName(name),category:attribute(name),
          history:evidence ? 'observed' : 'unavailable',change:evidence?.change || 'unavailable',
          reversal:evidence?.reversal ?? null,restored:evidence?.restored ?? null});
      }
      return result;
    }
    function compare(candidate,bound,stage,resolved = {}) {
      const {host,original,strip} = candidate;
      const checks = {stage,ms:elapsed()};
      function resolve(role,nodes,prior) {
        const el = resolved[role] = nodes && d.single(nodes);
        checks[role] = !nodes ? 'unavailable' : !nodes.length ? 'absent' :
          !el ? 'conflicting' : equal(el,prior);
        return el;
      }
      const route = d.activeRoute();
      checks.route = route ? equal(location.href,bound.url) : 'absent';
      const scope = read(() => d.scope('one-to-one'));
      checks.scope = scope ? equal(d.sameScope(scope,bound),true) : 'unavailable';
      const account = scope || read(() => d.currentAccount());
      resolve('panel',d.accountPanels(),bound.panel);
      checks.account = equal(account?.operator,bound.operator);
      checks.accountNode = equal(resolved.account = account?.self,bound.self);
      const list = resolve('history',d.visible(document,d.historySelector),bound.list);
      const main = resolved.main = list?.closest('main,[role="main"]');
      checks.main = list && !main ? 'absent' : equal(main,bound.main);
      const nav = resolve('navigation',main && route && d.selectedLinks(route[1],route[2],main),bound.nav);
      checks.conversation = !route ? 'absent' : route[1] !== bound.guild || route[2] !== bound.channel ?
        'conflicting' : nav ? 'matched' : 'unavailable';
      const peers = nav && new Set(d.visible(nav,'img,a[href^="/users/"]').map(d.account).filter(Boolean));
      checks.peer = !peers ? 'unavailable' : !peers.size ? 'absent' :
        peers.size > 1 ? 'conflicting' : equal([...peers][0],bound.peer);
      const regions = main && d.headerRegions(main,list);
      const prior = candidate.scope.slice(3);
      const header = resolved.header = regions && d.dmHeaderEvidence(main,regions).primary;
      checks.header = !regions ? 'unavailable' : !regions.length ? 'absent' :
        equal(!!header && regions.length === prior.length && regions.every(el => prior.includes(el)),true);
      const composers = main && d.visible(main,d.composerSelector).filter(el => !el.closest(d.rows));
      resolve('composer',composers,bound.composer);
      const writable = main && d.writableComposers(main);
      checks.writable = !writable ? 'unavailable' : !composers.length ? 'absent' : equal(writable.length,1);
      checks.state = anchors(candidate,bound).slice(0,16).map(([role,el]) => {
        const before = baseline.get(el);
        return {role,ref:ref(el),visibility:equal(d.shown(el),before?.shown),
          enabled:equal(d.enabled(el),before?.enabled),disabled:equal(disabled(el),before?.disabled)};
      });
      const row = resolve('row',list && d.all(list,d.rows).filter(el => el.id === host.rowId),host.row);
      resolve('wrapper',row && d.all(row,d.messageWrapper),host.wrapper);
      const live = row === host.row && read(() => d.rowInfo(row,bound));
      checks.author = equal(live?.author,host.author);
      checks.timestamp = equal(live?.time,host.time);
      const reading = row === host.row && read(() => d.reactions(host));
      checks.strip = equal(reading?.boundStrip,strip);
      checks.bindings = !original ? 'untested' : !reading ? 'unavailable' : !reading.boundStrip ? 'absent' :
        equal(!reading.reasons.size && original.chips.length === reading.verified.length &&
          original.chips.every((chip,i) => {
            const next = reading.verified[i];
            return next.group.parentElement === original.parents[i] &&
              ['control','group','strip','accessories','emoji','variant','pressed','mine','enabled','countedLabel']
                .every(key => next[key] === chip[key]);
          }),true);
      return checks;
    }
    function conflict(candidate,bound,records,r,branch,anchor,stage,confirmed,quarantined,recovered) {
      const {host,heading,original,head} = candidate;
      let entry = entries.get(host.row);
      if (entry?.outcome || entry?.later || entry?.first.delivery === delivery) return;
      if (!entry && branch === 'stored') return;
      const all = anchors(candidate,bound);
      // Only descriptive. Neither a stored veto nor the blanket pending
      // publication stop evaluates the candidate predicate again.
      if (!r) {
        for (const item of records) {
          anchor = candidate.scope.find(el => el.contains(item.target)) ||
            (item.type === 'attributes' && [bound.nav,bound.composer,bound.self,bound.list]
              .find(el => item.target.contains(el))) ||
            all.find(([,el]) => [...item.removedNodes].some(n => n.contains(el)))?.[1];
          if (anchor) { r = item; break; }
        }
        if (!r) return;
      }
      if (!entry) {
        const list = retained.scopeConflicts ??= [];
        if (list.length >= limits.scopeConflicts) { missing.structuralTruncations++; return; }
        entry = {row:ref(host.row),candidate:list.length+1};
        entries.set(host.row,entry);
        list.push(entry);
      }
      if (source === 'publication drain' || source === 'finalization drain') stage = 'finalization';
      const observation = {ms:elapsed(),delivery,source,stage,inventory:!!original,confirmed,
        headingConnected:heading?.isConnected ?? false,quarantined,successor:!!head,recovered,
        stable:recovered || !!candidate.stable,priorConflict:!!candidate.conflict || !!entry.first};
      entry[entry.first ? 'later' : 'first'] = observation;
      const resolved = {};
      observation.checks = read(() => compare(candidate,bound,stage,resolved));
      observation.mutation = structure(r,records,branch,anchor,all,resolved);
    }
    function handoff(records,r) {
      return {ms:elapsed(),stage:'handoff',source,delivery,index:count(records.indexOf(r)),records:count(records.length)};
    }
    function rootWrite(records,headings,bound,change) {
      const candidate = headings.find(c => c.nestedTime);
      if (!candidate || retained.handoff?.root) return;
      const writes = records.filter(r => r.target === document.documentElement && r.attributeName === 'class');
      if (!writes.length) return;
      const [r] = writes;
      const observation = history?.get(r);
      const unknown = observation ? !!(observation.added || observation.removed) : null;
      (retained.handoff ??= {}).root = {...handoff(records,r),...change,documentRoot:true,history:!!observation,
        added:observation?.added,removed:observation?.removed,unknown,writes:count(writes.length),
        reversal:observation?.reversal,checks:read(() => compare(candidate,bound,'handoff')),
        decision:'pending'};
    }
    function rootDecision(reason,final,attempted) {
      const info = retained.handoff?.root;
      if (!info || info.decision === 'rejected') return;
      info.attempted ||= attempted;
      info.verified = final && !reason;
      info.decision = reason ? 'rejected' : final ? 'accepted' : 'pending';
      info.reason = reason || (final ? 'verified interaction continuity' : 'checking interaction continuity');
      info.checkedMs = elapsed();
    }
    function avatarWrite(records,r,checks) {
      const info = (retained.handoff ??= {}).image ??= {};
      const item = {...handoff(records,r),target:ref(r.target),...checks};
      if (!info.first) info.first = item;
      else info.repeated ??= item;
    }
    function avatarDecision(decision,reason,checks) {
      const info = retained.handoff?.image;
      if (!info) return;
      info[decision] ??= {ms:elapsed(),reason,checks};
      info.decision = decision;
      info.continuity = !!(checks?.account && checks.peer && checks.selected && checks.destination &&
        checks.scope && checks.header && checks.access);
      info.classification = decision === 'pending' ? 'unresolved' :
        decision === 'accepted' ? info.first.matched ? 'identity anchor' : 'presentation only' :
        ['unsafe or unknown scheme','untrusted resource origin','unresolved account path',
          'missing presentation evidence','unverified asset family or parameters','unsupported resource',
          'image unresolved at handoff'].includes(reason) ? 'unresolved' : 'material';
    }
    function outcome(entry,stage,decision,reason,attempts) {
      if (entry.outcome) return;
      const ms = elapsed();
      entry.outcome = {stage,ms,decision,reason,attempts,delayMs:ms-entry.first.ms,
        stored:decision === 'rejected' && entry.first.delivery !== delivery};
    }
    function regroup(candidate,bound,stage,status) {
      const entry = entries.get(candidate.host.row);
      if (!entry || status.decision !== 'rejected') return;
      outcome(entry,stage,status.decision,status.reason,status.attempts);
      entry.atRejection = read(() => compare(candidate,bound,stage));
    }
    function finish(stage,decision,reason) {
      if (retained.handoff?.root?.decision === 'pending') rootDecision('handoff interrupted',false,false);
      if (retained.handoff?.image?.decision === 'pending') avatarDecision('rejected','handoff interrupted');
      for (const entry of retained.scopeConflicts || []) {
        const actual = entry.first.source === 'publication drain' || entry.first.source === 'finalization drain' ?
          'finalization' : stage;
        outcome(entry,actual,decision,reason);
      }
    }
    return {watch,batch,conflict,regroup,finish,rootWrite,rootDecision,avatarWrite,avatarDecision};
  }

  // Short-lived discovery evidence only. Never rebind a retired row or add a
  // newly loaded group to the scan. Only fixed projections survive finish().
  function headingRecorder(d,ref,elapsed,retained,missing) {
    const watched = new Map(), initial = new WeakMap();
    let loaded, bound, filter;
    const compare = (a,b) => a == null || b == null ? 'unavailable' : a === b ? 'matched' : 'conflicting';
    const unique = n => !n ? 'absent' : n === 1 ? 'matched' : 'conflicting';
    function read(fn) {
      try { return fn(); }
      catch (error) {
        if (!(error instanceof d.EvidenceError)) missing.collectionFailures++;
        return null;
      }
    }
    function structure(node,parent) {
      const tag = n => tags.has(n.localName) ? n.localName : 'other';
      const ancestors = [];
      for (let p = parent; p && ancestors.length < 4; p = p.parentElement) {
        ancestors.push({ref:ref(p),tag:tag(p)});
        if (p === bound.list) break;
      }
      return {ref:ref(node),tag:tag(node),ancestors,
        time:node instanceof Element && (node.matches('time') || !!node.querySelector('time')),
        username:node instanceof Element && (node.id.startsWith('message-username-') ||
          !!node.querySelector('[id^="message-username-"]'))};
    }
    function authorEvidence(w,owned,labels,wrapper) {
      const {host,avatar} = w, {row} = host;
      const names = labels.filter(id => id.startsWith('message-username-'));
      const name = d.single(names);
      const validName = /^message-username-\d{15,22}$/.test(name);
      const matches = validName ? d.all(document,'#' + name) : [];
      const local = d.all(row,'[id^="message-username-"]').filter(owned);
      // Record nearby structure even when the surviving wrapper has no
      // usable reference. Proximity never resolves the author.
      let prior = row.previousElementSibling, distance = 1;
      while (prior && distance <= 16 && prior.matches(d.rows) &&
          !prior.querySelector('[id^="message-username-"]')) {
        prior = prior.previousElementSibling;
        distance++;
      }
      const truncated = !!prior && distance > 16;
      if (truncated) missing.structuralTruncations++;
      const nearby = !truncated && prior?.matches(d.rows) ? prior : null;
      const preceding = matches.filter(el => {
        const sibling = el.closest(d.rows);
        return row.parentElement === bound.list && sibling?.parentElement === bound.list && sibling !== row &&
          d.rowSelectors(sibling,host.id).owned(el) &&
          !!(sibling.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      const groups = new Set(preceding.map(el => el.closest(d.rows)));
      const candidate = d.single([...groups]);
      const result = {localHeaders:local.length,groupStart:!!wrapper?.matches(d.groupStart),
        nearby:ref(nearby),nearbyInitiallyLoaded:nearby ? loaded.has(nearby) : null,
        distance:nearby ? distance : null,truncated,
        usernameReference:name && !validName ? 'conflicting' : unique(names.length),
        resolution:!validName ? 'untested' : unique(matches.length),
        username:ref(d.single(matches)),candidateGroups:groups.size,preceding:ref(candidate),
        initiallyLoaded:candidate ? loaded.has(candidate) : null,originalAvatarConnected:avatar.isConnected,
        originalHeaderConnected:host.header.isConnected,ancestry:'untested',boundary:'untested'};
      // Only the adapter's complete walk through intervening siblings
      // and boundaries can establish a continuation.
      let rejection;
      const live = !truncated && read(() => d.rowInfo(row,bound,reason => { rejection = reason; return null; }));
      result.rejection = rejection;
      result.continuation = live ? live.authorRow !== row : null;
      result.ancestry = live ? 'matched' : rejection === 'Group continuity' ? 'conflicting' : 'unavailable';
      if (live?.groupPath) {
        result.boundary = compare(live.authorRow,candidate);
        result.intervening = live.groupPath.length;
      } else if (rejection === 'Group continuity' || rejection === 'Grouped author relationship') {
        result.boundary = 'conflicting';
      }
      const source = live?.authorRow || candidate || (local.length ? row : null);
      w.head = source;
      const head = live?.authorRow === row ? live : source && read(() => d.readRow(source,bound,reason => {
        result.headRejection = reason;
        return null;
      }));
      const images = source ? d.visible(source,d.avatarSelector).filter(d.rowSelectors(source,host.id).owned) : [];
      const image = d.single(images);
      return {...result,authorRow:ref(source),author:compare(head?.author,host.author),
        originalAuthorRow:live ? compare(live.authorRow,host.authorRow) : 'unavailable',
        originalHeader:compare(live?.header,host.header),originalHeadingConnected:w.heading.isConnected,
        membership:head?.header && source !== row ? compare(d.matchesGroupHead(head,name),true) : 'untested',
        avatar:ref(image),avatars:images.length,avatarNode:!source ? 'untested' :
          !image ? unique(images.length) : compare(image,avatar),
        avatarAccount:compare(image && d.account(image),host.author),
        avatarReady:image ? image.complete && !!image.naturalWidth && !image.hasAttribute('srcset') &&
          image.src === image.currentSrc : null};
    }
    function timeEvidence(host,owned,labels) {
      const {row,id,stamp} = host;
      const expected = 'message-timestamp-' + id;
      const markers = d.all(row,'#' + expected).filter(owned);
      const times = d.all(row,'time').filter(owned);
      const time = d.single(times);
      const value = Date.parse(time?.dateTime);
      const references = labels.filter(token => token.startsWith('message-timestamp-'));
      const valid = Number.isFinite(value) && /(?:Z|[+-]\d\d:\d\d)$/.test(time.dateTime);
      return {originalConnected:stamp.isConnected,markers:markers.length,times:times.length,
        reference:references.length === 1 ? compare(references[0],expected) : unique(references.length),
        unique:unique(d.all(document,'#' + expected).length),node:ref(time),
        original:time ? compare(time,stamp) : unique(times.length),
        source:!time ? times.length ? 'ambiguous' : 'absent' :
          time.closest('h2,h3,[role="heading"]') ? 'heading' : time.id === expected ? 'row marker' : 'other',
        value:valid ? compare(value,host.time) : times.length > 1 ? 'conflicting' : 'unavailable',
        dateEligible:valid ? filter.everything || ReviewFilters.inDateRange(value,filter) : null};
    }
    function stripEvidence(w) {
      const {strip,chips,host} = w;
      const reading = d.reactions(host);
      const result = {original:ref(strip),current:ref(reading.boundStrip),
        strip:compare(reading.boundStrip,strip),complete:!!reading.boundStrip && !reading.reasons.size,
        controls:reading.readings.size,verified:reading.verified.length,reasons:[...reading.reasons],
        originalControls:chips?.length ?? null,bindings:'untested'};
      if (!chips) return result;
      result.comparisons = chips.map((c,i) => {
        const next = reading.readings.get(c.control);
        const group = next && c.control.closest(d.reactionSelector);
        return {control:ref(c.control),connected:c.control.isConnected,
          position:compare(reading.verified[i]?.control,c.control),
          placement:!next ? 'absent' : compare(next.group === c.group && next.strip === c.strip &&
            next.accessories === c.accessories && c.group.parentElement === c.parent,true),
          ownership:compare(group && d.reactionOwner(group),c.mine),
          selection:compare(next && c.control.getAttribute('aria-pressed'),c.pressed),
          enabled:compare(next?.enabled,c.enabled),identity:compare(next?.emoji,c.emoji),
          variant:compare(next?.variant,c.variant),counted:compare(next?.countedLabel,c.countedLabel)};
      });
      result.bindings = result.complete && result.verified === chips.length &&
        result.comparisons.every(c => ['position','placement','ownership','selection','enabled','identity',
          'variant','counted'].every(key => c[key] === 'matched')) ? 'matched' : 'conflicting';
      return result;
    }
    function snapshot(w,stage) {
      const {host} = w, {row} = host;
      const wrappers = d.all(row,d.messageWrapper), wrapper = d.single(wrappers);
      const labels = (wrapper?.getAttribute('aria-labelledby') || '').split(/\s+/);
      const {owned} = d.rowSelectors(row,host.id);
      const scope = read(() => d.scope(filter.kind));
      const current = scope || read(() => d.currentAccount());
      const sample = {ms:elapsed(),stage,rowConnected:row.isConnected,wrapperConnected:host.wrapper.isConnected,
        originalRow:compare(row.id,host.rowId),rowUnique:unique(d.all(document,'#' + host.rowId).length),
        inHistory:row.parentElement === bound.list,wrapper:ref(wrapper),wrappers:wrappers.length,
        originalWrapper:wrapper ? compare(wrapper,host.wrapper) : unique(wrappers.length),
        scope:scope ? compare(d.sameScope(scope,bound),true) : 'unavailable',
        account:compare(current?.operator,bound.operator),access:compare(scope?.composer,bound.composer),
        group:authorEvidence(w,owned,labels,wrapper),timestamp:timeEvidence(host,owned,labels),
        reactions:stripEvidence(w)};
      // Even a freshly readable continuation fails the original binding.
      // A snapshot cannot rule out intervening changes or grant consent.
      const {group,timestamp,reactions} = sample;
      const proofs = {
        scope:sample.scope,row:sample.originalRow,unique:sample.rowUnique,wrapper:sample.originalWrapper,
        history:compare(sample.inHistory,true),ancestry:group.ancestry,author:group.author,
        authorRow:group.originalAuthorRow,header:group.originalHeader,avatar:group.avatarNode,
        timestamp:timestamp.original,time:timestamp.value,date:compare(timestamp.dateEligible,true),
        strip:reactions.strip,bindings:reactions.bindings,
        // Removal was witnessed even if the original nodes were put back.
        headingContinuity:'conflicting'
      };
      sample.blockers = Object.keys(proofs).filter(key => proofs[key] !== 'matched');
      sample.originalBindingIntact = !sample.blockers.length;
      return sample;
    }
    function changes(w,records,stage) {
      const {host,heading,parent,strip} = w;
      const loss = !w.entry && records.some(r => r.target === parent && [...r.removedNodes].includes(heading));
      if (loss) {
        w.entry = {row:ref(host.row),wrapper:ref(host.wrapper),heading:ref(heading),avatar:ref(w.avatar),
          stamp:ref(host.stamp),parent:ref(parent),stage,ms:elapsed(),failure:'nested timestamp heading removed',
          added:[],removed:[],writes:w.writes};
        (retained.headingLosses ??= []).push(w.entry);
      }
      if (!w.chips && !w.entry) return;
      const seen = new WeakMap();
      if (records.length > 64) missing.structuralTruncations++;
      for (const r of records.slice(0,64)) {
        if (w.entry && r.target === parent) {
          for (const key of ['added','removed']) {
            const roots = r[key + 'Nodes'];
            for (const root of roots) {
              if (w.entry[key].length === 4) { missing.structuralTruncations++; break; }
              w.entry[key].push({ms:elapsed(),atRemoval:loss,...structure(root,parent)});
            }
          }
        }
        const area = strip?.contains(r.target) ? 'strip' :
          host.row.contains(r.target) || heading.contains(r.target) || r.target === w.avatar ? 'row' :
          w.head?.contains(r.target) ? 'preceding' : r.target === bound.list ? 'history' :
          [bound.panel,bound.nav,bound.composer].some(el => el.contains(r.target)) ? 'scope' : null;
        if (!area) continue;
        const kind = r.type === 'attributes' ? safeName(r.attributeName) : r.type;
        w.writes[area] = (w.writes[area] || 0)+1;
        if (area === 'strip') w.writes.firstStrip ??= {ms:elapsed(),kind};
        if (r.type === 'attributes' && !w.writes.repeated) {
          if (!seen.has(r.target)) seen.set(r.target,new Set());
          const attributes = seen.get(r.target);
          if (attributes.has(r.attributeName)) w.writes.repeated = {area,kind,ms:elapsed()};
          attributes.add(r.attributeName);
        }
      }
      if (loss) w.entry.removal = snapshot(w,stage);
    }
    return {
      reading(host,reading,stage) {
        if (stage === 'initial' && reading.simplified.length) initial.set(host.row,reading.boundStrip);
        const w = watched.get(host.row);
        if (!w || w.chips || w.entry || reading.reasons.size || !reading.boundStrip || !reading.verified.length) return;
        if (reading.verified.length > 16) { missing.structuralTruncations++; return; }
        w.chips = reading.verified.map(c => ({...c,parent:c.group.parentElement}));
      },
      watch(headings,nodes,scope,settings) {
        for (const candidate of headings) {
          if (!candidate.nestedTime) continue;
          if (watched.size === 8) { missing.structuralTruncations++; break; }
          loaded ??= new WeakSet(nodes);
          bound = scope;
          filter = settings;
          const {row} = candidate.host;
          watched.set(row,{...candidate,strip:initial.get(row),writes:{}});
        }
      },
      mutations(records,stage) {
        for (const w of watched.values()) {
          if (!w.entry && !['recognition','settling'].includes(stage)) continue;
          read(() => changes(w,records,stage));
        }
      },
      check(point,stage) {
        for (const w of watched.values()) {
          if (w.entry && !(point in w.entry)) w.entry[point] = read(() => snapshot(w,stage));
        }
      },
      finish(stage) {
        try { this.check('final',stage); }
        finally {
          watched.clear();
          loaded = bound = filter = null;
        }
      }
    };
  }

  function lifecycleRecorder(report,ref,start,d,describeFailure) {
    const limits = report.limits = {scopeConflicts:32,rows:128,controls:128,findings:32,windows:12,comparisons:8,
      references:2048,documentReferences:2048,attributes:16,parents:6,surfaceCharacters:1048576};
    const missing = report.completeness = {collectionFailures:0,serializationFailures:0,
      structuralTruncations:0,unsupported:0,rowsOmitted:0,controlsOmitted:0,findingsOmitted:0,
      comparisonsOmitted:0,windowsOmitted:0,referenceExhausted:false,correlationExhausted:false,
      correlationUnavailable:true,interrupted:false};
    report.lifecycleVersion = 1;
    const life = report.lifecycle = {scan:'started',review:'unopened',phase:'scan',recognized:0,
      startRequested:false,startBlocks:[],dispatched:false,actionDispatched:false,
      outcomes:{Confirmed:0,Failed:0,Skipped:0,Unknown:0}};
    const retained = report.retained = {findings:[],suspensions:[]};
    const animation = report.animation = {observations:0,onsets:0,renewals:0,longestMs:0,
      timeouts:0,recoveries:0,excludedRows:0,outcome:'none'};
    const rows = report.rows = [], inventory = report.inventory = [];
    const byRow = new Map(), byControl = new Map(), rControls = new Map();
    let correlate, windowState;
    const elapsed = () => Math.round(performance.now()-start);
    const context = () => ({ms:elapsed(),focused:document.hasFocus(),visible:!document.hidden});
    const scopeEvidence = scopeRecorder(d,ref,elapsed,retained,missing,limits);
    const headings = headingRecorder(d,ref,elapsed,retained,missing);
    function finding(phase,reason,row,extra={},decisive=true) {
      const item = {phase,reason,row,...context(),...extra};
      retained.firstFailure ??= item;
      if (decisive) {
        retained.firstDecisive ??= item;
        retained.lastDecisive = item;
      }
      const prior = retained.findings.find(f => f.phase === phase && f.row === row && f.reason === reason);
      if (prior) {
        prior.occurrences = (prior.occurrences || 1)+1;
        prior.lastMs = item.ms;
      } else if (retained.findings.length < limits.findings) retained.findings.push(item);
      else missing.findingsOmitted++;
      return item;
    }
    function rowFor(node) {
      const row = ref(node);
      if (!row || (!byRow.has(row) && rows.length >= limits.rows)) {
        missing.rowsOmitted++;
        return;
      }
      if (!byRow.has(row)) {
        const r = {row,monitored:false,animationObserved:false};
        rows.push(r);
        byRow.set(row,r);
      }
      return byRow.get(row);
    }
    // Membership in a previous baseline survives a temporary unreadable
    // reading. Only a current, matching binding proves individual coverage.
    function monitoring(c) {
      c.monitored = !c.baseline || !c.present || !c.connected || c.bound === false ? false :
        !c.last.verified || !c.group || !c.identity || !c.baseline.identity ? null :
        c.group === c.baseline.group && c.strip === c.baseline.strip && c.identity === c.baseline.identity;
      if (c.monitored) c.wasMonitored = true;
    }
    function unbind(c,connected) {
      Object.assign(c,{connected,present:false,bound:false,verified:false,monitored:false,reviewed:false,
        held:false,admitted:false,disposition:connected ? 'lost binding' : 'detached'});
    }
    function observe(host,reading,stage) {
      headings.reading(host,reading,stage);
      const r = rowFor(host.row);
      if (!r) return;
      r.documentRow ??= correlate?.(host.reactionScope);
      const {verified,readings,reasons,boundStrip,simplified} = reading;
      for (const [id,weak] of rControls.get(r.row) || []) {
        const original = weak.deref();
        const c = byControl.get(id);
        if (c.row === r.row && (!original || !readings.has(original))) unbind(c,!!original?.isConnected);
      }
      const animating = reasons.has(d.reactionReason.animation);
      const sample = {stage,ms:elapsed(),strip:ref(boundStrip),bound:!!boundStrip,controls:readings.size,
        verified:verified.length,simplified:simplified.length,reasons:[...reasons],animating,
        groups:reading.groups.length,rule:reading.rule};
      if (!r.initial) {
        sample.simplifiedGroups = simplified.slice(0,8).map(ref);
        if (simplified.length > 8) missing.structuralTruncations++;
        sample.effect = reading.groups.slice(0,8).some(g => !!g.matches(d.layerSelector) || !!g.querySelector(d.layerSelector));
        if (reading.groups.length > 8) missing.structuralTruncations++;
        r.initial = sample;
      }
      if (animating && !r.animationObserved) animation.observations++;
      r.animationObserved ||= animating;
      r.last = sample;
      if (!sample.controls && !sample.groups && !sample.reasons.length) r.discovery = 'no reactions discovered';
      else r.discovery = sample.controls ? 'controls observed' : 'no readable controls';
      // Use already-read group membership. A temporary extra control makes
      // group artwork ambiguous, even when one original still exists.
      const groups = new Map();
      if (readings.size <= limits.controls) {
        for (const {group} of readings.values()) if (group) groups.set(group,(groups.get(group) || 0)+1);
      }
      let visited = 0;
      for (const [node,chip] of readings) {
        if (visited++ >= limits.controls) {
          missing.controlsOmitted += readings.size-limits.controls;
          break;
        }
        const control = ref(node);
        const known = !chip.reason && !chip.blockedReason && verified.includes(chip);
        const identity = known && host.reactionScope ?
          correlate?.(host.reactionScope + '/' + chip.emoji + '/' + chip.variant) : null;
        let item = byControl.get(control);
        if (item && (item.row !== r.row || (identity && item.identity && identity !== item.identity))) {
          unbind(item,node.isConnected);
          item.recycled = true;
          item = null;
        }
        if (!control || (!item && inventory.length >= limits.controls)) {
          missing.controlsOmitted++;
          continue;
        }
        if (!item) {
          item = {row:r.row,control,documentRow:r.documentRow,documentControl:correlate?.(node),
            first:stage,original:stage === 'initial',recognized:false,reviewed:false,held:false,admitted:false,
            monitored:false,wasMonitored:false,verified:false,identityChanged:byControl.has(control)};
          inventory.push(item);
          byControl.set(control,item);
          if (!rControls.has(r.row)) rControls.set(r.row,new Map());
          rControls.get(r.row).set(control,new WeakRef(node));
        }
        const why = chip.reason || chip.blockedReason;
        const status = {stage,ms:sample.ms,verified:known,identityEstablished:!!chip.emoji,
          variant:chip.variant || 'unknown',kind:chip.identityClass || 'unknown',
          selection:chip.pressed === 'true' ? 'selected' : chip.pressed === 'false' ? 'unselected' : 'unknown',
          ownership:known ? (chip.pressed === 'true' ? 'own' : 'peer') :
            [d.reactionReason.conflict,d.reactionReason.ownership].includes(why) ? 'ambiguous' : 'unknown',
          enabled:chip.enabled,counted:chip.countedLabel === true,reason:why,rule:chip.rule};
        item.connected = node.isConnected;
        item.present = true;
        item.group = ref(chip.group);
        item.strip = ref(chip.strip || boundStrip);
        item.documentStrip = correlate?.(chip.strip);
        item.bound = chip.group ? !!item.group : null;
        const unique = groups.get(chip.group) === 1;
        if (!item.initial && visited <= 8 && unique) {
          item.initialEffect = chip.group.matches(d.layerSelector) || !!chip.group.querySelector(d.layerSelector);
        }
        if (chip.animating || (r.pendingActivity && r.pendingActivity.group === item.group)) {
          item.groupAnimation = true;
          if (unique && (chip.animating || (r.pendingActivity?.indicator === 'animation marker' &&
              r.pendingActivity.control === control))) {
            item.animationObserved = true;
          } else item.ambiguousAnimation = true;
        }
        item.initial ??= status;
        item.last = status;
        item.verified = known;
        if (known) {
          item.established = status;
          item.identity = identity;
          item.everVerified = true;
          if (item.excluded && !item.removedReason) {
            item.previousExclusion = item.excluded;
            item.excluded = null;
          }
        }
        monitoring(item);
        if (!item.recognized && !r.stripExclusion) item.disposition = why || (!chip.enabled ? 'disabled' :
          chip.pressed !== 'true' ? 'unselected' : 'verified candidate');
      }
      delete r.pendingActivity;
      if (sample.reasons.length && !r.firstIncomplete) {
        r.firstIncomplete = sample;
        finding(stage,sample.reasons[0],r.row,{sample},false);
      }
    }
    function disposition(row,reason) {
      const r = byRow.get(row);
      if (r) {
        if (r.monitored) r.lostMonitoring = reason;
        r.stripExclusion = reason;
        r.monitored = false;
      }
      for (const c of inventory) if (c.row === row && c.present) {
        c.baseline = null;
        c.monitored = c.admitted = c.reviewed = c.held = false;
        c.disposition = 'strip excluded';
      }
    }
    function comparison(row,detail) {
      const r = rowFor(row);
      if (!r) return;
      const history = r.stability ??= {samples:[],usable:0,attempts:0,matched:false};
      const item = {...context(),...detail};
      history.attempts++;
      if (item.usable) {
        history.usable++;
        history.firstUsable ??= item;
        if (history.usable >= 2) history.secondUsable ??= item;
      }
      if (history.last) item.previousControls = history.last.controls;
      if (item.matched) history.matched = true;
      if (item.failure && item.failure !== 'no prior sample') history.firstFailure ??= item;
      if (item.failure && !['no prior sample','incomplete reading'].includes(item.failure)) history.firstMismatch ??= item;
      if (item.result === 'insufficient separation') history.shortPair ??= item;
      if (item.late) history.firstLate ??= item;
      if (history.samples.length >= limits.comparisons) {
        history.samples.splice(2,1);
        missing.comparisonsOmitted++;
      }
      history.samples.push(item);
      history.last = item;
    }
    function failedVisit(row,reason) {
      const r = rowFor(row);
      if (!r) {
        const item = finding('stabilization',reason || 'detail omitted',ref(row));
        retained.firstStabilization ??= item;
        return;
      }
      const h = r.stability, last = h?.last;
      const cause = reason || (!h ? 'not visited' : last?.result || 'unknown');
      const failure = finding('stabilization',cause,r.row,{last,firstMismatch:h?.firstMismatch,firstIncomplete:r.firstIncomplete,
        usable:h?.usable ?? 0,scheduled:r.scheduled,scheduledRan:r.scheduledRan ?? false});
      retained.firstStabilization ??= failure;
      r.stabilizationFailure = cause;
    }
    // Keep one previous success outside the current record. Never copy a
    // history chain into a later interval.
    function revokePair(r) {
      const previous = r.recovery;
      if (previous?.outcome !== 'verified') return;
      r.previousRecovery = {...previous,revokedMs:elapsed()};
      const {ms,originalRemainingMs,budgetMs,extended,suspension} = previous;
      r.recovery = {ms,originalRemainingMs,budgetMs,extended,suspension,
        firstMs:null,matched:false,outcome:'pending',changed:true};
      if (r.verification) r.verification.matched = false;
    }
    function duration(outcome) {
      if (!windowState) return;
      const ms = Math.min(86400000,Math.max(0,elapsed()-windowState.ms));
      windowState.durationMs = ms;
      if (ms === 86400000) missing.durationCapped = true;
      if (ms >= animation.longestMs) {
        animation.longestMs = ms;
        retained.longestSuspension = windowState;
      }
      if (outcome) {
        for (const r of rows) {
          if (outcome === 'invalidated' && r.recovery?.suspension === animation.onsets) revokePair(r);
          if (r.recovery?.outcome === 'pending') {
            Object.assign(r.recovery,{outcome:outcome === 'verified' ? 'incomplete' : outcome,endMs:elapsed()});
          }
        }
        animation.outcome = windowState.outcome = outcome;
        windowState = null;
      }
    }
    function review(counts,plan,targets,bindings,strips,proven) {
      life.scan = 'complete';
      life.phase = counts.suspended ? 'suspension' : 'review';
      life.review = counts.suspended ? 'suspended' : 'open';
      life.revision = counts.revision;
      for (const entry of retained.headingLosses || []) {
        const result = entry.recovery;
        if (result?.decision !== 'accepted') continue;
        const members = plan.filter(t => ref(t.row) === entry.row);
        result.monitored = members.some(t => !!strips.get(t.row)?.strip);
        result.held = !!members.length && members.every(t => targets[plan.indexOf(t)].held);
      }
      for (const entry of retained.provisionalArtwork || []) {
        const members = targets.filter((_,i) => plan[i].kind === 'reaction' && ref(plan[i].row) === entry.row);
        entry.reviewed = members.length;
        entry.admitted = members.filter(t => !t.held).length;
      }
      const blocks = [];
      if (counts.suspended) blocks.push('animation');
      if (!counts.admitted) blocks.push('zero admitted');
      if (counts.admitted !== 1 && targets.some(t => !t.held && !proven.has(t.capability))) blocks.push('single-target gate');
      life.startBlocks = blocks;
      const holds = life.holds = {};
      for (const r of rows) {
        r.rowMonitored = false;
        r.monitored = false;
      }
      for (const c of inventory) {
        c.admitted = c.reviewed = c.held = false;
        c.baseline = null;
        c.monitored = false;
      }
      for (const [row,prior] of strips) {
        if (!prior.strip) continue;
        const r = byRow.get(ref(row));
        if (!r) continue;
        r.monitored = true;
        for (const chip of prior.chips.slice(0,limits.controls)) {
          const c = byControl.get(ref(chip.control));
          if (!c || c.row !== r.row) continue;
          c.baseline = {group:ref(chip.group),strip:ref(prior.strip),identity:c.monitorIdentity};
          monitoring(c);
        }
      }
      for (const [i,t] of plan.entries()) {
        if (t.kind !== 'reaction') continue;
        const r = byRow.get(ref(t.row));
        if (r) r.rowMonitored = true;
        const binding = bindings.get(t);
        const c = byControl.get(ref(binding?.control));
        const target = targets[i];
        if (target.held) {
          const why = !binding ? 'simplified' : c?.holdReason || 'binding changed';
          holds[why] = (holds[why] || 0) + 1;
        }
        // A logical hold can exist without any bound control.
        if (!c?.present || !c.connected || c.row !== r?.row || !c.identity ||
            c.identity !== correlate?.(t.scopedKey)) continue;
        if (c.excluded) {
          c.previousExclusion = c.excluded;
          c.removedReason = c.excluded = null;
        }
        Object.assign(c,{reviewed:true,wasReviewed:true,held:target.held,admitted:!target.held,
          hit:target.controlState,requiresProof:!proven.has(t.capability),
          disposition:target.held ? 'recognition only' : 'admitted'});
        if (!c.held) c.wasAdmitted = true;
        else c.holdReason ??= 'binding changed';
      }
    }
    function event(e) {
      const r = byRow.get(e.row);
      switch (e.type) {
        case 'scan':
          Object.assign(life,{messages:e.messages,reactions:e.reactions,dateScope:e.everything ? 'loaded' : 'range',
            kind:e.kind,mode:report.documentScan === 1 ? 'initial' : 'rescan',initial:context()});
          break;
        case 'scope verified': life.kind = e.kind; life.phase = 'discovery'; break;
        case 'eligibility': if (r) r.dateEligible = e.inRange; break;
        case 'row excluded': if (r) r.skipped = e.reason; break;
        case 'message eligible': if (r) r.skipped = 'message deletion'; break;
        case 'row held': if (r) r.skipped = 'unresolved action'; break;
        case 'focus readiness waiting': life.phase = 'focus wait'; break;
        case 'focus readiness returned': life.phase = e.stage || 'preparation'; break;
        case 'history settling began': life.phase = 'settling'; break;
        case 'recognition viewport stable': life.phase = 'recognition'; break;
        case 'recognition positioning requested': if (r) r.position = 'requested'; break;
        case 'recognition to preparation': life.phase = 'preparation'; break;
        case 'reaction preparation checked': {
          const c = byControl.get(e.chip);
          const result = {ms:e.ms,ready:e.ready,reason:e.reason,hit:e.hit,invalidation:e.invalidation};
          if (c) c.preparation = result;
          if (r) r.preparation = result;
          if (!e.ready) finding('preparation',e.invalidation || e.reason,e.row,result);
          break;
        }
        case 'peer reactions quarantined':
          if (r) r.heading = e;
          break;
        case 'preliminary heading checked':
        case 'peer reactions excluded':
        case 'heading changed':
          if (r) r.heading = e;
          if (e.retired) disposition(e.row,'heading retired');
          if (!e.verified) finding('heading',e.failure || 'heading retired',e.row);
          break;
        case 'reaction excluded':
          if (!r?.stabilizationFailure && !r?.heading?.retired) finding(life.phase,e.reason,e.row);
          if (r) {
            r.exclusion ??= e.reason;
            for (const c of inventory) if (c.row === e.row && c.present && !c.recognized &&
                !c.last.verified && c.last.reason && !r.stripExclusion) {
              c.excluded = c.last.reason;
              c.disposition = c.last.reason === 'Reaction uniqueness could not be verified.' ?
                'unreadable sibling' : 'unverified';
            }
          }
          break;
        case 'review focus lost':
        case 'review focus returned':
          life.focusChanges = (life.focusChanges || 0)+1;
          life.lastFocus = e;
          break;
        case 'review animation detected':
          animation.onsets++;
          animation.outcome = 'pending';
          life.phase = 'suspension';
          windowState = {...context(),revision:e.revision,renewals:0,outcome:'pending'};
          if (retained.suspensions.length === limits.windows) {
            retained.suspensions.splice(1,1);
            missing.windowsOmitted++;
          }
          retained.suspensions.push(windowState);
          break;
        case 'review strip comparison':
          if (e.disposition === 'invalidate') {
            finding('strip',e.category,e.row,{chip:e.chip,rule:e.structure?.rule});
            if (r) r.invalidated = e.category;
          }
          if (e.disposition === 'exclude strip') {
            const reason = e.category === 'stabilization deadline' ? e.category : 'animation deadline';
            if (r?.recovery?.outcome === 'pending') {
              Object.assign(r.recovery,{outcome:'expired',endMs:e.ms,reason});
            }
            disposition(e.row,reason);
            finding('verification',reason,e.row,{hold:r?.hold});
          }
          if (r && e.structure) {
            r.firstMutation ??= e;
            r.lastMutation = e;
            if (e.structure.innerPresentation || e.structure.added.some(n => n.ownerClass || n.label)) {
              r.markerMutation = e;
            }
          }
          break;
        case 'review animation timeout':
          animation.excludedRows += e.rows;
          retained.animationTimeout = e;
          break;
        case 'review recovered': animation.recoveries++; break;
        case 'review invalidated':
        case 'scan cancelled':
          scopeEvidence.finish(e.stage,e.type === 'scan cancelled' ? 'cancelled' : 'invalidated',e.comparison || e.type);
          for (const entry of retained.headingLosses || []) {
            const result = entry.recovery ??= {monitored:false};
            const reason = e.comparison || e.type;
            if (result.decision === 'accepted') {
              result.monitored = false;
              result.invalidated ??= {ms:e.ms,reason};
            } else if (result.decision !== 'rejected') {
              Object.assign(result,{decision:'rejected',failure:reason,ms:e.ms});
            }
          }
          if (e.type === 'scan cancelled') {
            life.scan = 'cancelled';
            if (r?.position === 'requested') r.position = 'interrupted';
            missing.interrupted = true;
            retained.interruption = e;
            break;
          }
          duration('invalidated');
          for (const row of rows) {
            if (row.rowMonitored) row.rowMonitored = null;
            if (row.monitored) row.monitored = null;
          }
          for (const c of inventory) {
            const node = rControls.get(c.row)?.get(c.control)?.deref();
            if (!node?.isConnected) unbind(c,false);
            else if (c.monitored) c.monitored = null;
          }
          if (life.scan !== 'complete') life.scan = 'failed';
          else life.review = 'invalidated';
          retained.invalidation = e;
          if (e.state === 'scanning') {
            missing.interrupted = true;
            retained.interruption = e;
          }
          if (!report.stripFailure && retained.lastDecisive?.phase !== 'admission') finding(e.stage,e.comparison === 'verification invalidated' ? e.reason : e.comparison,e.row,
            {decision:e.reason});
          break;
        case 'review closed':
        case 'review superseded':
          retained.close = {...context(),state:e.state,suspended:!!windowState,revision:life.revision,
            reason:e.type,blocks:life.startBlocks};
          if (life.review === 'open' || life.review === 'suspended') life.review =
            windowState ? 'closed suspended' : e.type === 'review closed' ? 'closed' : 'superseded';
          duration('closed suspended');
          life.phase = 'closed';
          break;
        case 'command':
          if (e.command === 'start') life.startRequested = true;
          break;
        case 'start blocked':
          life.startBlocks = [e.reason];
          finding('admission',e.reason);
          break;
        case 'phase': life.phase = e.phase; life.review = 'execution'; break;
        case 'dispatch': life.dispatched = true; life.actionDispatched ||= e.outstanding; break;
        case 'execution failure': finding('execution',e.reason); break;
        case 'ended': life.phase = 'ended'; life.terminal = e.reason; break;
      }
    }
    // All handlers are write-only sinks. No callbacks, scopes or nodes are
    // stored in report data, even when a collection step throws.
    const handlers = {
      observe,comparison,failedVisit,review,event,duration,
      earlyPreparation(row,ready) {
        const item = retained.provisionalArtwork?.find(e => e.row === ref(row));
        if (item) {
          item.checked++;
          if (ready) item.prepared++;
        }
      },
      earlyArtwork(row,status,outcome,reason,visited,plan) {
        const entries = retained.provisionalArtwork ??= [];
        const id = ref(row);
        let item = entries.find(e => e.row === id);
        if (!item && entries.length < 8) {
          item = {row:id,strip:ref(status.strip),stage:status.stage,baseline:false,
            priorSample:status.priorSample,controls:status.chips.length,simplified:status.simplified,
            budgetMs:Math.round(status.deadline-status.start),checked:0,prepared:0};
          entries.push(item);
        }
        if (!item || item.outcome === 'invalidated') return;
        item[outcome+'Ms'] ??= elapsed();
        item.visitMs = status.visitBudget;
        if (visited != null) item.otherVisits = visited > status.otherVisits;
        if (outcome === 'verified') item.recognized = plan.filter(t => t.kind === 'reaction' && t.row === row).length;
        item.outcome = outcome;
        item.reason = reason;
      },
      initialAnimation(row,{stage,owner,start,deadline,since},outcome,reason,currentStage) {
        const now = performance.now();
        const item = {row:ref(row),stage,currentStage,owner,ms:elapsed(),outcome,reason,
          elapsedMs:Math.round(now-start),budgetMs:Math.round(deadline-start),
          separationMs:since == null ? null : Math.round(now-since)};
        const info = retained.initialAnimation ??= {first:item};
        info[outcome] ??= item;
        info.outcome = outcome;
        const r = rowFor(row);
        if (!r) return;
        const activity = r.initialAnimation ??= {onsets:0,recoveries:0};
        if (outcome === 'pending') {
          activity.onsets++;
          activity.latest = {pending:item};
        }
        if (outcome === 'verified') activity.recoveries++;
        if (activity.latest) activity.latest[outcome] ??= item;
      },
      headingWatch(candidates,nodes,bound,filter) {
        headings.watch(candidates,nodes,bound,filter);
        scopeEvidence.watch(candidates,bound);
      },
      scopeBatch:scopeEvidence.batch,scopeConflict:scopeEvidence.conflict,
      avatarWatch(image,selection,candidates) {
        (retained.handoff ??= {}).watch = {ms:elapsed(),available:!!image,selected:ref(image),
          selection,candidates:Math.min(candidates,65535)};
      },
      rootWrite:scopeEvidence.rootWrite,rootDecision:scopeEvidence.rootDecision,
      avatarWrite:scopeEvidence.avatarWrite,avatarDecision:scopeEvidence.avatarDecision,
      headingMutations:headings.mutations,headingCheck:headings.check,
      headingFinish(stage) {
        scopeEvidence.finish(stage,'watch ended','no regrouping rejection');
        headings.finish(stage);
      },
      preceding(candidate,writes,stage,issue,checks = {}) {
        if (!writes.length) return;
        const {host,head} = candidate;
        const entry = retained.headingLosses?.find(e => e.row === ref(host.row));
        if (!entry) return;
        const summary = entry.preceding ??= {deliveries:0};
        summary.deliveries++;
        if (summary.first && (!issue || summary.firstRejected) && (stage !== 'review' || summary.firstReview)) return;
        const live = candidate.successor || host, proof = candidate.proof || live.headingProof;
        const record = writes.find(r => r.attributeName !== 'style' || !candidate.paint?.has(r.target)) || writes[0];
        const {target,attributeName:name} = record;
        const tag = el => !el ? 'absent' : el.nodeType === Node.TEXT_NODE ? 'text' :
          tags.has(el.localName) ? el.localName : 'other';
        const ancestors = [];
        for (let el = target.parentElement; el && ancestors.length < 5; el = el.parentElement) {
          ancestors.push(tag(el));
          if (el === head) break;
        }
        const el = target instanceof Element ? target : target.parentElement;
        const removed = [...record.removedNodes];
        const touches = node => !!node && (node.contains(target) || removed.some(n => n.contains(node)));
        const area = removed.some(n => n.contains(head)) || target === head ? 'row' :
          target === live.authorWrapper ? 'wrapper' : touches(proof.avatar) ? 'avatar' :
          touches(candidate.headStamp) || el?.closest('time') ? 'timestamp' :
          removed.some(n => n.contains(proof.heading)) ? 'heading' : touches(live.header) ? 'username' :
          touches(proof.heading) ? 'heading' : el?.closest('[id^="message-content-"]') ? 'content' :
          el?.closest('[id^="message-reactions-"]') ? 'reaction' : 'other';
        const batch = writes.filter(r => r.target === target && r.type === record.type && r.attributeName === name);
        const repeated = batch.length > 1;
        const comparable = candidate.observedAttributes?.includes(name) &&
          target.isConnected && batch.every(r => r.attributeNamespace === null);
        const current = comparable && target.getAttribute(name);
        const reverted = !repeated ? 'absent' : !comparable ? 'unknown' :
          batch[0].oldValue === current && batch.some(r => r.oldValue !== current) ? 'observed' : 'not observed';
        const evidence = {stage,ms:elapsed(),type:record.type,tag:tag(target),ancestors,area,
          attribute:name ? d.attributeKind(name) : 'absent',kind:safeName(name) || 'absent',
          connected:target.isConnected,headConnected:head.isConnected,avatarConnected:proof.avatar.isConnected,
          headerConnected:live.header.isConnected,rowConnected:host.row.isConnected,stripConnected:candidate.strip?.isConnected ?? null,
          writes:writes.length,repeated,reverted,scope:checks.scope || 'untested',
          successor:checks.successor || 'untested',inventory:checks.inventory || 'untested',
          affected:!issue && checks.inventory === 'matched' ? 'no' :
            checks.inventory === 'conflicting' || checks.successor === 'conflicting' ||
            ['row','wrapper','heading','avatar','username','timestamp'].includes(area) ||
            ['row mutation','reaction mutation','group boundary mutation'].includes(issue) ? 'yes' : 'unknown',
          decision:issue ? 'rejected' : 'paint only',reason:issue || checks.paint,
          stabilization:issue ? 'rejected' : candidate.successor ? 'restarted' : 'preserved'};
        summary.first ??= evidence;
        if (issue) summary.firstRejected ??= evidence;
        if (stage === 'review') summary.firstReview ??= evidence;
      },
      regroup(candidate,bound,stage,status) {
        scopeEvidence.regroup(candidate,bound,stage,status);
        const {row} = candidate.host;
        const entry = retained.headingLosses?.find(e => e.row === ref(row));
        if (!entry) return;
        const result = entry.recovery ??= {monitored:false};
        if (status.decision === 'quarantined') result.quarantined = true;
        if (status.reason && !result.failure) {
          result.failure = status.reason;
          if (result.quarantined) {
            disposition(entry.row,status.reason);
            finding('heading',status.reason,entry.row);
          }
        }
        Object.assign(result,status,{ms:elapsed()});
      },
      viewport(stage,stable,samples,required,span) {
        (life.viewport ??= {})[stage] = {stable,samples,required,spanMs:Math.round(span)};
      },
      monitor(row,strip,chips) {
        const r = rowFor(row);
        if (!r) return;
        const markers = [];
        for (const c of chips.slice(0,8)) {
          markers.push({control:ref(c.control),owner:c.mine,
            innerClass:!!c.group.querySelector('[class^="reactionMe_"],[class*=" reactionMe_"]'),
            innerLabel:!!c.group.querySelector('[aria-label]:not([aria-pressed])')});
        }
        if (chips.length > 8) missing.structuralTruncations++;
        for (const chip of chips.slice(0,limits.controls)) {
          const c = byControl.get(ref(chip.control));
          if (c) c.monitorIdentity = c.identity;
        }
        r.markersAtBinding ??= markers;
        r.monitored = true;
        r.monitorStrip = ref(strip);
        r.effectAtBinding = chips.some(c => d.decorativeState(c.group).existingEffect);
        r.activeAtBinding = chips.some(c => !!d.animationObserved(c.group,[]));
      },
      expired(row,prior,reading,visit,deadline) {
        const since = prior?.since, now = performance.now();
        const usable = !reading.reasons.size && !!reading.verified.length && !!reading.boundStrip;
        comparison(row,{trigger:'timer',late:true,usable,comparisonRan:false,
          controls:reading.readings.size,verified:reading.verified.length,bound:!!reading.boundStrip,
          reasons:[...reading.reasons],requiredMs:50,priorUsable:since != null,
          separationMs:since == null ? null : Math.round(now-since),budgetMs:Math.round(deadline-visit.start),
          remainingMs:Math.round(deadline-now),reserveEligible:false,
          result:!usable ? [...reading.reasons][0] || 'no usable reading' :
            since == null ? 'late first sample' : now-since < 50 ? 'insufficient separation' : 'late second sample'});
      },
      sample(row,prior,reading,visit,now,matched,detail,source,trigger) {
        const {boundStrip,verified,readings,reasons} = reading;
        const late = !!visit && now >= visit.deadline;
        const usable = !reasons.size && !!verified.length && !!boundStrip;
        const separation = prior?.since == null ? null : now-prior.since;
        const reserveEligible = late && matched && now < visit.finishBy && trigger !== 'outside visit';
        const result = !usable ? [...reasons][0] || 'no usable reading' :
          trigger === 'outside visit' ? 'outside visit' :
          late && !reserveEligible ? 'deadline' : !matched ? 'new baseline' :
          separation < 50 ? 'insufficient separation' : 'matching pair';
        comparison(row,{...detail,trigger,source,usable,matched,late,result,comparisonRan:true,
          requiredMs:50,separationMs:separation === null ? null : Math.round(separation),
          previousVerified:prior?.chips.length,priorUsable:separation !== null,
          controls:readings.size,verified:verified.length,reasons:[...reasons],bound:!!boundStrip,
          originalStrip:prior?.chips[0] ? prior.chips[0].strip === boundStrip : undefined,
          budgetMs:visit && Math.round(visit.deadline-visit.start),
          remainingMs:visit && Math.round(visit.deadline-now),reserveEligible,
          reserveRemainingMs:visit?.finishBy ? Math.round(visit.finishBy-now) : undefined});
      },
      invalidateScope() { discordWiperDiagnostics.invalidate(); },
      scope(bound) {
        correlate = discordWiperDiagnostics.correlate(bound,report);
        missing.correlationUnavailable = report.correlation !== 'adjacent';
      },
      loaded(count) { life.initialLoaded = count; },
      finished(list) {
        life.finalLoaded = list.querySelectorAll(d.rows).length;
        report.loadedComplete = !missing.rowsOmitted && !missing.referenceExhausted &&
          !missing.collectionFailures && rows.every(r => r.documentRow);
      },
      row(node,data) {
        const r = rowFor(node);
        if (r) Object.assign(r,data);
      },
      host(host,bound) {
        const r = rowFor(host.row);
        if (r) {
          r.author = host.author === bound.operator ? 'own' : bound.peer && host.author === bound.peer ? 'peer' : 'other';
          r.documentRow = correlate?.([bound.operator,bound.guild,bound.channel,host.id].join('/'));
        }
      },
      chip(node,data) {
        const c = byControl.get(ref(node));
        if (c) Object.assign(c,data);
      },
      recognized(node,source,pending,persistent,held) {
        life.recognized++;
        const c = byControl.get(ref(node));
        if (c) Object.assign(c,{recognized:true,source,held,pending,persistent,
          holdReason:!held ? null : source !== 'initial' ? 'dynamic discovery' : persistent ?
            'persistent hold' : pending ? 'pending handoff' : 'binding changed',
          disposition:'recognized'});
      },
      binding(old,current,detached,scopedKey,excluded) {
        const control = ref(old?.control);
        const identity = correlate?.(scopedKey);
        const latest = byControl.get(control);
        const c = !identity ? null : latest?.identity === identity ? latest :
          unique(inventory.filter(item => item.control === control && item.identity === identity));
        if (c && old.control !== current?.control) {
          unbind(c,old.control.isConnected);
          if (current) c.replaced = true;
          if (detached) c.wasDetached = true;
          if (excluded) c.excluded = c.removedReason = 'initial control changed';
        }
        const next = byControl.get(ref(current?.control));
        if (next) Object.assign(next,{recognized:true,held:true,holdReason:'binding changed',rebound:true});
      },
      discard(row) {
        const r = byRow.get(ref(row));
        if (r) disposition(r.row,r.stabilizationFailure || 'selections discarded');
      },
      activity(row,c,indicator) {
        const r = rowFor(row);
        if (!r) return;
        const item = byControl.get(ref(c.control));
        const group = ref(c.group);
        if (group) r.pendingActivity = {group,indicator,control:ref(c.control)};
        if (item && item.group === group) {
          item.groupAnimation = true;
          if (indicator !== 'animation marker') item.ambiguousAnimation = true;
        }
        const state = {...context(),control:ref(c.control),group,indicator,variant:c.variant,
          ownership:item?.established?.ownership || 'unknown',selected:c.pressed === 'true',
          hovered:c.control.matches(':hover')};
        if (!r.animationObserved) animation.observations++;
        r.animationObserved = true;
        r.firstActivity ??= state;
        r.activity = state;
      },
      drift(strip,changed) {
        const r = rows.find(r => r.monitorStrip === ref(strip));
        if (r) r.countDrift = changed;
      },
      stabilizing(row,remaining,budgetMs) {
        const r = rowFor(row);
        if (!r) return;
        const ms = elapsed();
        r.recovery = {ms,suspension:animation.onsets,originalRemainingMs:Math.round(remaining),
          budgetMs,extended:remaining < budgetMs,
          firstMs:ms,matched:false,changed:false,outcome:'pending'};
      },
      resetPair(row,presentation,sample,remaining) {
        const r = rowFor(row);
        if (!r) return;
        revokePair(r);
        const recovery = r.recovery;
        if (recovery?.outcome !== 'pending') return;
        recovery.changed = true;
        recovery.firstMs = null;
        recovery.resetRemainingMs = Math.round(remaining);
        recovery.windowOpenAtReset = remaining > 0;
        recovery.resetMs = elapsed();
        if (presentation) {
          recovery.interruptedMs ??= recovery.resetMs;
          if (sample) Object.assign(recovery,{outcome:'interrupted',endMs:recovery.resetMs});
          r.lastInterruption = {...recovery,outcome:'interrupted'};
        }
      },
      verification(row,active,reading,status,now,until,sample) {
        const r = rowFor(row);
        if (!r) return;
        r.verification = {active,sample,complete:!reading.reasons.size,reasons:[...reading.reasons],
          controls:reading.readings.size,verified:reading.verified.length,matched:!!status?.verified,
          separationMs:status?.since == null ? null : Math.round(now-status.since),
          remainingMs:Math.round(until-now),requiredMs:50};
        const recovery = r.recovery;
        if (status?.recoveryUntil != null && recovery?.outcome === 'pending') {
          recovery.remainingMs = Math.round(status.recoveryUntil-now);
          if (sample && !active && status.since != null) {
            const ms = elapsed(), separationMs = r.verification.separationMs;
            if (now === status.since) recovery.firstMs = ms;
            else if (status.verified) {
              Object.assign(recovery,{secondMs:ms,separationMs,matched:true,outcome:'verified',endMs:ms});
            } else if (now < status.recoveryUntil) {
              recovery.shortPair = {ms,separationMs,originalRemainingMs:r.verification.remainingMs};
            }
          }
        }
        duration();
      },
      hold(row,reason,detail,prior) {
        const r = rowFor(row);
        if (!r) return;
        const {failure,...checks} = detail;
        const result = {ms:elapsed(),accepted:!reason,reason,...checks,rule:failure?.rule,
          attribute:failure?.attribute,attributeName:safeName(failure?.name),
          failed:failure && describeFailure(failure.node,prior)};
        if (!reason) {
          result.originalsUnchanged = result.groupsSafe = true;
          // A class removal can still signal activity through oldValue while
          // the live shape is already gone. Keep the preceding acceptance.
          r.lastAcceptedHold = result;
        }
        if (reason && !r.firstRejectedHold) r.firstRejectedHold = result;
        r.hold = result;
      },
      deadline(pending,held) {
        animation.timeouts++;
        retained.lastDeadline = {...context(),pending,held};
        if (windowState && held) {
          animation.renewals++;
          windowState.renewals++;
          windowState.lastRenewalMs = elapsed();
        }
        duration();
      },
      consent(cleared,disabled,blocked,ack,typed) {
        life.consent = {cleared,disabled,blocked,acknowledged:ack,confirmationComplete:typed};
        if (windowState && cleared) windowState.consentCleared = true;
      },
      outcomes(outcomes) {
        life.outcomes = {Confirmed:outcomes.messages+outcomes.reactions,
          Failed:outcomes.Failed,Skipped:outcomes.Skipped,Unknown:outcomes.Unknown};
      },
      outcome(outcome) { life.outcomes[outcome]++; }
    };
    return function record(name,...args) {
      try { handlers[name](...args); }
      catch { missing.collectionFailures++; }
    };
  }


  const safeNames = new Set(('class style id role aria-hidden aria-pressed aria-label aria-disabled aria-selected ' +
    'aria-checked aria-expanded aria-labelledby aria-describedby tabindex focusable viewBox preserveAspectRatio ' +
    'xmlns xmlns:xlink href xlink:href overflow fill-rule clip-rule transform width height d x y fill stroke ' +
    'opacity stroke-width clip-path mask filter disabled inert src srcset alt title contenteditable').split(' '));
  const paintTags = new Set([...tags,...'g circle rect image use ellipse line polygon polyline defs canvas foreignObject'.split(' ')]);
  const safeName = name => !name ? undefined : safeNames.has(name) ? name : 'other';
  globalThis.createDiscordWiperTrace = panel => {
    const start = performance.now();
    const refs = new WeakMap();
    let count = 0;
    const report = {schemaVersion:2, eventLimit:384, omitted:0,
      surfaceLimits:{roots:nodeLimit, mutationRecords:mutationLimit, changesPerDispatch:sampleLimit,
        descendants:8, idrefsPerAttribute:4}, surfaceChangesOmitted:0, events:[]};
    let watch;
    const d = globalThis.DiscordWiperDOM;
    const record = lifecycleRecorder(report,ref,start,d,decisiveNode);
    let surfaceCharacters = 0;
    function ref(el) {
      if (!el) return null;
      if (!refs.has(el) && count < 2048) refs.set(el, ++count);
      if (!refs.has(el)) report.completeness.referenceExhausted = true;
      return refs.get(el) || null;
    }
    function node(el) {
      if (!el) return null;
      return {ref:ref(el), tag:tags.has(el.localName) ? el.localName : 'other',
        role:roles.has(el.getAttribute('role')) ? el.getAttribute('role') : null,
        classes:stems.filter(stem => [...el.classList].some(name => name.startsWith(stem + '_'))), panel:el === panel};
    }
    function paintNode(node) {
      if (!node) return;
      const kind = node.nodeType === Node.TEXT_NODE ? (node.length > 128 ? 'long text' :
        /[^\t\n\f\r ]/.test(node.data) ? 'text' : 'whitespace') :
        node.nodeType === Node.COMMENT_NODE ? 'comment' : node instanceof Element ? 'element' : 'other';
      const result = {ref:ref(node),kind};
      if (kind === 'element') {
        result.element = node.matches('div,span') ? 'wrapper' : node.matches('svg') ? 'vector' :
          node.matches('g') ? 'group' : node.matches('path') ? 'path' : node.matches('canvas') ? 'canvas' :
          node.matches('circle,ellipse,line,polygon,polyline,rect') ? 'vector shape' :
          node.matches('use,image') ? 'vector reference' : node instanceof SVGElement ? 'other vector' :
          node.matches('img,video,picture') ? 'media' : node.matches('a') ? 'link' :
          node.matches('button,input,select,textarea,summary') ? 'control' : 'other';
      }
      return result;
    }
    function decisiveNode(node,prior) {
      if (!node) return;
      const parents = [];
      let parent = node.parentElement;
      while (parent && parents.length < 6) {
        parents.push(paintTags.has(parent.localName) ? parent.localName : 'other');
        parent = parent.parentElement;
      }
      const attributes = [];
      let other = 0;
      const count = node.attributes?.length || 0;
      for (let i=0; i<Math.min(count,16); i++) {
        const name = node.attributes[i].name;
        if (safeNames.has(name)) attributes.push(name);
        else other++;
      }
      if (other || (node instanceof Element && !paintTags.has(node.localName))) report.completeness.unsupported++;
      if (parent || count > 16) report.completeness.structuralTruncations++;
      return {...paintNode(node),tag:paintTags.has(node.localName) ? node.localName : 'other',
        parents,parentsTruncated:!!parent,attributes,other,attributesOmitted:Math.max(0,count-16),
        originalArtwork:prior.images.some(img => img.contains(node))};
    }
    function paintSample(nodes) {
      const sample = [];
      if (nodes.length > 3) report.completeness.structuralTruncations++;
      for (let i = 0; i < Math.min(3,nodes.length); i++) {
        const root = nodes[i];
        const summary = {...paintNode(root),visited:0,elements:0,depth:0};
        const walker = document.createTreeWalker(root);
        let node = root;
        while (node && summary.visited < 32) {
          summary.visited++;
          if (node instanceof Element) {
            summary.elements++;
            if (node.matches('svg')) summary.svg = true;
            if (node.matches('use')) summary.use = true;
            if (node.matches('image')) summary.image = true;
            if (node.matches('[aria-pressed]')) summary.controlMarker = true;
            if (d.reactionOwner(node)) summary.ownerClass = true;
            if (node.hasAttribute('aria-label')) summary.label = true;
            if (node.matches(d.layerSelector)) {
              if (node.getAttribute('aria-hidden') === 'true') summary.hiddenLayer = true;
              else summary.unmarkedLayer = true;
            }
          }
          let depth = 0;
          for (let p = node; p !== root; p = p.parentNode) depth++;
          summary.depth = Math.max(summary.depth,depth);
          node = walker.nextNode();
        }
        summary.truncated = !!node;
        if (node) report.completeness.structuralTruncations++;
        sample.push(summary);
      }
      return sample;
    }
    function artwork(record,prior,control,change) {
      const {target,addedNodes,removedNodes} = record;
      const index = prior.chips.findIndex(c => c.control === control);
      const relation = node => !node ? 'absent' : node === target ? 'self' :
        node.contains(target) ? 'descendant' : target.contains(node) ? 'ancestor' :
        node.parentElement && node.parentElement === target.parentElement ? 'sibling' : 'outside';
      // A control or placement conflict can preempt the paint comparison.
      // Bound that optional second look independently of the real decision.
      const budget = {left:64};
      const evaluated = !!change;
      change ??= d.artworkChange(record,prior,budget);
      const {layer,previous,formatting,source,root,node,rule,attribute,layerFailure,fragment,asset,pending,
        unmarked,shape} = change;
      let accepted = previous ? layer : target;
      let steps = 0;
      while (accepted && !prior.layers.has(accepted) && steps < 32) {
        accepted = accepted.parentElement;
        steps++;
      }
      const limited = !!accepted && !prior.layers.has(accepted);
      if (limited) accepted = null;
      return {
        evaluated,mutationType:record.type,attributeName:safeName(change.name || record.attributeName),
        attributeCategory:record.attributeName ? d.attributeKind(record.attributeName) : attribute,
        referenceKinds:{fragment:!!fragment,asset:!!asset,pending:!!pending,
          unsupported:attribute === 'external resource'},
        namespaced:!!record.attributeNamespace,reference:shape,temporaryRoot:change.temporaryRoot,
        markerBefore:record.attributeName === 'class' && record.oldValue !== null ?
          record.oldValue.split(/\s+/).some(d.animationClass) : undefined,
        ownershipBefore:record.attributeName === 'class' && record.oldValue !== null ?
          record.oldValue.split(/\s+/).some(name => name.startsWith('reactionMe_')) : undefined,
        ownerClass:target instanceof Element && d.reactionOwner(target),
        innerPresentation:change.innerOwner,groupSafe:change.groupSafe,layerSafe:change.layerSafe,
        groupRule:change.groupFailure?.rule,groupFailed:decisiveNode(change.groupFailure?.node,prior),
        layerDetail:decisiveNode(layerFailure?.node,prior),layerAttribute:safeName(layerFailure?.name),
        rootsOmitted:Math.max(0,addedNodes.length-3)+Math.max(0,removedNodes.length-3),
        targetNode:paintNode(target),control:relation(control),group:relation(prior.chips[index]?.group),
        artwork:relation(prior.images[index]),wrapper:relation(prior.wrappers[index]),strip:relation(prior.strip),
        layer:ref(layer),layerRelation:relation(layer),previous,formatting,
        nested:!!layer?.parentElement?.closest(d.layerSelector),
        verifiedLayer:!!previous,
        unmarkedLayer:!!unmarked || undefined,
        effect:!layer ? 'absent' : layer.parentElement?.closest(d.layerSelector) ? 'nested' : 'root',
        content:!rule ? (unmarked && (fragment || pending || asset) ? 'unmarked presentation reference' :
          fragment ? 'local fragment' : pending ? 'pending reference' :
          asset ? 'presentation reference' :
          previous ? 'presentation' : 'unverified presentation') :
          rule === 'interactive element' ? 'interactive' :
          rule === 'resource element' ? (attribute === 'external resource' ? 'external resource' :
            pending ? 'pending reference' : 'resource') :
          rule === 'ownership marker' || attribute === 'ownership' ? 'ownership' :
          rule === 'count marker' || attribute === 'count' || attribute === 'identity' ||
            attribute === 'selection' ? 'identity' :
          rule === 'unsupported attribute' && ['navigation','interaction','accessibility','resource'].includes(attribute) ?
            attribute : 'rejected presentation',
        referenceShape:rule && shape ? shape : undefined,
        acceptedLayer:ref(accepted),acceptedRelation:relation(accepted),ancestryLimited:limited,
        comparisonLimited:budget.left < 0,
        addedCount:Math.min(255,addedNodes.length),removedCount:Math.min(255,removedNodes.length),
        added:paintSample(addedNodes),removed:paintSample(removedNodes),
        rule,attribute,source,root:ref(root),failed:decisiveNode(node,prior),
        location:!rule ? undefined : source === 'enclosing layer' ? source : !root ? 'target' :
          node === root ? 'root' : 'descendant',
        layerRule:layerFailure?.rule,layerFailed:ref(layerFailure?.node),
        layerFailureInAddition:!!layerFailure?.node && source === 'added' && root.contains(layerFailure.node)
      };
    }
    function inspectionMutation(record,bound,peerImage) {
      const concerns = el => el.contains(record.target) || [...record.removedNodes].some(n => n.contains(el));
      const area = concerns(bound.self) ? 'account identity' : concerns(bound.nav) ? 'selected navigation' :
        concerns(bound.composer) ? 'writable composer' : 'other evidence';
      const name = record.attributeName;
      const attribute = !name ? undefined :
        ['href','src','srcset','id'].includes(name) ? 'identity or link' :
        ['aria-current','aria-selected','aria-pressed','aria-checked'].includes(name) ? 'selection' :
        ['contenteditable','aria-readonly','aria-disabled','disabled','inert'].includes(name) ? 'access' :
        ['class','style','hidden','aria-hidden'].includes(name) ? 'presentation' : 'other';
      const el = record.target;
      const attributeName = attribute && attribute !== 'other' ? name : undefined;
      const role = el.getAttribute?.('role');
      const navigation = el === bound.nav ? 'bound link' : el === peerImage ? 'bound peer image' :
        bound.nav.contains(el) ? 'other descendant' : concerns(bound.nav) ? 'link removed' : undefined;
      return {area,attribute,attributeName,category:record.type,target:ref(el),navigation,
        tag:tags.has(el.localName) ? el.localName : 'other',role:roles.has(role) ? role : null,
        namespaced:attributeName ? record.attributeNamespace !== null : undefined};
    }
    // A mutation target can be a neutral parent. Describe the original
    // monitored node and the subtree that actually contained it instead.
    function removal(removed,t,binding) {
      if (!removed.length) return;
      const anchors = [['row',t.row],['author row',t.authorRow],['header',t.header],
        ['wrapper',t.wrapper],['author wrapper',t.authorWrapper],['timestamp',t.stamp],
        ...(t.groupPath || []).map(row => ['group member',row]),
        ['reaction control',binding?.control],['reaction group',binding?.group],
        ['reaction strip',binding?.strip],['accessories',binding?.accessories]];
      for (const [anchorKind,anchor] of anchors) {
        if (!anchor) continue;
        const root = [...removed].find(node => node.contains(anchor));
        if (root) return {anchorKind,anchor:ref(anchor),removedRoot:ref(root),
          relationship:root === anchor ? 'direct' : 'ancestor',
          ...(anchorKind === 'header' ? {removedTag:tags.has(root.localName) ? root.localName : 'other',
            rowConnected:t.row.isConnected,headerConnected:anchor.isConnected,
            headerCandidate:!!t.authorRow.querySelector('[id^="message-username-"]')} : {})};
      }
    }
    function position(el, sample) {
      if (!el) return null;
      const r = sample?.rect || el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = sample ? sample.hit : document.elementFromPoint(x,y);
      const ancestry = [];
      for (let parent = el; parent && ancestry.length < 6; parent = parent.parentElement) ancestry.push(node(parent));
      const chain = [];
      for (let parent = hit; parent && chain.length < 5; parent = parent.parentElement) chain.push(node(parent));
      let scroller = el.parentElement;
      while (scroller && scroller.scrollHeight <= scroller.clientHeight) scroller = scroller.parentElement;
      return {ancestry, rect:[r.left,r.top,r.width,r.height].map(Math.round),
        point:[x,y].map(Math.round), viewport:[innerWidth,innerHeight], scroll:[Math.round(scrollX),Math.round(scrollY)],
        ancestorScroll:scroller ? [ref(scroller),Math.round(scroller.scrollTop),scroller.clientHeight,scroller.scrollHeight] : null,
        focus:node(document.activeElement), documentFocus:document.hasFocus(), hit:chain,
        containsHit:!!hit && el.contains(hit), panelHit:!!panel && hit === panel};
    }
    function scrollport(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {ref:ref(el),rect:[r.left,r.top,r.width,r.height].map(Math.round),
        client:[el.clientLeft,el.clientTop,el.clientWidth,el.clientHeight],
        scroll:[el.scrollLeft,el.scrollTop].map(Math.round)};
    }
    function event(type, collect) {
      // A missing observation must never turn into an execution failure.
      try {
        const details = collect?.() || {};
        let entry;
        try {
          entry = {ms:Math.round(performance.now()-start),type,visible:!document.hidden,
            focused:document.hasFocus(),...structuredClone(details)};
          if (type === 'action surfaces') {
            surfaceCharacters += JSON.stringify(entry).length;
            if (surfaceCharacters > report.limits.surfaceCharacters) {
              report.surfaceChangesOmitted++;
              return;
            }
          }
        } catch {
          report.completeness.serializationFailures++;
          report.omitted++;
          return;
        }
        record('event',entry);
        if (report.events.length === report.eventLimit) {
          report.events.splice(32,1);
          report.omitted++;
        }
        if (type === 'review strip comparison' && entry.disposition === 'invalidate') report.stripFailure = entry;
        if (type === 'review invalidated') report.failed = true;
        report.events.push(entry);
      } catch { report.omitted++; report.completeness.collectionFailures++; }
    }
    function element(el, target) {
      const result = {...node(el), connected:el.isConnected, parent:node(el.parentElement),
        visible:d.shown(el), enabled:d.enabled(el), attributes:{}, relationships:{}};
      const a = result.attributes;
      for (const name of fields) {
        const value = el.getAttribute(name);
        if (value === null) continue;
        if (name === 'role') a.role = result.role || 'redacted';
        else if (name === 'aria-label' || name === 'title') a[name] = uiLabel(value);
        else if (name === 'id') a.id = idShape(value);
        else a[name] = name.startsWith('aria-') && states.has(value) ? value : 'present';
      }
      if (el.hasAttribute('tabindex')) {
        const value = el.getAttribute('tabindex');
        a.tabindex = ['0','-1'].includes(value) ? value : 'present';
      }
      // Read only a short label candidate and discard its value unless it exactly
      // matches fixed UI vocabulary. Limit text traversal through preview markup.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let text = '', part;
      for (let i = 0; i < 8 && text.length <= 48 && (part = walker.nextNode()); i++) {
        text += part.data.slice(0,49-text.length);
        if (i === 7) part = walker.nextNode();
      }
      if (text) result.textLabel = part || text.length > 48 ? 'redacted' : uiLabel(text);
      for (const name of idrefs) {
        const value = el.getAttribute(name);
        if (value === null) continue;
        // Resolve IDs in memory. Export only report-local references and counts.
        if (value.length > 1024) {
          result.relationships[name] = {truncated:true};
          continue;
        }
        const tokens = value.trim().split(/\s+/).filter(Boolean);
        result.relationships[name] = {count:tokens.length, links:tokens.slice(0,4).map(token => {
          const matches = document.querySelectorAll('#' + CSS.escape(token));
          const targets = [];
          for (let i = 0; i < Math.min(3,matches.length); i++) targets.push(ref(matches[i]));
          return {shape:idShape(token), matches:matches.length, targets,
            reviewedRow:token === target.rowId};
        })};
      }
      return result;
    }
    function descendants(root, target) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      const prominent = [], other = [];
      let child;
      for (let i = 0; i < 60 && (child = walker.nextNode()); i++) {
        (child.matches(controls) ? prominent : other).push(child);
      }
      const sample = [...prominent.slice(0,6),...other.slice(0,2)];
      return {truncated:!!child || prominent.length + other.length > sample.length,
        nodes:sample.map(el => element(el,target))};
    }
    function surfaceSnapshot(active, moment, records) {
      const {phase, trigger, target} = active;
      event('action surfaces', () => {
        // Prefer changed roots. This also samples fresh markup with no recognized
        // role, class or name. The executor never consumes these candidates.
        const candidates = new Map();
        function add(el, source) {
          if (!el || el === panel || el.matches('html,body,head,script,style,link')) return;
          if (!candidates.has(el)) candidates.set(el,source);
        }
        for (const record of records.slice(0,mutationLimit)) {
          if (record.type === 'childList') {
            for (const [nodes, source] of [[record.addedNodes,'added'],[record.removedNodes,'removed']]) {
              for (let i = 0; i < Math.min(nodes.length, nodeLimit); i++) {
                const el = nodes[i];
                if (el.nodeType === Node.ELEMENT_NODE) {
                  add(el,source);
                  add(el.querySelector(surfaceHints),source);
                }
              }
            }
          }
          const el = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
          add(el?.closest(surfaceHints), 'changed surface');
          if (trigger !== el && !target.row.contains(el)) add(el,'changed element');
        }
        const hinted = document.querySelectorAll(surfaceHints);
        for (let i = 0; i < Math.min(hinted.length,32); i++) {
          if (d.shown(hinted[i])) add(hinted[i],'visible surface');
        }
        for (let i = 0; i < Math.min(hinted.length,nodeLimit); i++) add(hinted[i],'surface hint');
        const focus = document.activeElement;
        return {phase, moment, row:ref(target.row), rowConnected:target.row.isConnected,
          trigger:element(trigger,target), focus:node(focus), mutationRecords:records.length, hintCount:hinted.length,
          candidates:candidates.size, samples:[...candidates].slice(0,nodeLimit).map(([el,source]) => ({
            source, node:element(el,target), ...descendants(el,target)
          }))};
      });
    }
    function finishAction() {
      if (!watch) return;
      const active = watch;
      watch = null;
      try {
        const records = active.observer.takeRecords();
        active.observer.disconnect();
        surfaceSnapshot(active,'before leaving phase',records);
      } catch { report.omitted++; report.completeness.collectionFailures++; }
    }
    function watchAction(phase, trigger, target) {
      finishAction();
      try {
        const active = {phase:surfacePhase[phase],trigger,target,changes:0};
        active.observer = new MutationObserver(records => {
          if (active.changes++ < sampleLimit) surfaceSnapshot(active,'render change',records);
          else report.surfaceChangesOmitted++;
        });
        active.observer.observe(document.documentElement, {subtree:true,childList:true,attributes:true,characterData:true,
          attributeFilter:[...fields,...idrefs,'class','style','tabindex']});
        watch = active;
        surfaceSnapshot(active,'before dispatch',[]);
      } catch { report.omitted++; report.completeness.collectionFailures++; }
    }
    function afterDispatch() {
      if (!watch) return;
      try { surfaceSnapshot(watch,'after dispatch',watch.observer.takeRecords()); }
      catch { report.omitted++; report.completeness.collectionFailures++; }
    }
    return {record, event, ref, position, scrollport, inspectionMutation, removal, artwork, report, watchAction, afterDispatch, finishAction};
  };
})();
