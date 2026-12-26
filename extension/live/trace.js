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
  function retryComparison(current, previous) {
    if (!previous || current.correlation !== 'adjacent' ||
        current.documentScan !== previous.documentScan + 1) return {continuity:'unknown'};
    const delta = {};
    for (const key of ['loaded','recognized','reactions','held','admittedReactions']) {
      delta[key] = current.review && previous.review ? current.review[key]-previous.review[key] : null;
    }
    const rows = new Map(current.rows.filter(r => r.documentRow).map(r => [r.documentRow,r]));
    const chips = new Map(current.inventory.filter(c => c.identity).map(c => [c.identity,c]));
    const changes = [];
    for (const old of previous.inventory) {
      const row = rows.get(old.documentRow);
      const exact = old.identity && chips.get(old.identity);
      const sameControl = old.documentRow && old.documentControl && current.inventory.find(c =>
        c.documentRow === old.documentRow && c.documentControl === old.documentControl);
      const next = exact || sameControl;
      const presence = exact ? 'verified identity' : sameControl ? 'same control only' :
        row?.last?.reasons.length ? 'row unreadable' : row?.last ? 'not rediscovered' :
        row?.skipped || (old.documentRow && current.loadedComplete && !current.completeness.correlationExhausted ?
          'outside loaded scope' : 'unknown');
      changes.push({previous:old.control,current:next?.control ?? null,presence,
        verifiedBefore:old.verified,verifiedNow:next?.last.verified ?? null,
        bindingChanged:exact && old.documentControl && exact.documentControl ?
          old.documentControl !== exact.documentControl || old.documentStrip !== exact.documentStrip : null,
        reviewedBefore:old.reviewed,reviewedNow:next?.reviewed ?? null,
        excluded:next?.excluded || row?.exclusion || null,monitoredBefore:old.monitored,
        monitoredNow:row?.monitored ?? null,effectAtRetry:row?.initial?.effect ?? null,
        animationAgain:row?.animationObserved ?? null});
    }
    return {continuity:'verified scope',previousScan:previous.lifecycle.scan,
      previousReview:previous.lifecycle.review,delta,changes,
      monitoringChanged:changes.some(c => c.monitoredNow !== null && c.monitoredBefore !== c.monitoredNow),
      previouslyAffectedExcluded:changes.filter(c => c.monitoredBefore && c.excluded).length,
      present:changes.filter(c => c.presence === 'verified identity').length,
      becameUnreadable:changes.filter(c => c.verifiedBefore && c.verifiedNow === false).length,
      becameVerified:changes.filter(c => !c.verifiedBefore && c.verifiedNow).length,
      changedBindings:changes.filter(c => c.bindingChanged).length};
  }

  globalThis.summarizeWiperAttempt = (attempt, previous) => {
    const {lifecycle,review,retained,animation,completeness,inventory} = attempt;
    const holds = {};
    for (const c of inventory) if (c.held && c.reviewed && !c.excluded) {
      const why = c.holdReason || 'unknown';
      holds[why] = (holds[why] || 0) + 1;
    }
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
      monitoredRows:attempt.rows.filter(r => r.monitored).length,
      lostMonitoring:attempt.rows.filter(r => r.lostMonitoring).length,
      startBlocks:lifecycle.startBlocks,consent:lifecycle.consent,startRequested:lifecycle.startRequested,
      dispatched:lifecycle.dispatched,actionDispatched:lifecycle.actionDispatched,outcomes:lifecycle.outcomes,
      retry:retryComparison(attempt,previous),timelineOmitted:attempt.omitted,incomplete};
  };

  function lifecycleRecorder(report,ref,start,d,describeFailure) {
    const limits = report.limits = {rows:128,controls:128,findings:32,windows:12,comparisons:8,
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
    function observe(host,reading,stage) {
      const r = rowFor(host.row);
      if (!r) return;
      r.documentRow ??= correlate?.(host.reactionScope);
      const {verified,readings,reasons,boundStrip,simplified} = reading;
      for (const [id,weak] of rControls.get(r.row) || []) {
        const original = weak.deref();
        if (!original || !readings.has(original)) {
          const c = byControl.get(id);
          c.connected = !!original?.isConnected;
          c.bound = false;
          c.monitored = false;
          if (!c.connected) c.disposition = 'detached';
        }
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
      let visited = 0;
      for (const [node,chip] of readings) {
        if (visited++ >= limits.controls) {
          missing.controlsOmitted += readings.size-limits.controls;
          break;
        }
        const control = ref(node);
        if (!control || (!byControl.has(control) && inventory.length >= limits.controls)) {
          missing.controlsOmitted++;
          continue;
        }
        let item = byControl.get(control);
        if (!item) {
          item = {row:r.row,control,group:ref(chip.group),strip:ref(chip.strip || boundStrip),
            documentRow:r.documentRow,documentControl:correlate?.(node),documentStrip:correlate?.(chip.strip),
            first:stage,original:stage === 'initial',connected:node.isConnected,bound:!!chip.group,recognized:false,reviewed:false,held:false,admitted:false,monitored:false};
          inventory.push(item);
          byControl.set(control,item);
          if (!rControls.has(r.row)) rControls.set(r.row,new Map());
          rControls.get(r.row).set(control,new WeakRef(node));
        }
        const known = !chip.reason && !chip.blockedReason && verified.includes(chip);
        const why = chip.reason || chip.blockedReason;
        const status = {stage,ms:sample.ms,verified:known,identityEstablished:!!chip.emoji,
          variant:chip.variant || 'unknown',kind:chip.identityClass || 'unknown',
          selection:chip.pressed === 'true' ? 'selected' : chip.pressed === 'false' ? 'unselected' : 'unknown',
          ownership:known ? (chip.pressed === 'true' ? 'own' : 'peer') :
            [d.reactionReason.conflict,d.reactionReason.ownership].includes(why) ? 'ambiguous' : 'unknown',
          enabled:chip.enabled,counted:chip.countedLabel === true,reason:why,rule:chip.rule};
        item.connected = node.isConnected;
        item.bound = chip.group ? ref(chip.group) === item.group && ref(chip.strip || boundStrip) === item.strip : null;
        item.initial ??= status;
        item.last = status;
        if (known) item.established = status;
        item.verified ||= known;
        if (known && host.reactionScope) {
          const id = correlate?.(host.reactionScope + '/' + chip.emoji + '/' + chip.variant);
          if (item.identity && id !== item.identity) item.identityChanged = true;
          item.identity = id;
        }
        if (!item.recognized) item.disposition = why || (!chip.enabled ? 'disabled' :
          chip.pressed !== 'true' ? 'unselected' : 'verified candidate');
      }
      if (sample.reasons.length && !r.firstIncomplete) {
        r.firstIncomplete = sample;
        finding(stage,sample.reasons[0],r.row,{sample},false);
      }
    }
    function disposition(row,reason) {
      const r = byRow.get(row);
      if (r) {
        if (r.monitored) r.lostMonitoring = reason;
        r.exclusion = reason;
        r.monitored = false;
      }
      for (const c of inventory) if (c.row === row) {
        c.monitored = false;
        c.excluded = reason;
        c.admitted = false;
        c.disposition = c.recognized ? 'recognized then excluded' : 'excluded';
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
      disposition(r.row,cause);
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
        animation.outcome = windowState.outcome = outcome;
        windowState = null;
      }
    }
    function review(counts,plan,targets,bindings,strips,proven) {
      life.scan = 'complete';
      life.phase = counts.suspended ? 'suspension' : 'review';
      life.review = counts.suspended ? 'suspended' : 'open';
      life.revision = counts.revision;
      const blocks = [];
      if (counts.suspended) blocks.push('animation');
      if (!counts.admitted) blocks.push('zero admitted');
      if (counts.admitted !== 1 && targets.some(t => !t.held && !proven.has(t.capability))) blocks.push('single-target gate');
      life.startBlocks = blocks;
      const indexed = new Map();
      for (const c of inventory) {
        if (c.identity) indexed.set(c.identity,c);
        c.monitored = !!byRow.get(c.row)?.monitored && c.connected !== false && c.bound !== false;
        if (c.reviewed) c.admitted = false;
      }
      for (const [i,t] of plan.entries()) {
        if (t.kind !== 'reaction') continue;
        const binding = bindings.get(t);
        const c = byControl.get(ref(binding?.control)) || indexed.get(correlate?.(t.scopedKey));
        if (!c) continue;
        const target = targets[i];
        Object.assign(c,{reviewed:true,held:target.held,admitted:!target.held,
          monitored:!!strips.get(t.row)?.strip,hit:target.controlState,requiresProof:!proven.has(t.capability),
          disposition:target.held ? 'recognition only' : 'admitted'});
        if (c.held) c.holdReason ??= 'binding changed';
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
            for (const c of inventory) if (c.row === e.row && !c.recognized) {
              c.excluded ??= c.last.reason || e.reason;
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
            disposition(e.row,'animation deadline');
            finding('verification','animation deadline',e.row,{hold:r?.hold});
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
          duration('invalidated');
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
        case 'scan cancelled':
          life.scan = 'cancelled';
          if (r?.position === 'requested') r.position = 'interrupted';
          missing.interrupted = true;
          retained.interruption = e;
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
        if (r) r.documentRow = correlate?.([bound.operator,bound.guild,bound.channel,host.id].join('/'));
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
      binding(old,current,detached) {
        const c = byControl.get(ref(old?.control));
        if (c) Object.assign(c,{connected:old.control.isConnected,bound:!detached && old.control === current?.control,
          disposition:detached || !old.control.isConnected ? 'detached' : 'replaced',monitored:false});
        const next = byControl.get(ref(current?.control));
        if (next) Object.assign(next,{recognized:true,held:true,holdReason:'binding changed',rebound:true});
      },
      removed(row,reason) { disposition(ref(row),reason); },
      activity(row,c,indicator) {
        const r = rowFor(row);
        if (!r) return;
        const item = byControl.get(ref(c.control));
        if (item) item.animationObserved = true;
        const state = {...context(),control:ref(c.control),indicator,variant:c.variant,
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
      verification(row,active,reading,status,now,until,sample) {
        const r = rowFor(row);
        if (!r) return;
        r.verification = {active,sample,complete:!reading.reasons.size,reasons:[...reading.reasons],
          controls:reading.readings.size,verified:reading.verified.length,matched:!!status?.verified,
          separationMs:status?.since == null ? null : Math.round(now-status.since),
          remainingMs:Math.round(until-now),requiredMs:50};
        duration();
      },
      hold(row,reason,detail,prior) {
        const r = rowFor(row);
        if (!r) return;
        const {failure,...checks} = detail;
        const result = {accepted:!reason,reason,...checks,rule:failure?.rule,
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
