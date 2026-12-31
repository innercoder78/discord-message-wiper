(() => {
  'use strict';
  if (globalThis.createDiscordWiperSession) return;
  const d = globalThis.DiscordWiperDOM;
  // Keep unresolved actions for this tab document, across in-page reviews.
  const unresolved = new Map();
  // A rescan or panel reopen in the same document cannot promote a known
  // dynamic target to the experimental exact-control execution path.
  const heldIdentities = new Set();
  // A handoff can end before the observer receives a promotion, or in
  // the same delivery as conflicting evidence. Remember only the scoped
  // message until a complete reading can supply exact reaction identities.
  const pendingHandoffs = new Set();
  let attemptId = 0;
  let documentScan = 0;
  let active;
  globalThis.discordWiperActionInProgress = () => active?.isBusy() === true;
  // Called only inside the extension's isolated world. The page has no message or event command bridge.
  globalThis.createDiscordWiperSession = (render, unmount, panelHost, uncover) => {
    if (active) return null;
    const signal = new AbortController();
    let bound, filter, plan = [], queue = [], index = 0, revision = 0;
    let state = 'settings', phase, timer, deadline, remaining, opener, menu, dialog, outstanding;
    let observation, reviewSummary;
    const reviewStrips = new Map();
    const recovered = new Set();
    const presentationMs = 1000, sampleMs = 50;
    // One shortened turn at a presentation deadline, one full turn and
    // one turn of scheduling slack. Mutations can reset the pair only.
    const recoveryMs = 3 * sampleMs;
    let suspension, animationBudget;
    const bindings = new Map();
    const held = t => t.kind === 'reaction' && heldIdentities.has(t.scopedKey);

    let results = [], existingSurfaces, previousReceipts, reactionAttempt, dialogId;
    // One bounded record per target. Only fixed vocabulary, counts and booleans
    // enter the retained report. Never keep elements, target keys or exceptions.
    let evidence, trace, report, revealAfter, traceFinished;
    function log(type, collect) { if (!traceFinished) trace?.event(type,collect); }
    let lastFocus, focusChanges;
    // Only the fresh document reading gates positioning and preparation. The history below
    // describes observation order, not what triggered a mutation.
    function sampleFocus() {
      const focused = document.hasFocus();
      if (focused !== lastFocus) {
        lastFocus = focused;
        focusChanges++;
        log('document focus changed', () => ({documentFocus:focused,focusChanges,stage:observation?.stage,
          pinned:!!observation?.trial?.pin}));
      }
      return focused;
    }
    function clearPanel(el) {
      if (!uncover || !el) return false;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width/2, y = r.top + r.height/2;
      if (document.elementFromPoint(x,y) !== panelHost) return false;
      log('panel covers point', () => trace.position(el));
      uncover(x,y);
      log('panel reposition checked', () => trace.position(el));
      return true;
    }
    function moreState(host) {
      const result = d.inspectMore(host);
      log('More candidates', () => ({counts:result.counts, candidates:result.matches.slice(0,6).map(el => ({
        owned:result.owned.includes(el), state:d.clickability(el), ...trace.position(el)
      }))}));
      return result;
    }
    function retainFailure(reason) {
      if (!evidence) return;
      log('execution failure', () => ({phase, reason, outcome:outstanding ? 'Unknown' : 'Failed', evidence}));
      if (report) report.lastExecutionFailure = {...evidence, phase, reason, outcome:outstanding ? 'Unknown' : 'Failed'};
      evidence = null;
    }
    const safeReason = error => error instanceof d.EvidenceError ? error.message : 'An execution check failed.';
    const proven = new Set();
    function post(message) {
      if (signal.signal.aborted) return;
      const path = location.pathname;
      const pending = [...unresolved.values()].filter(t => path === t.path || path.startsWith(t.path + '/'));
      render({...message, documentScan, recording:!!report, unresolved:pending.map(({attempt,key,rowId}) => ({attempt,key,rowId}))});
    }
    function update(note) {
      const outcomes = {messages:0, reactions:0, Failed:0, Skipped:0, Unknown:0};
      results.forEach(({outcome},i) => {
        if (outcome === 'Confirmed') outcomes[queue[i].kind === 'message' ? 'messages' : 'reactions']++;
        else outcomes[outcome]++;
      });
      trace?.record('outcomes',outcomes);
      post({state, note, outcomes, revision, index, total: queue.length, results: [...results],
        canSkip: state === 'paused' && phase === 'ready', proven: [...proven]});
    }
    function markUnknown() {
      if (!outstanding) return;
      log('unresolved action', () => ({outcome:'Unknown', row:trace.ref(queue[index].row)}));
      unresolved.set(outstanding.rowId,outstanding);
      proven.delete(queue[index].capability);
      trace?.record('outcome','Unknown');
      results.push({key:outstanding.key, outcome:'Unknown'});
      outstanding = null;
    }
    // The same observer keeps its document-wide registration throughout.
    // Preparation compares the selected link independently of discovery.
    function stopNavigationComparison() {
      if (observation?.waitingNav) {
        observer.observe(observation.waitingNav,{attributes:true,attributeFilter:[]});
        observation.waitingNav = null;
      }
    }
    function finishObservation(stage = 'interrupted') {
      stopAvatarWatch();
      clearTimeout(observation?.artworkTimer);
      for (const [host,status] of observation?.early || []) {
        trace?.record('earlyArtwork',host.row,status,'invalidated','observation interrupted');
        observer.observe(status.strip,{attributes:true,attributeFilter:[]});
      }
      for (const [row,status] of observation?.checking || []) {
        trace?.record('initialAnimation',row,status,'invalidated','verification interrupted',
          observation.finish ? 'finalization' : observation.stage);
      }
      for (const {strip} of observation?.artwork.values() || []) {
        observer.observe(strip,{attributes:true,attributeFilter:[]});
      }
      if (observation) trace?.record('headingFinish',stage);
      for (const candidate of observation?.quarantine || []) stopPreceding(candidate);
      stopNavigationComparison();
      observation?.trial?.pin?.close();
      observation = null;
    }
    function end(note) {
      releaseReview();
      finishObservation();
      reactionAttempt?.close();
      reactionAttempt = null;
      clearTimeout(timer);
      trace?.finishAction();
      markUnknown();
      state = 'ended';
      log('ended', () => ({reason:note, settled:results.length, remaining:queue.length-results.length}));
      traceFinished = true;
      update(note);
    }
    function expire(note, reason = 'verification invalidated', comparison, row) {
      const trial = observation?.trial;
      if (trial) preparationEvent('reaction preparation checked',trial.target,trial.binding?.control,
        {ready:false,reason,invalidation:trial.invalidation || note,
          pinned:!!trial.pin});
      log('review invalidated', () => ({state,reason:note,comparison:comparison || reason,
        row:trace.ref(row || trial?.target.row),stage:observation?.stage || state,documentFocus:document.hasFocus(),
        pinned:!!trial?.pin,historyScroll:bound && trace.scrollport(historyScroller())}));
      retainFailure(note);
      proven.clear();
      bound = null;
      plan = [];
      end(note);
    }
    function expireError(error) {
      const failure = error instanceof d.EvidenceError ? error : null;
      expire(safeReason(error),undefined,failure?.comparison || 'unknown comparison',failure?.row);
    }
    // Provisional selections share the evidence guards and cancellation
    // accounting, but never participate in preparation or execution.
    function watchedTargets() {
      return observation?.provisional.size ? [...plan,...observation.provisional.keys()] : plan;
    }
    function evidenceFor(t) {
      return observation?.provisional.has(t) ? observation.provisional : bindings;
    }
    function close() {
      if (signal.signal.aborted) return;
      releaseReview();
      clearTimeout(timer);
      const previousState = state;
      if (observation) log('scan cancelled', () => ({stage:observation.stage,waitingForFocus:!!observation.focusDeadline,
        held:watchedTargets().filter(held).length,
        row:trace.ref(observation.trial?.target.row),chip:trace.ref(observation.trial?.binding?.control),
        pinned:!!observation.trial?.pin}));
      finishObservation();
      trace?.finishAction();
      if (outstanding) retainFailure('Review closed during an outstanding action.');
      markUnknown();
      if (traceFinished) trace?.record('event',{type:'review closed',state:previousState});
      log('review closed', () => ({state:previousState,phase,settled:results.length}));
      traceFinished = true;
      state = 'ended';
      observer.disconnect();
      reactionAttempt?.close();
      reactionAttempt = null;
      signal.abort();
      if (active?.close === close) active = null;
      unmount();
    }
    const isBusy = () => ['scanning','running','paused'].includes(state);
    active = {close, isBusy};
    // Each next oldValue is the intervening result of the previous write.
    // Only the last write needs a live read. Keep null distinct from "" and
    // never return values or retain a mutation record beyond this delivery.
    function compareWrites(batch) {
      const {target,attributeName} = batch[0];
      if (!target.isConnected || batch.some(r => r.attributeNamespace !== null ||
          (r.oldValue !== null && typeof r.oldValue !== 'string'))) return 'unknown';
      const current = target.getAttributeNS(null,attributeName);
      if (current !== target.getAttribute(attributeName)) return 'unknown';
      if (batch.some(r => r.oldValue !== current)) {
        return batch[0].oldValue === current ? 'reverted' : 'changed';
      }
      return current === null ? 'unknown' : 'unchanged';
    }
    function navigationWrites(records,trial) {
      const {nav,peer} = bound;
      const image = observation.peerImage;
      // selectedLinks can also use a marker on an ancestor. A simultaneous
      // write there leaves selection uncertain even if it was reversed.
      const selectionWrite = records.some(r => r.type === 'attributes' && r.target.contains(nav) &&
        ['aria-current','aria-selected','class'].includes(r.attributeName));
      const comparisons = new Map();
      for (const [target,name] of [[nav,'href'],[nav,'id'],[image,'src'],[image,'srcset'],[image,'id']]) {
        if (!target) continue;
        const batch = records.filter(r => r.type === 'attributes' && r.target === target && r.attributeName === name);
        if (!batch.length) continue;
        const comparison = compareWrites(batch);
        const redundant = comparison === 'unchanged' && name !== 'id' && !selectionWrite && !!trial.binding &&
          nav.contains(target) && d.shown(target) && (target === nav || d.account(target) === peer);
        const result = {comparison,writes:batch.length,redundant,first:batch[0]};
        for (const record of batch) comparisons.set(record,result);
      }
      return comparisons;
    }
    // Handoff evidence is narrower than ordinary account identification.
    // A second visible account source cannot choose the anchor by DOM order.
    const navigationLimit = 8;
    function markers(el) {
      return {emptyAlt:el.getAttribute('alt') === '',hidden:el.getAttribute('aria-hidden') === 'true',
        presentational:el.matches('[role="presentation"],[role="none"]') && !el.hasAttribute('aria-hidden'),
        unnamed:!el.matches('[aria-label],[aria-labelledby],[title],[aria-controls],[aria-haspopup],[aria-describedby]'),
        passive:getComputedStyle(el).pointerEvents === 'none'};
    }
    const decorative = ({emptyAlt,hidden,unnamed,passive}) => emptyAlt && hidden && unnamed && passive;
    function resourceFacts(src) {
      if (!src || !URL.canParse(src,location.href)) return {scheme:'unknown',origin:'unknown'};
      const url = new URL(src,location.href);
      const origin = url.origin === location.origin ? 'page' : url.origin === 'https://cdn.discordapp.com' ?
        'cdn' : url.origin === 'https://media.discordapp.net' ? 'media' : 'external';
      const accountPath = /^\/(?:avatars|users|guilds)\//i.test(url.pathname);
      const family = accountPath ? 'account path' : url.pathname.startsWith('/avatar-decoration-presets/') ?
        'preset' : url.pathname.startsWith('/assets/') ? 'asset' : 'unknown';
      return {scheme:url.protocol === 'https:' ? 'https' : 'other',origin,family,accountPath,
        canonical:!!(d.avatarResource(src) || d.presentationResource(src))};
    }
    const interactive = 'a,button,input,select,textarea,summary,iframe,object,embed,[tabindex],[contenteditable],' +
      '[onclick],[onpointerdown],[onmousedown],[usemap],[ismap],[role]:not([role="img"],[role="none"],[role="presentation"])';
    function sameAvatar(a,b) {
      return !!a && !!b && a.id === bound.peer && b.id === bound.peer && a.origin === b.origin &&
        a.key === b.key && (a.format === b.format || a.animated);
    }
    function imageEvidence(node,image,anchor) {
      const before = node.getAttribute('src');
      const avatar = d.avatarResource(before);
      const preset = d.decorationResource(before);
      const visible = d.shown(node);
      const flags = markers(node);
      const marked = decorative(flags);
      const resource = d.presentationResource(before);
      const sibling = !!image && node !== image && image.parentElement === node.parentElement;
      const subordinate = sibling && !!anchor && anchor.id === bound.peer && !d.account(node) &&
        flags.emptyAlt && flags.unnamed && flags.passive && (flags.hidden || flags.presentational);
      const role = !(node instanceof HTMLImageElement) ? 'unsupported' :
        !visible ? 'hidden' : node === image && avatar ? 'anchor' :
        avatar && avatar.id !== bound.peer ? 'competing account' :
        marked && sameAvatar(anchor,avatar) ? 'rendition' : marked && preset ? 'decoration' :
        avatar ? 'ambiguous avatar' : resource && subordinate ? 'presentation' :
        resource ? 'missing presentation evidence' : 'unsupported';
      const control = node.closest(interactive);
      return {node,before,parent:node.parentElement,avatar,preset,role,visible,marked,flags,resource,sibling,
        interactive:!!control && control !== bound.nav,svg:!!node.closest('svg'),foreignObject:!!node.closest('foreignObject')};
    }
    function watchAvatar(pass) {
      const candidate = pass.headings.find(c => c.nestedTime);
      if (!candidate) return;
      const images = d.all(bound.nav,'img,image');
      const overflow = images.length > navigationLimit;
      const image = overflow ? null : pass.peerImage || d.single(images.filter(el =>
        el instanceof HTMLImageElement && d.shown(el) && d.account(el) === bound.peer && !decorative(markers(el))));
      const selected = overflow ? 'inventory limit' : image ? 'visible peer' : images.length > 1 ? 'multiple candidates' :
        !images.length ? 'no image' : !d.shown(images[0]) ? 'hidden image' : 'no visible peer image';
      trace?.record('avatarWatch',image || null,selected,images.length);
      const anchor = image && d.avatarResource(image.getAttribute('src'));
      const inventory = overflow ? [] : images.map(el => imageEvidence(el,image,anchor));
      const watch = pass.avatarWatch = {image,inventory,overflow,
        navigation:bound.nav.closest('nav,[role="navigation"]'),headers:candidate.scope.slice(3)};
      for (const {node} of inventory) {
        observer.observe(node,{attributes:true,attributeOldValue:true,attributeFilter:['src']});
      }
      if (!image || overflow) return;
      watch.initial = avatarChecks(watch);
      observeIdentities(true);
      watch.root = rootBaseline(pass,watch);
    }
    function stopAvatarWatch() {
      const watch = observation?.avatarWatch;
      if (!watch) return;
      observeIdentities(false);
      for (const {node} of watch.inventory) observer.observe(node,{attributes:true,attributeFilter:[]});
      observation.avatarWatch = null;
    }
    function avatarChecks({image,inventory,headers,navigation,changed,after}) {
      const {nav,peer,composer,main,list,operator} = bound;
      const regions = d.headerRegions(main,list);
      const selected = d.visible(navigation,'a[href^="/channels/"]').filter(link =>
        link.closest('[aria-current="page"],[aria-selected="true"],[class*="modeSelected_"],[class*="selected_"]'));
      const images = d.all(nav,'img,image');
      const checks = {
        node:inventory.every(({node,parent}) => node.isConnected && node.parentElement === parent && nav.contains(node)),
        unique:images.length === inventory.length && inventory.every(({node},i) => images[i] === node),
        interactive:!!nav.querySelector(interactive),
        responsive:!!nav.querySelector('picture,source,[srcset],[sizes]'),
        unsupported:inventory.find(item => !['anchor','rendition','decoration','presentation'].includes(item.role))?.role,
        sources:inventory.every(({node,before,flags,role}) => {
          const current = markers(node);
          return node.getAttribute('src') === (node === changed ? after : before) && d.enabled(node) &&
            Object.keys(flags).every(key => current[key] === flags[key]) &&
            (role !== 'presentation' || !d.account(node));
        }),
        ready:inventory.every(({node}) => node.complete && node.naturalWidth > 0 && node.currentSrc === node.src),
        destination:nav.getAttribute('href') === '/channels/@me/' + bound.channel && location.href === bound.url,
        selected:d.single(selected) === nav && d.single(d.selectedLinks(bound.guild,bound.channel,main)) === nav,
        header:headers.length === regions.length && headers.every(el => regions.includes(el)),
        access:d.enabled(composer) && d.single(d.writableComposers(main)) === composer &&
          !composer.closest('[aria-readonly="true"],[readonly],[disabled],[aria-hidden="true"]'),
        visible:d.enabled(nav) && d.enabled(image) && d.enabled(bound.self) && !d.visible(document,d.surfaces).length,
        peer:d.account(image) === peer,account:false,scope:false
      };
      try {
        const current = d.currentAccount();
        checks.account = current.operator === operator && current.self === bound.self && current.panel === bound.panel;
        checks.scope = d.sameScope(bound,d.scope('one-to-one'));
      } catch (error) {
        if (!(error instanceof d.EvidenceError)) throw error;
      }
      return checks;
    }
    function avatarFailure(c) {
      if (!c.node || !c.unique) return 'ambiguous navigation image';
      if (c.responsive) return 'responsive image';
      if (c.interactive) return 'interactive navigation descendant';
      if (c.unsupported) return c.unsupported;
      if (!c.sources) return 'source or presentation changed';
      if (!c.destination || !c.selected) return 'navigation changed';
      if (!c.account) return 'operator unavailable or changed';
      if (!c.access) return 'access changed';
      if (!c.peer) return 'peer unavailable or changed';
      if (!c.header || !c.visible || !c.scope) return 'protected scope unavailable';
    }
    function avatarDecision(watch,checks,reason,final = false) {
      if (!reason && !checks.ready) {
        if (watch.changed.complete) reason = 'broken or mismatched image';
        else if (final) reason = 'image unresolved at handoff';
      }
      watch.decision = reason ? 'rejected' : checks.ready ? 'accepted' : 'pending';
      const success = watch.presentation ? 'same presentation asset' :
        watch.decoration ? 'same decorative preset' : 'same peer rendition';
      trace?.record('avatarDecision',watch.decision,reason || (checks.ready ? success : 'awaiting image'),checks);
      return !reason;
    }
    function handoffWrite(records) {
      const watch = observation.avatarWatch;
      if (!watch) return;
      const {inventory,image,initial} = watch;
      const writes = records.filter(r => r.attributeName === 'src' &&
        (inventory.some(item => item.node === r.target) || bound.nav.contains(r.target) ||
        records.some(removal => bound.nav.contains(removal.target) &&
          [...removal.removedNodes].some(node => node.contains(r.target)))));
      if (records.some(r => competingNavigation(watch,r))) watch.competing = true;
      if (!writes.length) return;
      const [r] = writes, target = r.target;
      const item = inventory.find(entry => entry.node === target);
      const after = target.getAttribute('src');
      const prior = item?.avatar, next = d.avatarResource(after);
      const preset = d.decorationResource(after);
      const resource = d.presentationResource(after);
      const original = resourceFacts(item?.before), current = resourceFacts(after);
      const presentation = item?.role === 'presentation';
      const history = writes.every(write => write.attributeNamespace === null && typeof write.oldValue === 'string');
      const baseline = !!item && r.oldValue === item.before;
      const samePeer = prior && next ? prior.id === bound.peer && next.id === bound.peer : null;
      const sameAsset = presentation && resource ? resource === item.resource : prior && next ? sameAvatar(prior,next) :
        item?.preset && preset ? item.preset.key === preset.key : null;
      const repeated = !!watch.decision || writes.length > 1;
      const responsive = records.some(record => bound.nav.contains(record.target) &&
        ['srcset','sizes'].includes(record.attributeName));
      trace?.record('avatarWrite',records,r,{history,baseline,monitored:!!image,matched:target === image,
        inventory:!!item,visible:item?.visible,decorative:item?.marked,role:item?.role || 'outside inventory',
        markers:item?.flags,sibling:item?.sibling,original,requested:current,
        identityAnchor:target === image,identitySource:!!prior || !!item && !!d.account(target),
        sameOrigin:original.origin === 'external' || original.origin === 'unknown' ? null : original.origin === current.origin,
        interactive:item?.interactive,identityBearing:!!prior,inLink:bound.nav.contains(target),
        svg:item?.svg,foreignObject:item?.foreignObject,repeated,initial,
        prior:!!prior,current:!!next,samePeer,sameAsset,priorFormat:prior?.format,currentFormat:next?.format,
        animated:next?.animated ?? null,responsive,reversal:history ? repeated && after === item?.before &&
          (watch.after !== undefined || writes.some(write => write.target === target && write.oldValue !== after)) : null});
      const unavailable = watch.overflow ? 'inventory limit' : !image ? 'no unique monitored image' :
        !item || !item.visible ? 'unmonitored navigation image' : null;
      if (unavailable) {
        watch.decision = 'rejected';
        trace?.record('avatarDecision','rejected',unavailable);
        return;
      }
      // Compare against the original inventory with just this proposed source.
      // Never move the baseline, even for a second write on a different node.
      const checks = avatarChecks({...watch,changed:target,after});
      const unsupported = target === image ? 'unsupported resource' :
        [original,current].some(f => f.scheme !== 'https') ? 'unsafe or unknown scheme' :
        [original,current].some(f => f.origin === 'external') ? 'untrusted resource origin' :
        original.accountPath || current.accountPath ? 'unresolved account path' :
        item.role === 'missing presentation evidence' ? item.role : 'unverified asset family or parameters';
      const reason = repeated ? 'repeated source' : !history || !baseline ? 'missing source history' :
        responsive ? 'responsive image' : next && next.id !== bound.peer ? 'different peer' :
        sameAsset === null ? unsupported :
        samePeer === false ? 'different peer' : !sameAsset ? 'different resource' :
        item.before === after ? 'unchanged write' : !initial.ready ? 'original image not ready' :
        avatarFailure(initial) || avatarFailure(checks) || (watch.competing ? 'competing navigation' :
          inventory.length > 1 && !watch.root ? 'original evidence unavailable' : null);
      if (!reason) Object.assign(watch,{changed:target,after,decoration:!!item.preset,presentation});
      if (avatarDecision(watch,checks,reason)) return r;
    }
    // An additive class write is only a candidate for verification. Preserve
    // the original nodes and rendered interaction state before focus returns.
    function rootBaseline(pass,watch) {
      const {main,list,composer,self,nav,panel} = bound;
      const {primary,toggles} = d.dmHeaderEvidence(main,watch.headers);
      const scroller = historyScroller();
      const roots = new Set([main,list,panel,scroller,primary,...watch.headers,nav,composer,self,...toggles,
        ...watch.inventory.map(item => item.node),...d.all(self,'img,a[href]')]);
      const strips = new Map();
      for (const host of pass.hosts) {
        for (const el of [host.row,host.wrapper,host.header,host.stamp,host.authorRow]) roots.add(el);
        if (!host.reactionScope) continue;
        const reading = d.reactions(host);
        if (reading.boundStrip) roots.add(reading.boundStrip);
        else if (reading.groups.length || reading.reasons.size) return;
        for (const chip of reading.verified) {
          roots.add(chip.group);
          roots.add(chip.control);
        }
        for (const group of reading.simplified) roots.add(group);
        strips.set(host,reading);
      }
      if (!primary || !scroller || toggles.length !== 1 || roots.has(null) || roots.has(undefined)) return;
      // Ancestors can clip, transform or animate a protected descendant
      // without changing that descendant's own computed properties.
      for (const el of roots) if (el.parentElement) roots.add(el.parentElement);
      const controls = [nav,composer,self,...toggles,scroller];
      const states = new Map([...roots].map(el => [el,interactionState(el)]));
      return {states,controls,scroller,strips,before:document.documentElement.getAttribute('class')};
    }
    function interactionState(el) {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return [d.shown(el),d.enabled(el),style.pointerEvents,style.visibility,style.opacity,
        style.display,style.contentVisibility,style.content,style.position,style.transform,style.clipPath,style.filter,
        style.zIndex,style.overflow,rect.x,rect.y,rect.width,rect.height,d.reactionHit(el,panelHost).state].join('/');
    }
    function rootFailure(watch,final) {
      const {states,controls,scroller,strips} = watch.root;
      const checks = avatarChecks(watch);
      const issue = avatarFailure(watch.initial) || avatarFailure(checks);
      if (issue) return issue;
      if (watch.competing || watch.decision === 'rejected') return 'navigation evidence conflict';
      if (!watch.initial.ready || (!checks.ready && (final || !watch.after))) return 'image readiness';
      if (historyScroller() !== scroller) return 'history scroller';
      for (const el of controls) {
        if (!d.enabled(el) || el.closest('[hidden],[aria-hidden="true"],[disabled]') ||
            d.reactionHit(el,panelHost).state !== 'available') return 'protected control unavailable or obstructed';
      }
      for (const [el,before] of states) {
        if (!el.isConnected || interactionState(el) !== before) return 'interaction state changed';
        if (el.getAnimations().length) return 'unsettled presentation';
      }
      for (const host of observation.hosts) {
        const live = hostFor(host);
        const before = strips.get(host);
        if (!before) continue;
        const next = d.reactions(live);
        if (next.boundStrip !== before.boundStrip || next.groups.length !== before.groups.length ||
            next.readings.size !== before.readings.size ||
            next.simplified.length !== before.simplified.length ||
            next.simplified.some((el,i) => el !== before.simplified[i]) ||
            next.verified.length !== before.verified.length || next.verified.length !== next.readings.size ||
            next.verified.some((chip,i) => !matchesChip(before.verified[i],chip)) ||
            [...next.reasons].some(reason => reason !== d.reactionReason.unavailable || !next.simplified.length)) {
          return 'strip evidence changed or unavailable';
        }
      }
    }
    function verifyRoot(watch,final = false,initial = false) {
      let reason;
      try {
        reason = rootFailure(watch,final);
      } catch (error) {
        if (!(error instanceof d.EvidenceError)) throw error;
        reason = 'original host evidence unavailable';
      }
      if (reason) {
        watch.root.pending = false;
        // An immediate failure still passes through contextConflict, which
        // retains the exact offending record. Later failures veto only once.
        if (!initial) for (const candidate of observation.headings) {
          if (candidate.nestedTime) candidate.conflict ??= 'root verification';
        }
      }
      if (watch.root.seen) trace?.record('rootDecision',reason,final,true);
      else if (reason) {
        watch.decision = 'rejected';
        trace?.record('avatarDecision','rejected',reason);
      }
      return !reason;
    }
    function classChange(before,after) {
      if (typeof before !== 'string' || typeof after !== 'string') return {};
      // HTML class tokens split on ASCII whitespace only. Compare the
      // original subsequence separately from membership and serialization.
      const tokens = value => value.split(/[\t\n\f\r ]+/).filter(Boolean);
      const a = tokens(before), b = tokens(after);
      const old = new Set(a), current = new Set(b);
      const preserved = old.size > 0 && a.every(token => current.has(token));
      const existing = b.filter(token => old.has(token));
      return {prefix:after.startsWith(before + ' '),preserved,additive:preserved && current.size > old.size,
        duplicates:a.length !== old.size || b.length !== current.size,
        reordered:preserved && existing.some((token,i) => token !== a[i]),
        whitespace:a.join(' ') !== before || b.join(' ') !== after};
    }
    function rootWrite(records,avatar) {
      const watch = observation.avatarWatch;
      const root = watch?.root;
      const writes = records.filter(r => r.target === document.documentElement && r.attributeName === 'class');
      if (!writes.length) {
        // Multi-image changes can themselves affect layout or attribute
        // selectors. Use the same interaction baseline even without a class
        // write. A later class candidate must earn its own stability interval.
        if (avatar && watch.inventory.length > 1 && (!root.seen || root.pending)) {
          root.pending = true;
          root.since = performance.now();
        }
        if (root?.pending) verifyRoot(watch);
        return;
      }
      const [r] = writes;
      const before = root?.before;
      const change = classChange(r.oldValue,writes.length > 1 ? writes[1].oldValue : r.target.getAttribute('class'));
      trace?.record('rootWrite',records,observation.headings,bound,{...change,
        baseline:!!before && r.oldValue === before && r.attributeNamespace === null});
      const reason = !root ? 'original evidence unavailable' :
        root.seen || writes.length > 1 ? 'repeated root class' :
        !before || r.oldValue !== before || r.attributeNamespace !== null ? 'missing class history' :
        change.duplicates ? 'duplicate class tokens' : !change.additive ? 'unknown class effects' :
        observation.headings.some(c => c.nestedTime && c.conflict) || watch.decision === 'rejected' ?
          'prior evidence conflict' : records.some(item => item !== r && item !== avatar) ? 'concurrent root delivery' : null;
      if (root) root.seen = true;
      if (reason) {
        if (root) root.pending = false;
        trace?.record('rootDecision',reason,false,false);
        return;
      }
      root.pending = true;
      root.since = performance.now();
      if (verifyRoot(watch,false,true)) return r;
    }
    function finishAvatar(pass) {
      const watch = pass.avatarWatch;
      if (!watch) return;
      if (watch.root?.pending) verifyRoot(watch,true);
      if ((watch.after || watch.root?.pending) && watch.decision !== 'rejected') {
        const checks = avatarChecks(watch);
        const reason = avatarFailure(checks);
        const verified = watch.after ? avatarDecision(watch,checks,reason,true) : !reason && checks.ready;
        for (const candidate of pass.headings) {
          if (!candidate.nestedTime || candidate.conflict) continue;
          if (!verified) candidate.conflict = 'navigation image verification';
          else {
            const {image,inventory,headers,navigation,changed,after} = watch;
            candidate.rendition = {image,inventory,headers,navigation,changed,after,rootVerified:!!watch.root?.pending};
          }
        }
      }
      stopAvatarWatch();
    }
    function renditionIntact(candidate) {
      const watch = candidate.rendition;
      if (!watch) return true;
      const checks = avatarChecks(watch);
      if (watch.rootVerified && [bound.nav,bound.self,bound.composer].some(el =>
          d.reactionHit(el,panelHost).state !== 'available')) return false;
      return !avatarFailure(checks) && checks.ready;
    }
    // A complete promotion fixes the control inventory. No later presentation
    // replacement, even one accepted by ordinary discovery, can refresh it.
    function capturePromotion(candidate,reading) {
      if (!candidate || candidate.original || reading.reasons.size || !reading.boundStrip) return;
      const chips = reading.verified;
      if (reading.boundStrip !== candidate.strip || !d.uniqueId(candidate.strip) || !chips.length || chips.length !== reading.readings.size ||
          !chips.every(c => c.enabled && c.countedLabel && c.strip === candidate.strip)) {
        candidate.conflict ??= 'incomplete original strip';
        return;
      }
      candidate.original = {chips,parents:chips.map(c => c.group.parentElement)};
      candidate.identities.set(candidate.strip.id,candidate.strip);
    }
    function inventoryFailure(candidate,reading) {
      const {original,strip} = candidate;
      if (reading.reasons.size || reading.boundStrip !== strip || !d.uniqueId(strip) ||
          reading.readings.size !== original.chips.length || reading.verified.length !== original.chips.length) {
        return 'incomplete successor strip';
      }
      for (const [i,c] of original.chips.entries()) {
        if (c.group.parentElement !== original.parents[i]) return 'group placement';
        const difference = chipDifference(c,reading.verified[i]);
        if (difference) return difference;
        if (candidate.rendition?.rootVerified && (getComputedStyle(c.control).pointerEvents === 'none' ||
            ['other-element','no-hit','disabled','hidden'].includes(d.reactionHit(c.control,panelHost).state))) {
          return 'reaction interaction unavailable';
        }
      }
    }

    // Keep filtered old values separate from the observer that makes
    // production decisions. Drain only in lockstep with its deliveries.
    let scopeHistory;
    function watchScopeHistory(candidate) {
      const attributes = ['class','style','hidden','inert','disabled','aria-disabled','aria-hidden',
        'aria-readonly','contenteditable','aria-selected','aria-current','aria-expanded','href','src','srcset','id'];
      try {
        scopeHistory = new MutationObserver(() => {});
        const roots = new Set(candidate.scope.slice(0,16));
        if (roots.size < candidate.scope.length) trace.report.completeness.structuralTruncations++;
        const options = {attributes:true,attributeOldValue:true,attributeFilter:attributes};
        for (const root of roots) scopeHistory.observe(root,{...options,subtree:true});
        const seen = new Set();
        for (const el of [bound.nav,bound.composer,bound.self,bound.list]) {
          let depth = 0;
          for (let p = el; p && !seen.has(p); p = p.parentElement) {
            if (++depth > 24) { trace.report.completeness.structuralTruncations++; break; }
            seen.add(p);
            if (!roots.has(p)) scopeHistory.observe(p,options);
          }
        }
      } catch {
        stopScopeHistory();
        trace.report.completeness.collectionFailures++;
      }
    }
    function stopScopeHistory() {
      scopeHistory?.disconnect();
      scopeHistory = null;
    }

    // Only pass the record that won the production check. A prior delivery
    // can veto quarantine without ever reaching inspectSuccessor.
    function recordScope(candidate,records,record,branch,anchor) {
      trace?.record('scopeConflict',candidate,bound,records,record,branch,anchor,
        observation?.stage || state,observation?.confirmed.has(candidate.host) || recovered.has(candidate),
        observation?.quarantine.has(candidate) || false,recovered.has(candidate));
    }
    function competingNavigation(watch,r) {
      if (!watch?.navigation.contains(r.target) || bound.nav.contains(r.target)) return false;
      if (r.type === 'childList') {
        return [...r.addedNodes,...r.removedNodes].some(node => node instanceof Element &&
          (node.matches('a') || node.querySelector('a')));
      }
      return ['aria-current','aria-selected','class','href'].includes(r.attributeName) &&
        (r.target.matches('a') || !!r.target.querySelector('a'));
    }
    // Inspect the entire delivery, including removed roots and id values
    // overwritten again before delivery. No diagnostic sampling limits apply.
    function contextConflict(candidate,records,replacement,verifiedWrites) {
      const {scope,identities,host} = candidate;
      const watch = candidate.rendition || observation?.avatarWatch;
      for (const r of records) {
        if (verifiedWrites?.has(r)) continue;
        const region = scope.find(el => el.contains(r.target));
        const ancestor = !region && r.type === 'attributes' &&
          [bound.nav,bound.composer,bound.self,bound.list].find(el => r.target.contains(el));
        // A competing selection can disappear again before a live read.
        const competing = (watch?.after || watch?.root?.pending || watch?.rootVerified) && competingNavigation(watch,r);
        if (region || ancestor || competing) {
          if (trace) recordScope(candidate,records,r,region ? 'region' : ancestor ? 'attribute ancestor' : 'navigation context',
            region || ancestor || bound.nav);
          return 'scope mutation';
        }
        if (r.attributeName === 'id' && (identities.has(r.oldValue) || identities.has(r.target.id))) {
          return 'identity mutation';
        }
        for (const root of r.removedNodes) {
          const removed = scope.find(el => root.contains(el));
          if (removed || root.contains(host.row) || (candidate.head && root.contains(candidate.head))) {
            if (trace && removed) recordScope(candidate,records,r,'region removed',removed);
            return 'monitored ancestor removed';
          }
        }
        for (const root of [...r.addedNodes,...r.removedNodes]) {
          if (!(root instanceof Element)) continue;
          for (const el of [root,...d.all(root,'[id]')]) {
            if (el !== replacement && identities.has(el.id) && identities.get(el.id) !== el) return 'competing identity';
          }
        }
      }
    }

    function transitionFailure(candidate,records,next) {
      const {host,heading,avatar,parent,decoration,labels,classes} = candidate;
      const {row,wrapper} = host;
      const {authorRow,header,stamp} = next;
      const marker = stamp.parentElement?.parentElement;
      if (marker?.parentElement !== parent || !marker.matches('span') || !stamp.parentElement.matches('span') ||
          parent.parentElement !== wrapper || heading.isConnected || avatar.isConnected || host.stamp.isConnected ||
          !heading.contains(host.stamp) || decoration?.isConnected) return 'unexpected heading structure';
      const required = new Set([heading,avatar,marker,authorRow,'class','aria-labelledby']);
      if (decoration) required.add(decoration);
      const expectedClass = classes.split(/\s+/).filter(c => !c.startsWith('groupStart_')).join(' ');
      const expectedLabels = labels.split(/\s+/).map(s => s === host.header.id ? header.id : s).join(' ');
      for (const r of records) {
        if (r.type === 'childList' && r.target === bound.list) {
          if (r.removedNodes.length) return 'history removal';
          for (const el of r.addedNodes) if (el === authorRow && !required.delete(el)) return 'repeated insertion';
        } else if (r.type === 'childList' && r.target === parent) {
          for (const el of r.removedNodes) {
            if (![heading,avatar,decoration].includes(el) || !required.delete(el)) return 'unexpected removal';
          }
          for (const el of r.addedNodes) {
            if (el !== marker || !required.delete(el)) return 'unexpected insertion';
          }
        } else if (r.type === 'attributes' && r.target === wrapper) {
          const key = r.attributeName;
          if (r.attributeNamespace !== null || !required.delete(key) ||
              r.oldValue !== (key === 'class' ? classes : labels) ||
              wrapper.getAttribute(key) !== (key === 'class' ? expectedClass : expectedLabels)) {
            return 'wrapper transition write';
          }
        } else if (row.contains(r.target) || heading.contains(r.target) || r.target === avatar ||
            r.target === decoration || authorRow.contains(r.target)) return 'concurrent evidence write';
      }
      if (required.size) return 'missing transition record';
    }

    function reportRegroup(candidate,decision,reason) {
      const {host,attempts,avatarReady,waiting,conflict,head} = candidate;
      trace?.record('regroup',candidate,bound,observation.stage,{decision,reason,attempts,waiting,conflict,
        qualified:!!head,ready:!!avatarReady,held:decision === 'accepted'});
    }
    function rejectRegroup(candidate,reason) {
      stopPreceding(candidate);
      reportRegroup(candidate,'rejected',reason);
      observation.quarantine.delete(candidate);
    }
    function inspectSuccessor(candidate,final = false,delivery) {
      const {host,parent,original,targets} = candidate;
      if (!renditionIntact(candidate)) return rejectRegroup(candidate,'navigation image verification');
      candidate.attempts++;
      const {live,proof,failure} = d.regroupedPeer(host,bound,parent);
      if (failure) return rejectRegroup(candidate,failure);
      if (!filter.everything && !ReviewFilters.inDateRange(live.time,filter)) return rejectRegroup(candidate,'date range');
      const reading = d.reactions(live);
      const difference = inventoryFailure(candidate,reading);
      if (difference) return rejectRegroup(candidate,difference);
      if (!candidate.head) {
        if (observation.loaded.has(live.authorRow) || observation.ids.has(live.authorRowId)) {
          return rejectRegroup(candidate,'previously loaded author');
        }
        const issue = transitionFailure(candidate,delivery,live);
        if (issue) {
          trace?.record('preceding',{host,head:live.authorRow,successor:live,proof,strip:candidate.strip},
            delivery.filter(r => live.authorRow.contains(r.target)),observation.stage,issue);
          candidate.conflict = issue;
          return rejectRegroup(candidate,issue);
        }
        candidate.head = live.authorRow;
        candidate.successor = {...live,rowId:host.rowId};
        candidate.proof = proof;
        const head = d.rowInfo(candidate.head,bound);
        candidate.headStamp = head.stamp;
        candidate.paint = d.precedingPaint(head);
        // Include IDs used to prove uniqueness even if a competing copy
        // was already removed or renamed by the time the observer runs.
        for (const el of [live.authorRow,live.header,head.stamp]) candidate.identities.set(el.id,el);
        for (const [leaf,{chip}] of candidate.paint) {
          const anchor = chip ? chip.strip : leaf;
          candidate.identities.set(anchor.id,anchor);
        }
        candidate.conflict = contextConflict(candidate,delivery,live.stamp);
        candidate.identities.set(live.stamp.id,live.stamp);
        if (candidate.conflict) return rejectRegroup(candidate,candidate.conflict);
        candidate.observedAttributes = ['style','class','id','src','srcset','aria-labelledby','aria-pressed',
          'data-author-id','datetime','hidden','disabled','aria-disabled','aria-hidden'];
        observer.observe(candidate.head,{subtree:true,attributes:true,attributeOldValue:true,
          attributeFilter:candidate.observedAttributes});
      } else if (live.authorRow !== candidate.head || live.stamp !== candidate.successor.stamp ||
          live.header !== candidate.successor.header || live.authorWrapper !== candidate.successor.authorWrapper ||
          proof.avatar !== candidate.proof.avatar || proof.heading !== candidate.proof.heading) {
        return rejectRegroup(candidate,'successor changed');
      }
      const now = performance.now();
      if (proof.loading) {
        if (candidate.avatarReady) return rejectRegroup(candidate,'avatar readiness lost');
        candidate.waiting = true;
      } else {
        candidate.avatarReady = true;
        candidate.firstReady ??= now;
      }
      if (!candidate.stable) {
        if (now >= candidate.until) return rejectRegroup(candidate,'stabilization expired');
        candidate.stable = candidate.firstReady != null && now-candidate.firstReady >= sampleMs;
      }
      if (!final) return reportRegroup(candidate,'quarantined');
      if (!candidate.stable) return rejectRegroup(candidate,'stabilization expired');
      // This is the only handoff. Reuse frozen identities and their existing
      // holds. The predecessor is evidence only, never a discovery host.
      const successor = {...host,...live,headingProof:proof};
      observation.hosts.push(successor);
      observation.reactionHosts.push(successor);
      observation.rows.add(live.authorRow);
      for (const t of targets) {
        const target = Object.freeze({...t,...successor});
        plan.push(target);
        bindings.set(target,reading.verified.find(c => c.emoji === t.emoji && c.variant === t.variant));
        // A later reclassification of this same scoped emoji cannot turn
        // the recovered selection into a new exact-control admission.
        const other = t.variant === 'normal' ? 'super' : 'normal';
        heldIdentities.add(host.reactionScope + '/' + t.emoji + '/' + other);
      }
      observation.quarantine.delete(candidate);
      const {strip,head,scope,identities} = candidate;
      identities.delete(host.header.id);
      recovered.add({host:successor,original,strip,head,scope,identities,paint:candidate.paint,rendition:candidate.rendition,
        headStamp:candidate.headStamp,observedAttributes:candidate.observedAttributes});
      reportRegroup(candidate,'accepted');
    }

    function quarantine(candidate,records) {
      const {host,original} = candidate;
      const targets = plan.filter(t => t.row === host.row);
      candidate.targets = targets;
      candidate.attempts = 0;
      candidate.until = performance.now() + 750;
      const selected = original?.chips.filter(c => c.pressed === 'true');
      if (candidate.conflict || !observation.confirmed.has(host) || !targets.length ||
          selected?.length !== targets.length || !targets.every(t => held(t) && t.messageStrip && selected.some(c =>
              c.control === bindings.get(t)?.control && c.emoji === t.emoji && c.variant === t.variant))) {
        return rejectRegroup(candidate,candidate.conflict || 'unconfirmed original inventory');
      }
      observation.quarantine.add(candidate);
      inspectSuccessor(candidate,false,records);
    }

    function precedingWrites(head,records) {
      return records.filter(r => head.contains(r.target) || [...r.removedNodes].some(node => node.contains(head)));
    }
    function stopPreceding(candidate) {
      if (candidate.paint) observer.observe(candidate.head,{attributes:true,attributeFilter:[]});
    }

    // Never authorize a delivery on the strength of its final values. Only
    // one observed paint write may touch this group. Check both endpoints
    // against the pinned leaf, then independently reread the live bindings.
    function verifyPaint(candidate,record,checks,records) {
      const {target,attributeName,attributeNamespace,oldValue} = record;
      if (record.type !== 'attributes') return 'preceding structure or text';
      if (attributeName !== 'style' || attributeNamespace !== null) return 'preceding evidence attribute';
      const prior = candidate.paint.get(target);
      if (!prior) return 'unverified paint target';
      if (prior.value !== oldValue) return 'paint history mismatch';
      checks.scope = 'conflicting';
      checkScope();
      checks.scope = 'matched';
      checks.successor = 'conflicting';
      const saved = candidate.successor || candidate.host;
      const live = d.reviewedHost(saved,bound);
      const head = d.rowInfo(live.authorRow,bound);
      const proof = head && d.discoveryHeading(head,bound,!!candidate.successor);
      const pinned = candidate.proof || saved.headingProof;
      if (!proof?.nestedTime || head.stamp !== candidate.headStamp ||
          proof.heading !== pinned.heading || proof.avatar !== pinned.avatar ||
          proof.parent !== pinned.parent || live.groupPath?.length !== 0 ||
          (!filter.everything && !ReviewFilters.inDateRange(live.time,filter))) return 'successor proof changed';
      if (proof.loading && candidate.avatarReady) return 'avatar readiness lost';
      if (!proof.loading && candidate.successor) candidate.avatarReady = true;
      checks.successor = proof.loading ? 'avatar pending' : 'matched';
      const next = d.precedingPaint(head).get(target);
      if (!next || next.kind !== prior.kind) return 'unsupported paint or placement';
      if (prior.chip && chipDifference(prior.chip,next.chip)) return 'preceding reaction changed';
      checks.inventory = 'conflicting';
      const issue = inventoryFailure(candidate,d.reactions(live));
      if (issue) {
        // Only the established review verifier may interpret temporary
        // artwork. Leave the complete delivery and its deadlines intact.
        if (state !== 'review' || !(suspension || records.some(r => candidate.strip.contains(r.target)))) return issue;
        checks.inventory = 'review verification';
      } else checks.inventory = 'matched';
      if (candidate.successor) {
        if (performance.now() >= candidate.until) return 'stabilization expired';
        candidate.firstReady = null;
        candidate.stable = false;
      }
      candidate.paint.set(target,next);
      checks.paint = prior.kind;
    }

    function guardSuccessor(candidate,records) {
      const {host,head,strip} = candidate;
      const writes = precedingWrites(head,records);
      let issue = contextConflict(candidate,records);
      for (const r of records) {
        if (r.target === bound.list && (r.nextSibling === host.row || r.previousSibling === head)) {
          issue ??= 'group boundary mutation';
        }
        // Established animations use the normal complete strip verifier.
        if ((state === 'review' || observation?.checking.has(host.row)) && strip.contains(r.target)) continue;
        if (host.row.contains(r.target)) issue ??= strip.contains(r.target) ? 'reaction mutation' : 'row mutation';
      }
      if (!writes.length) return issue;
      const checks = {scope:'untested',successor:'untested',inventory:'untested'};
      try {
        if (writes.length !== 1) issue ??= 'multiple preceding writes';
        issue ??= verifyPaint(candidate,writes[0],checks,records);
        return issue;
      } catch (error) {
        issue = (error instanceof d.EvidenceError && error.comparison) || 'preceding verification unavailable';
        throw error;
      } finally {
        trace?.record('preceding',candidate,writes,observation?.stage || state,issue,checks);
      }
    }

    function drainDiscovery(source = 'discovery drain') {
      const pass = observation;
      const records = observer.takeRecords();
      if (records.length) mutations(records,source);
      return observation === pass && state === 'scanning';
    }

    // A heading is provisional only for an originally simplified peer group.
    // No inspection pin or authorization exists at this boundary.
    function inspectHeading(candidate,records,removed,rewrites,verifiedWrites) {
      const {host,avatar,parent,heading} = candidate;
      const {row,header} = host;
      function conflict(reason) {
        log('heading changed', () => ({row:trace.ref(row),failure:reason,headingConnected:heading.isConnected,
          avatarConnected:avatar.isConnected,timestampConnected:host.stamp.isConnected,
          nestedTime:!!candidate.nestedTime,retired:false}));
        d.reject('Author or date evidence changed during discovery. Scan again.','discovery evidence changed',row);
      }
      if (candidate.nestedTime) {
        // Retirement is permanent for the original binding. A quarantined
        // inventory can return only with an independently proved successor.
        if (observation.retired.has(host)) {
          if (!d.uniqueId(row)) d.reject('A loaded scan row changed identity. Scan again.');
          return;
        }
        const loss = records.some(r => r.target === parent && [...r.removedNodes].includes(heading));
        if (candidate.conflict === 'scope mutation' && trace) {
          recordScope(candidate,records,null,'stored',null);
        }
        if (!loss && !candidate.conflict) {
          candidate.conflict = contextConflict(candidate,records,undefined,verifiedWrites);
          for (const r of records) {
            if (!row.contains(r.target)) continue;
            if (observation.checking.has(row) && candidate.strip.contains(r.target)) continue;
            if (!candidate.original && r.type === 'childList' && r.target === candidate.strip &&
                [...r.removedNodes].every(el => candidate.simplified.includes(el)) &&
                [...r.addedNodes].every(el => el.parentElement === candidate.strip)) continue;
            candidate.conflict ??= 'prior evidence mutation';
          }
        }
        if (records.some(r => heading.contains(r.target) || r.target === avatar) ||
            rewrites.some(r => row.contains(r.target) && ['aria-pressed','aria-selected','aria-checked',
              'aria-labelledby','data-author-id','datetime','src','href','aria-disabled','disabled'].includes(r.attributeName)) ||
            (!loss && removed.some(n => n.contains(avatar)))) {
          conflict('nested heading or author evidence write');
        }
        if (loss && ['recognition','settling'].includes(observation.stage) && !observation.trial &&
            !heading.isConnected && !header.isConnected && heading.contains(header) &&
            row.parentElement === bound.list && d.uniqueId(row) && host.wrapper.parentElement === row &&
            !removed.some(n => n.contains(host.wrapper)) &&
            observation.hosts.every(h => h === host || h.authorRow !== row) &&
            watchedTargets().every(t => t.row !== row || held(t))) {
          quarantine(candidate,records);
          observation.retire(host);
          log(observation.quarantine.has(candidate) ? 'peer reactions quarantined' : 'peer reactions excluded', () => ({
            stage:observation.stage,row:trace.ref(row),...trace.removal(removed,host),
            timestampConnected:host.stamp.isConnected,avatarConnected:avatar.isConnected,
            headingConnected:heading.isConnected,retired:true,monitored:false,nestedTime:true,
            replacementPresent:records.some(r => r.target === parent && r.addedNodes.length),
            failure:'nested timestamp heading removed',
            historyScroll:trace.scrollport(historyScroller())
          }));
        }
        return;
      }
      const replacement = records.find(r => r.removedNodes[0] === heading);
      const fresh = replacement?.addedNodes[0];
      const changed = records.some(r => heading.contains(r.target) || fresh?.contains(r.target) ||
        avatar === r.target || (r.type === 'attributes' && [host.wrapper,row,host.stamp].includes(r.target)) ||
        (r !== replacement && r.target === parent && r.type === 'childList'));
      if (changed || removed.some(n => n.contains(avatar))) {
        conflict(changed ? 'concurrent evidence write' : 'original avatar removed');
      }
      if (!replacement) return;
      const members = observation.hosts.filter(h => h.header === header);
      const targets = watchedTargets().filter(t => t.header === header);
      let verified = false, failure = 'replacement prerequisites', next, proof;
      try {
        if (!['recognition','settling'].includes(observation.stage) || observation.trial ||
            replacement.target !== parent || replacement.removedNodes.length !== 1 ||
            replacement.addedNodes.length !== 1 || fresh?.parentElement !== parent ||
            heading.isConnected || header.isConnected || !heading.contains(header) ||
            observation.headers.has(header) || !targets.every(held)) return;
        checkScope();
        failure = 'row information';
        next = d.rowInfo(row,bound);
        proof = next && d.discoveryHeading(next,bound);
        if (next) failure = 'replacement structure or avatar';
        if (proof?.heading !== fresh || proof.nestedTime || proof.parent !== parent || proof.avatar !== avatar) return;
        for (const member of members) {
          failure = 'member continuity';
          const live = hostFor({...member,header:next.header});
          const reading = d.reactions(live);
          const selected = reading.verified.filter(c => c.pressed === 'true');
          const prior = targets.filter(t => t.row === member.row);
          // Promotion and heading replacement may share a delivery. Only
          // recognition can still add verified, execution-held selections.
          failure = 'member selection or strip';
          if (!reading.boundStrip || reading.reasons.size || !selected.length ||
              selected.some(c => !c.enabled || !c.countedLabel || c.strip !== reading.boundStrip) ||
              (observation.stage === 'settling' && selected.length !== prior.length) ||
              !prior.every(t =>
                d.exactChip({...t,...evidenceFor(t).get(t)},reading)?.pressed === 'true')) return;
        }
        observation.headers.set(header,Object.freeze({...proof,header:next.header}));
        candidate.heading = fresh;
        verified = true;
        failure = undefined;
      } catch (error) {
        if (error instanceof d.EvidenceError) failure = error.comparison || failure;
        throw error;
      } finally {
        log('preliminary heading checked', () => ({
          stage:observation.stage,row:trace.ref(row),...trace.removal(removed,host),
          replacementPresent:!!fresh?.isConnected,headingConnected:heading.isConnected,
          verified,failure,retired:false,structureMatched:proof && proof.heading === fresh &&
            !proof.nestedTime && proof.parent === parent,avatarMatched:proof && proof.avatar === avatar,
          authorMatched:next && next.author === host.author,timestampMatched:next && next.time === host.time && next.stamp === host.stamp,
          groupingMatched:verified ? true : failure === 'group ancestry change' ? false : null,
          historyScroll:trace.scrollport(historyScroller())
        }));
      }
    }
    function currentHeader(t) {
      return observation?.headers.get(t.header)?.header || t.header;
    }
    // A global stop can precede inspectHeading. Identify it separately
    // from a candidate veto and from the blanket publication drain.
    function scopeStop(records,branch,record,anchor) {
      if (!trace) return;
      for (const candidate of observation?.headings || []) {
        if (candidate.nestedTime && !observation.retired.has(candidate.host)) {
          recordScope(candidate,records,record,branch,anchor);
        }
      }
      for (const candidate of recovered) recordScope(candidate,records,record,branch,anchor);
    }
    function mutations(records,source = 'observer') {
      if (!bound) return;
      if (observation || recovered.size) trace?.record('scopeBatch',records,source,scopeHistory);
      const trial = observation?.trial;
      if (observation) sampleFocus();
      if (observation) trace?.record('headingMutations',records,observation.stage);
      let verifiedWrites;
      try {
        if (observation?.stage === 'handoff') {
          const avatar = handoffWrite(records);
          const root = rootWrite(records,avatar);
          verifiedWrites = new Set([avatar,root].filter(Boolean));
        }
        if (observation) {
          observation.guardEarly(records);
          verifyInitialArtwork(records);
        }
        for (const candidate of observation?.quarantine || []) {
          candidate.conflict = guardSuccessor(candidate,records);
          if (candidate.conflict) rejectRegroup(candidate,candidate.conflict);
        }
        for (const candidate of recovered) {
          const issue = guardSuccessor(candidate,records);
          if (issue) d.reject('Regrouped peer evidence changed. Scan again.',issue,candidate.host.row);
        }
      } catch (error) { return expireError(error); }
      let evidenceRecords = records;
      if (trial && !trial.invalidation) {
        const comparisons = observation.waitingNav && observation.focusDeadline && !trial.pin ?
          navigationWrites(records,trial) : null;
        function describe(record,reason,decision) {
          log('inspection mutation', () => ({
            ...trace.inspectionMutation(record,bound,observation.peerImage),reason,decision,
            ...trace.removal(record.removedNodes,trial.target,trial.binding),
            comparison:comparisons?.get(record)?.comparison || 'unknown',writes:comparisons?.get(record)?.writes,
            row:trace.ref(trial.target.row),chip:trace.ref(trial.binding?.control),
            pinned:!!trial.pin,waitingForFocus:!!observation.focusDeadline,documentFocus:lastFocus,focusChanges
          }));
        }
        // Only the inspection classifier and repeated-write guard need this
        // distinction. Removal, scope and binding checks see the entire batch.
        if (comparisons?.size) {
          evidenceRecords = records.filter(record => !comparisons.get(record)?.redundant);
          for (const [record,result] of comparisons) {
            if (result.redundant && record === result.first) {
              describe(record,'unchanged navigation attribute','continue checking');
            }
          }
        }
        const change = d.reactionMutation(trial.target,trial.binding,bound,evidenceRecords);
        if (change) {
          const {reason,record} = change;
          if (!trial.pin && reason === 'presentation style') trial.baseline = null;
          else trial.invalidation = reason;
          describe(record,reason,trial.invalidation ? 'invalidate' : 'restart stabilization');
        }
      }
      const anchors = [bound.list,bound.main,bound.nav,bound.panel,bound.self,bound.composer];
      let removedAnchor;
      const removedControl = records.find(r => Array.from(r.removedNodes).some(n => {
        removedAnchor = anchors.find(a => n.contains(a));
        return removedAnchor;
      }));
      if (removedControl) {
        if (trace) scopeStop(records,'control removed',removedControl,removedAnchor);
        expire('Conversation controls were replaced. Scan again.',undefined,'removed monitored ancestor');
        return;
      }
      const target = queue[index];
      const checkingReaction = outstanding && phase === 'outcome' && target?.kind === 'reaction';
      if (observation) {
        for (const r of records) {
          if (r.type === 'attributes' && r.attributeName === 'id' && observation.rows.has(r.target)) {
            expire('A loaded scan row changed identity. Scan again.',undefined,'relevant ID attribute mutation',r.target);
            return;
          }
          for (const node of r.removedNodes) {
            const row = [...observation.rows].find(row => node.contains(row));
            if (row) {
              expire('A loaded scan row was replaced. Scan again.',undefined,
                node !== row ? 'removed monitored ancestor' : row.isConnected ? 'original row moved' :
                d.all(bound.list,d.rows).some(el => el.id === row.id) ? 'different row node' : 'missing original row',row);
              return;
            }
          }
        }
      }
      // A write and reversal can share one observer delivery. Current DOM
      // alone cannot prove what ownership or permission the intermediate UI showed.
      const writes = new Map();
      const rewrites = evidenceRecords.filter(r => {
        if (r.type !== 'attributes') return false;
        let names = writes.get(r.target);
        if (!names) writes.set(r.target,names = new Set());
        if (names.has(r.attributeName)) return true;
        names.add(r.attributeName);
        return false;
      });
      const reviewing = state === 'review' || !!observation;
      const watched = reviewing ? plan :
        ['paused','running'].includes(state) ? queue.slice(index + (phase === 'outcome' && !checkingReaction ? 1 : 0)) : [];
      const removed = records.flatMap(r => [...r.removedNodes]);
      const repeatedScope = (observation || watched.some(t => t.kind === 'reaction')) && rewrites.find(r =>
          ['href','src','contenteditable','aria-current','aria-selected','aria-readonly','aria-disabled','disabled','inert'].includes(r.attributeName) &&
          [bound.composer,bound.nav,bound.self,bound.panel].some(el => el.contains(r.target)));
      if (repeatedScope) {
        if (trace) scopeStop(records,'repeated scope attribute',repeatedScope,
          [bound.composer,bound.nav,bound.self,bound.panel].find(el => el.contains(repeatedScope.target)));
        expire('Conversation, account or access evidence changed during verification. Scan again.',undefined,'repeated scope attribute');
        return;
      }
      try {
        if (observation) for (const candidate of observation.headings) inspectHeading(candidate,records,removed,rewrites,verifiedWrites);
      } catch (error) { return expireError(error); }
      // Keep the same original identity anchors through both passes,
      // including grouped messages and hosts without a reaction target.
      const checkingHosts = !!observation;
      for (const t of checkingHosts ? observation.hosts : watched) {
        const header = currentHeader(t);
        const proof = t.headingProof;
        if (proof && records.some(r => r.target === proof.avatar || proof.heading.contains(r.target) ||
            [...r.removedNodes].some(n => n.contains(proof.avatar)))) {
          expire('Reviewed author evidence changed. Scan again.',undefined,'author evidence changed',t.row);
          return;
        }
        const anchors = [t.row,t.authorRow,header,t.wrapper,t.authorWrapper,t.stamp,...(t.groupPath || [])];
        if (!reviewing && t.control) anchors.push(t.control,t.group,t.strip,t.accessories);
        if (checkingHosts && rewrites.some(r =>
            ['href','src','datetime','aria-labelledby','data-author-id'].includes(r.attributeName) &&
            (header.contains(r.target) || anchors.includes(r.target)))) {
          expire('Reviewed identity or selection evidence changed repeatedly. Scan again.',undefined,'repeated identity attribute',t.row);
          return;
        }
        const lost = anchors.find(a => a && removed.some(n => n.contains(a)));
        if (lost || records.some(r => r.type === 'attributes' && r.attributeName === 'id' && anchors.includes(r.target))) {
          if (lost) log('reviewed anchor removed', () => ({
            stage:observation?.stage || state,row:trace.ref(t.row),...trace.removal(removed,{...t,header},t)
          }));
          const comparison = !lost ? 'relevant ID attribute mutation' : !removed.includes(lost) ? 'removed monitored ancestor' :
            lost === t.stamp ? 'timestamp node replacement' : lost === header ? 'header replacement' :
            lost === t.wrapper ? 'wrapper replacement' : lost === t.authorWrapper ? 'author-wrapper replacement' :
            lost === t.authorRow && lost !== t.row ? 'author-row node replacement' :
            lost === t.row ? 'original row removed' : 'removed monitored ancestor';
          expire('A reviewed row or reaction was replaced. Scan again.',undefined,comparison,t.row);
          return;
        }
      }
      try {
        checkScope();
        if (reviewing) {
          if (state === 'review' && checkAnimation(records)) return;
          if (state === 'review') for (const candidate of recovered) {
            const {row} = candidate.host;
            const issue = inventoryFailure(candidate,d.reactions(hostFor(candidate.host)));
            if (issue || records.some(r => candidate.strip.contains(r.target))) {
              d.reject('Regrouped reactions changed. Scan again.',issue || 'reaction mutation',row);
            }
          }
          const rebound = new Set();
          for (const t of watchedTargets()) {
            if (t.kind !== 'reaction') continue;
            const related = records.some(r => t.row.contains(r.target) || r.target.contains(t.row) ||
              t.authorRow.contains(r.target) || t.groupPath?.some(row => row.contains(r.target)));
            if (!related) continue;
            const live = hostFor(t);
            const old = evidenceFor(t).get(t);
            if (rewrites.some(r => ['href','datetime','aria-labelledby','aria-describedby','data-author-id',
                'src','data-id','data-name','alt','aria-pressed','aria-selected','aria-checked','aria-label'].includes(r.attributeName) &&
                (old?.group.contains(r.target) || currentHeader(t).contains(r.target) || r.target === t.stamp || r.target === t.wrapper))) {
              d.reject('Reviewed identity or selection evidence changed repeatedly. Scan again.','repeated identity or selection attribute',t.row);
            }
            const detached = old && removed.some(n => n.contains(old.control));
            if (detached) trace?.record('binding',old,null,true,t.scopedKey);
            if (detached) log('reaction control removed', () => ({
              stage:observation?.stage || state,row:trace.ref(t.row),chip:trace.ref(old.control),
              ...trace.removal(removed,t,old)
            }));
            const reading = d.reactions(live);
            if (observation?.checking.has(t.row)) continue;
            if (observation?.provisional.has(t) && !detached &&
                observation.onlyAnimation(t.row,reading,records)) {
              trace?.record('row',t.row,{deferred:'animation with original controls'});
              continue;
            }
            if (refreshBinding(t,reading,detached)) rebound.add(t.row);
          }
          if (observation) observation.discover(records);
          if (rebound.size && state === 'review') {
            rememberStrips(rebound);
            publishReview();
          }
        }
      } catch (error) { expireError(error); }
    }
    const observer = new MutationObserver(records => mutations(records));
    observer.observe(document.documentElement, {subtree:true, childList:true, attributes:true, characterData:true});
    function observeIdentities(handoff) {
      observer.observe(document,{subtree:true,childList:true,attributes:true,
        attributeFilter:handoff ? ['id','class'] : ['id'],attributeOldValue:true});
    }
    observeIdentities(false);
    function navigation() { if (bound) expire('Conversation or tab changed. Scan again.','navigation or visibility change'); }
    window.navigation?.addEventListener('navigate', navigation, {signal:signal.signal});
    window.addEventListener('popstate', navigation, {signal:signal.signal});
    const focusLost = 'The Discord tab lost focus. Review the conversation again.';
    window.addEventListener('focus', () => { if (observation) sampleFocus(); else if (state === 'review') log('review focus returned'); }, {signal:signal.signal});
    window.addEventListener('blur', () => {
      if (observation) sampleFocus();
      if (state === 'review') log('review focus lost');
      if (isBusy()) expire(focusLost,'focus lost');
    }, {signal:signal.signal});
    window.addEventListener('pagehide', close, {signal:signal.signal});
    document.addEventListener('visibilitychange', navigation, {signal:signal.signal});

    function checkScope() {
      const current = bound && d.scope(filter.kind);
      if (!current || !d.sameScope(bound,current)) {
        trace?.record('invalidateScope');
        d.reject('Conversation, account or access changed. Scan again.',
          current && current.operator !== bound.operator ? 'account or ownership mismatch' : 'scope mismatch');
      }
      for (const candidate of recovered) {
        if (!renditionIntact(candidate)) d.reject('The verified navigation image changed. Scan again.','navigation image verification');
      }
      if (Intl.DateTimeFormat().resolvedOptions().timeZone !== filter.zone || (!filter.everything &&
          (ReviewFilters.boundary(filter.fromDate,false) !== filter.from || ReviewFilters.boundary(filter.toDate,true) !== filter.to))) d.reject('Local date rules changed. Scan again.');
    }
    // Only move a scrollport inside the bound main pane. Never scroll the page,
    // request more history, or search for a replacement row by message ID.
    function historyScroller() {
      for (let el = bound.list; bound.main.contains(el); el = el.parentElement) {
        if (/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY) && el.clientHeight &&
            el.scrollHeight > el.clientHeight) return el;
      }
      return null;
    }
    function positionInHistory(el, scroller, beforeScroll) {
      if (!el || !scroller) return false;
      const rect = el.getBoundingClientRect(), pane = scroller.getBoundingClientRect();
      const top = Math.max(0,pane.top + scroller.clientTop);
      const bottom = Math.min(innerHeight,pane.top + scroller.clientTop + scroller.clientHeight);
      const left = Math.max(0,pane.left + scroller.clientLeft);
      const right = Math.min(innerWidth,pane.left + scroller.clientLeft + scroller.clientWidth);
      if (top >= bottom || left >= right) return false;
      const options = {behavior:'instant'};
      // Reveal the nearest edge. Centering can displace another original
      // host by half a pane. Leave a pixel for fractional scroll rounding.
      function offset(start,end,low,high) {
        if (end-start >= high-low) {
          if (start > low) return Math.ceil(start-low);
          if (end < high) return Math.floor(end-high);
          return 0;
        }
        const inset = Math.min(1,Math.max(0,(high-low-(end-start))/2));
        if (start < low) return Math.floor(start-low-inset);
        if (end > high) return Math.ceil(end-high+inset);
        return 0;
      }
      const dy = offset(rect.top,rect.bottom,top,bottom);
      const dx = offset(rect.left,rect.right,left,right);
      if (dy) options.top = scroller.scrollTop + dy;
      if (dx) options.left = scroller.scrollLeft + dx;
      if (options.top === undefined && options.left === undefined) return false;
      beforeScroll?.();
      scroller.scrollTo(options);
      return true;
    }
    function preparationEvent(type,t,el,details,sample) {
      log(type, () => {
        const hit = sample || (el && d.reactionHit(el,panelHost));
        const {hit:hitAncestry,...position} = trace.position(el,hit) || {};
        return {row:trace.ref(t.row),chip:trace.ref(el),variant:t.variant,executionHeld:true,
          hit:hit?.state || 'simplified',hitAncestry,clip:trace.scrollport(hit?.clip),
          historyScroll:trace.scrollport(historyScroller()),...position,...details};
      });
    }
    function observeScroll(pass,scroller) {
      if (!scroller) return;
      const offsets = [scroller.scrollLeft,scroller.scrollTop];
      const previous = pass.offsets;
      if (previous && offsets.some((value,i) => value !== previous[i])) {
        log('history scroll changed', () => ({stage:pass.stage,previous:previous.map(Math.round),
          historyScroll:trace.scrollport(scroller)}));
      }
      pass.offsets = offsets;
    }
    // Callers supply only targets on the first eight original hosts. Both passes
    // use the same cancellation and context checks, with five seconds per pass.
    function visitRows(hosts, scroller, visit, finish) {
      const pass = observation;
      const until = Math.min(performance.now() + 5000,pass.artworkLimit);
      let index = 0, rowDeadline;
      // The popup cannot close until launch returns. Yield before the first
      // recognition scroll, retaining the original scope, hosts and observer.
      const handoff = pass.stage === 'recognition' && hosts.length && !lastFocus;
      // Leave room for history settling and the timer turn that starts it.
      const visitUntil = handoff ? until - 850 : until;
      let baseline, since, samples, settleDeadline;
      function stable(geometry,now,required) {
        if (!baseline || geometry.length !== baseline.length ||
            geometry.some((value,i) => Math.abs(value-baseline[i]) > 0.5)) {
          baseline = geometry;
          since = now;
          samples = 0;
        }
        const ready = ++samples >= required && now-since >= (required-1)*50;
        trace?.record('viewport',pass.stage,ready,samples,required,now-since);
        return ready;
      }
      if (handoff) {
        pass.stage = 'handoff';
        pass.focusDeadline = performance.now() + 1000;
        watchAvatar(pass);
        update('Waiting for Discord to regain focus. Close review to cancel.');
        log('focus readiness waiting', () => ({stage:pass.stage,documentFocus:false,pinned:false,
          row:trace.ref(hosts[0].row),historyScroll:trace.scrollport(scroller)}));
      }
      function inspect(first) {
        if (!pass || observation !== pass || state !== 'scanning') return;
        if (trace && !first && pass.visit && pass.stage === 'recognition') {
          trace.record('row',pass.visit.host.row,{scheduledRan:true});
        }
        try {
          checkScope();
          if (historyScroller() !== scroller || d.visible(document,d.surfaces).length) {
            d.reject('The message viewport or active surface changed. Scan again.');
          }
          observeScroll(pass,scroller);
          if (pass.stage === 'recognition' || pass.stage === 'settling') {
            trace?.record('headingCheck',pass.stage,pass.stage);
            for (const candidate of pass.quarantine) inspectSuccessor(candidate);
          }
          if (pass.stage === 'handoff') {
            const now = performance.now(), focused = sampleFocus();
            if (pass.focusDeadline && now >= pass.focusDeadline) {
              log('focus readiness timeout', () => ({stage:pass.stage,documentFocus:focused}));
              return expire('Discord did not regain focus in time. Scan again.','focus timeout');
            }
            if (!focused) {
              if (focusChanges) return expire(focusLost,'focus lost');
              timer = setTimeout(() => inspect(true),50);
              return;
            }
            if (pass.focusDeadline) {
              pass.focusDeadline = null;
              settleDeadline = now + 750;
              log('focus readiness returned', () => ({stage:pass.stage,documentFocus:true}));
              update('Checking reaction controls on already-loaded messages. Close review to cancel.');
            }
            if (now >= settleDeadline) return expire('The message viewport did not settle. Scan again.','viewport timeout');
            const row = hosts[0].row;
            const geometry = viewportGeometry(row,bound.list.getBoundingClientRect(),scroller);
            const root = pass.avatarWatch?.root;
            if (root?.pending) verifyRoot(pass.avatarWatch);
            if (!stable(geometry,now,4) || (root?.pending && now-root.since < 3*sampleMs)) {
              timer = setTimeout(() => inspect(true),50);
              return;
            }
            if (!drainDiscovery('handoff drain')) return;
            finishAvatar(pass);
            for (const host of pass.hosts) hostFor(host);
            log('recognition viewport stable', () => ({samples,row:trace.ref(row),historyScroll:trace.scrollport(scroller)}));
            pass.stage = 'recognition';
          }
          if (pass.stage !== 'rebinding' && hosts.length && !sampleFocus()) return expire(focusLost,'focus lost');
          // A popup handoff can be followed by a second history adjustment
          // after the chips render. Freeze discovery before waiting. Keep the
          // original observer running and charge the wait to this pass.
          while (index < hosts.length && pass.retired.has(hosts[index])) {
            index++;
            first = true;
          }
          const finished = index >= hosts.length || (first && performance.now() >= visitUntil);
          if (finished && handoff && pass.positioned && (plan.some(held) || pass.quarantine.size)) {
            const now = performance.now();
            if (pass.stage !== 'settling') {
              pass.stage = 'settling';
              baseline = null;
              settleDeadline = Math.min(until,now + 750);
              log('history settling began', () => ({historyScroll:trace.scrollport(scroller)}));
            }
            if (now >= settleDeadline) return expire('The message viewport did not settle. Scan again.','viewport timeout');
            const geometry = viewportGeometry(bound.list,bound.main.getBoundingClientRect(),scroller);
            for (const host of hosts) {
              if (pass.retired.has(host)) continue;
              const strip = d.reactions(hostFor(host)).boundStrip;
              const row = host.row.getBoundingClientRect();
              geometry.push(row.left,row.top,row.width,row.height,Number(!!strip));
              if (strip) {
                const rect = strip.getBoundingClientRect();
                geometry.push(rect.left,rect.top,rect.width,rect.height);
              }
            }
            // A single host can finish recognition after only 100 ms.
            // Span the observed ~300 ms adjustment even in that case.
            if (!stable(geometry,now,6)) {
              timer = setTimeout(() => inspect(true),50);
              return;
            }
            for (const host of pass.hosts) hostFor(host);
            if (performance.now() >= settleDeadline) return expire('The message viewport did not settle. Scan again.','viewport timeout');
            trace?.record('headingCheck','settled',pass.stage);
            log('history settled', () => ({samples,historyScroll:trace.scrollport(scroller)}));
          }
          if (finished) {
            if (index < hosts.length) log('viewport budget reached', () => ({stage:pass.stage,remaining:hosts.length-index}));
            return finish();
          }
          const host = hosts[index];
          // The popup closes only after launch returns. Give the first held
          // target one bounded handoff inside the pass, before its 500 ms visit.
          // Keep the original binding under observation throughout the wait.
          const now = performance.now();
          if (pass.stage === 'rebinding') {
            const focused = sampleFocus();
            if (first && index === 0 && !focused) {
              pass.focusDeadline = Math.min(until,now + 1000);
              if (bound.peer && bound.nav instanceof HTMLAnchorElement) {
                pass.waitingNav = bound.nav;
                observer.observe(bound.nav,{attributes:true,subtree:true,attributeOldValue:true,
                  attributeFilter:['href','src','srcset','id']});
              }
              update('Waiting for Discord to regain focus. Close review to cancel.');
            }
            if (pass.focusDeadline && now >= pass.focusDeadline) {
              log('focus readiness timeout', () => ({held:hosts.length,documentFocus:focused}));
              return expire('Discord did not regain focus in time. Reactions remain held. Scan again.','focus timeout');
            }
            if (!focused && !pass.focusDeadline) return expire(focusLost,'focus lost');
            if (focused && pass.focusDeadline) {
              stopNavigationComparison();
              pass.focusDeadline = null;
              rowDeadline = Math.min(until,now + 500);
              log('focus readiness returned', () => ({documentFocus:focused}));
              update('Checking reaction controls on already-loaded messages. Close review to cancel.');
            }
          }
          const recognizing = pass.stage === 'recognition';
          if (first) {
            rowDeadline = pass.focusDeadline || Math.min(visitUntil,now + 500);
            if (recognizing) {
              // Spend only spare time on delayed rendering. Keep the usual
              // visit for later rows where the remaining pass allows it.
              const spareUntil = visitUntil - (hosts.length-index-1)*500;
              pass.visit = {host,start:now,deadline:Math.max(rowDeadline,Math.min(spareUntil,now + 700)),
                limit:Math.min(spareUntil,now + 1000),spareUntil,
                observe(reading) {
                  if (reading.reasons.has(d.reactionReason.animation) && performance.now() < this.deadline) {
                    this.animated = true;
                    this.deadline = Math.max(this.deadline,this.limit);
                  }
                },
                schedule(at) {
                  trace?.record('row',host.row,{scheduled:true,scheduledRan:false,dueMs:Math.round(at-this.start)});
                  clearTimeout(timer);
                  timer = setTimeout(() => inspect(false),Math.max(0,Math.ceil(at-performance.now())));
                }};
            }
          }
          const reading = d.reactions(hostFor(host));
          trace?.record('observe',host,reading,pass.stage);
          if (recognizing) {
            pass.visit.observe(reading);
            rowDeadline = pass.visit.finishBy ?? pass.visit.deadline;
          }
          const expired = !pass.focusDeadline && performance.now() >= rowDeadline;
          const done = visit(host,reading,first,expired,scroller,rowDeadline);
          if (done || expired) {
            if (!done) log('viewport visit timed out', () => ({row:trace.ref(host.row),stage:pass.stage,
              reasons:[...reading.reasons],budgetMs:recognizing ? Math.round(rowDeadline-pass.visit.start) : 500}));
            index++;
            timer = setTimeout(() => inspect(true),0);
          } else if (recognizing) {
            const current = pass.visit;
            current.schedule(Math.min(current.checkAt ?? performance.now()+100,current.finishBy ?? current.deadline));
          } else {
            timer = setTimeout(() => inspect(false),Math.min(50,Math.max(0,rowDeadline-performance.now())));
          }
        } catch (error) { expireError(error); }
      }
      inspect(true);
    }

    function viewportGeometry(row,rect,scroller) {
      const values = [innerWidth,innerHeight,scrollX,scrollY];
      function appendRect(r) { values.push(r.left,r.top,r.width,r.height); }
      appendRect(row.getBoundingClientRect());
      appendRect(rect);
      if (scroller) {
        appendRect(scroller.getBoundingClientRect());
        values.push(scroller.scrollTop,scroller.scrollLeft,scroller.clientHeight,scroller.clientWidth,
          scroller.clientTop,scroller.clientLeft,scroller.scrollHeight,scroller.scrollWidth);
      }
      return values;
    }

    function prepareVisit(t,reading,first,expired,scroller,rowDeadline) {
      if (first) observation.trial = {target:t,pin:null,binding:null,baseline:null};
      const trial = observation.trial;
      // Never transfer an inspection pin across an uncertain reading. Other
      // rows may still receive their normal independent preparation visits.
      if (observation.checking.has(t.row) || observation.timedOut.has(t.row)) {
        trial.pin?.close();
        observation.trial = null;
        return true;
      }
      refreshBinding(t,reading);
      const chip = bindings.get(t);
      const el = trial.binding?.control || chip?.control;
      const hit = el && d.reactionHit(el,panelHost);
      function complete(ready,reason,invalidation) {
        trace?.record('earlyPreparation',t.row,ready);
        preparationEvent('reaction preparation checked',t,el,{ready,reason,pinned:!!trial.pin,invalidation},hit);
        trial.pin?.close();
        observation.trial = null;
        return true;
      }
      if (observation.focusDeadline) {
        trial.binding ||= chip;
        if (first) preparationEvent('focus readiness waiting',t,el,{pinned:false},hit);
        return false;
      }
      if (!document.hasFocus()) d.reject(focusLost);
      // A known control disappearing ends this visit, even before pin creation.
      if (trial.binding && el !== chip?.control) return complete(false,'presentation replaced','control changed');
      if (trial.invalidation) return complete(false,'verification invalidated',trial.invalidation);
      if (expired) return complete(false,'timeout',!chip ? 'simplified presentation' :
        hit.state !== 'available' ? 'hit unavailable' : trial.pin ? 'pin verification deadline' : 'stabilization deadline');
      if (!chip) {
        if (!trial.anchorChecked) {
          trial.anchorChecked = true;
          const anchor = reading.boundStrip || reading.simplified[0];
          const anchorPosition = () => ({row:trace.ref(t.row),anchor:trace.ref(anchor),
            variant:t.variant,reason:'simplified presentation',...trace.position(anchor)});
          log('revisit unavailable',anchorPosition);
          if (positionInHistory(anchor,scroller)) {
            observeScroll(observation,scroller);
            log('revisit positioned',anchorPosition);
          }
        }
        return false;
      }
      if (!trial.revisited) {
        trial.revisited = true;
        trial.binding = chip;
        preparationEvent('revisit verified',t,el,{},hit);
      }
      const geometry = viewportGeometry(t.row,hit.rect,scroller);
      const stable = trial.baseline && geometry.every((value,i) => Math.abs(value-trial.baseline[i]) <= 0.5);
      trace?.record('viewport','preparation',!!stable,trial.samples || 0,4,trial.since == null ? 0 : performance.now()-trial.since);
      if (trial.pin) {
        if (!trial.pin.verified()) return complete(false,'verification invalidated',trial.pin.invalidation || 'exact evidence changed');
        if (!stable || hit.state !== 'available') return complete(false,'verification invalidated',
          stable ? 'hit changed' : 'geometry changed');
        if (performance.now() >= rowDeadline) return complete(false,'timeout');
        const ready = trial.pin.ready();
        if (performance.now() >= rowDeadline) return complete(false,'timeout');
        return complete(ready,ready ? 'verified' : 'verification invalidated',
          ready ? undefined : trial.pin.invalidation || 'readiness changed');
      }
      if (hit.state !== trial.lastHit || (trial.baseline && !stable)) {
        preparationEvent('stabilization observed',t,el,{geometryChanged:!!trial.baseline && !stable},hit);
      }
      trial.lastHit = hit.state;
      if (hit.state !== 'available') {
        trial.baseline = null;
        if (hit.state === 'extension-panel' && !trial.panelChecked) {
          trial.panelChecked = true;
          preparationEvent('reaction positioning requested',t,el,{adjustment:'panel'},hit);
          if (clearPanel(el)) preparationEvent('reaction positioning checked',t,el,{adjustment:'panel'});
        } else if (['outside-viewport','viewport-clipped','scrollport-clipped'].includes(hit.state) && !trial.positioned) {
          trial.positioned = true;
          preparationEvent('reaction positioning requested',t,el,{adjustment:'history'},hit);
          if (positionInHistory(el,scroller)) {
            observeScroll(observation,scroller);
            preparationEvent('reaction positioning checked',t,el,{adjustment:'history'});
          }
        }
        return false;
      }
      const now = performance.now();
      if (!stable) {
        if (!trial.baseline) preparationEvent('viewport stabilization began',t,el,{},hit);
        trial.baseline = geometry;
        trial.since = now;
        trial.samples = 1;
        return false;
      }
      trial.samples++;
      // Span the 122 ms between Test 18's two observations. Delayed timers
      // alone cannot prove stability. Count distinct, fresh samples as well.
      if (trial.samples < 4 || now-trial.since < 150) return false;
      if (now >= rowDeadline) return complete(false,'timeout');
      preparationEvent('viewport stabilized',t,el,{samples:trial.samples},hit);
      trial.pin = d.prepareReaction(t,chip,bound,{inspectionOnly:true});
      if (!trial.pin) return complete(false,'verification invalidated','exact evidence changed');
      preparationEvent('inspection pin created',t,el,{},hit);
      return false;
    }

    // Record only comparisons reached by the original short-circuit order.
    function different(current,prior,key,checks) {
      const mismatch = current !== prior;
      if (checks) checks[key] = !mismatch;
      return mismatch;
    }
    function chipDifference(c,next,allowAnimation = false,checks) {
      if (!next) return 'control unavailable';
      if (different(next.control,c.control,'control',checks)) return 'original control replaced';
      if (different(next.group,c.group,'group',checks) || different(next.strip,c.strip,'strip',checks) || different(next.accessories,c.accessories,'accessories',checks)) return 'control placement';
      if (different(next.enabled,c.enabled,'enabled',checks)) return 'enabled state';
      if (different(next.pressed,c.pressed,'pressed',checks)) return 'selection';
      if (different(next.mine,c.mine,'mine',checks)) return 'ownership';
      if (allowAnimation && next.animating) return null;
      if (different(next.emoji,c.emoji,'emoji',checks)) return 'emoji identity';
      if (different(next.variant,c.variant,'variant',checks)) return 'variant';
      if (different(next.countedLabel,c.countedLabel,'countedLabel',checks)) return 'counted label';
      return null;
    }
    const matchesChip = (...args) => !chipDifference(...args);
    function releaseReview() {
      stopScopeHistory();
      for (const candidate of recovered) stopPreceding(candidate);
      recovered.clear();
      for (const row of reviewStrips.keys()) forgetStrip(row);
      suspension = null;
    }
    function forgetStrip(row) {
      const strip = reviewStrips.get(row)?.strip;
      // Retire just the class history registration. Document-wide evidence
      // observation must stay connected, including across a strip replacement.
      if (strip) observer.observe(strip,{attributes:true,attributeFilter:[]});
      reviewStrips.delete(row);
    }
    function replacementDifference(prior,chips) {
      if (prior.chips.length !== chips.length) return 'control count';
      for (const [i,old] of prior.chips.entries()) {
        const next = chips[i];
        if (old.control === next.control) {
          if (next.group.parentElement !== prior.parents[i]) return 'control placement';
          const change = chipDifference(old,next);
          if (change) return change;
          continue;
        }
        // Even an unselected sibling must retain its identity and state.
        if (old.emoji !== next.emoji) return 'emoji identity';
        if (old.variant !== next.variant) return 'variant';
        if (old.countedLabel !== next.countedLabel) return 'counted label';
        if (old.pressed !== next.pressed) return 'selection';
        if (old.mine !== next.mine) return 'ownership';
      }
      return null;
    }
    function stripBaseline(strip,chips) {
      observer.observe(strip,{subtree:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
      const images = chips.map(c => c.control.querySelector('img'));
      const baseline = {strip,chips,parents:chips.map(c => c.group.parentElement),
        images,wrappers:images.map(img => img.parentElement),layers:new WeakMap()};
      d.seedLayers(baseline);
      return baseline;
    }
    function rememberStrips(rebound) {
      // Finish all binding decisions in this delivery before replacing any
      // comparison. Never take a new baseline for an unrelated row.
      const targets = new Map();
      for (const t of plan) {
        if (!t.messageStrip || (rebound && !rebound.has(t.row))) continue;
        if (!targets.has(t.row)) targets.set(t.row,[]);
        targets.get(t.row).push(t);
      }
      for (const [row,group] of targets) {
        const prior = reviewStrips.get(row);
        const reading = d.reactions(hostFor(group[0]));
        const {boundStrip:strip,verified:chips,reasons} = reading;
        trace?.record('observe',group[0],reading,'baseline');
        if (group.every(t => held(t) && bindings.get(t) === null)) {
          // A simplified strip supplies no controls. Keep only the logical
          // comparison across the gap, never the detached presentation.
          forgetStrip(row);
          trace?.record('row',row,{monitored:false,lostMonitoring:'simplified'});
          if (prior) reviewStrips.set(row,{chips:prior.chips.map(({emoji,variant,countedLabel,pressed,mine}) =>
            ({emoji,variant,countedLabel,pressed,mine}))});
          continue;
        }
        const complete = strip && !reasons.size && chips.length === reading.readings.size &&
          chips.every(c => c.enabled && c.countedLabel && c.strip === strip) &&
          group.every(t => bindings.get(t) && d.exactChip({...t,...bindings.get(t)},reading)?.pressed === 'true');
        if (!complete && !rebound) {
          trace?.record('row',row,{monitored:false,lostMonitoring:'incomplete baseline'});
          continue;
        }
        const difference = complete && prior && replacementDifference(prior,chips);
        if (!complete || difference) {
          stripEvent(row,difference || 'incomplete replacement','invalidate',difference ? 'conflict' : 'unavailable');
          d.reject('Reaction evidence changed during presentation replacement. Scan again.','reaction strip conflict',row);
        }
        if (prior?.strip !== strip) forgetStrip(row);
        // Baseline for comparisons only. Include unselected siblings, since
        // any one unreadable identity obscures uniqueness on the entire row.
        reviewStrips.set(row,stripBaseline(strip,chips));
        trace?.record('monitor',row,strip,chips);
      }
    }
    function mutationArea(record,prior,control) {
      if (!record) return;
      const node = record.target;
      if (node === prior?.strip) return 'strip';
      if (node === control) return 'control';
      if (node === control?.parentElement) return 'control group';
      if (prior?.images?.includes(node)) return 'original artwork';
      if (control?.contains(node)) return 'control contents';
      return prior?.strip?.contains(node) ? 'strip contents' : 'ancestor';
    }
    function stripEvent(row,category,disposition,evidence,record,chip,change) {
      const prior = reviewStrips.get(row);
      chip ??= record && prior?.chips.find(c => c.group?.contains(record.target))?.control;
      log('review strip comparison', () => ({
        documentScan,revision,animationNumber:trace.report.animation.onsets,row:trace.ref(row),strip:trace.ref(prior?.strip),
        hovered:chip?.matches(':hover'),
        existingEffect:prior?.chips?.some(c => d.decorativeState(c.group).existingEffect) || undefined,
        structure:record && prior?.strip ? trace.artwork(record,prior,chip,change) : undefined,
        chip:trace.ref(chip),target:trace.ref(record?.target),category,disposition,evidence,
        phase:suspension?.phase || 'replacement',
        elapsedMs:suspension && Math.min(1000,Math.max(0,Math.round(performance.now()-suspension.start))),
        documentFocus:document.hasFocus(),area:mutationArea(record,reviewStrips.get(row),chip),
        mutation:!record ? undefined : record.type === 'attributes' ? 'attribute' :
          record.type === 'characterData' ? 'text' : !record.removedNodes.length ? 'insertion' :
          record.addedNodes.length ? 'replacement' : 'removal'
      }));
    }
    function compareStrip(row,prior,reading,records,activeRows,marked = suspension.marked) {
      const {reasons,readings,boundStrip} = reading;
      const reason = d.reactionReason;
      const changed = prior?.strip ? records.filter(r => prior.strip.contains(r.target)) : [];
      function reject(category,evidence = 'conflict',record,chip,change) {
        stripEvent(row,category,'invalidate',evidence,record,chip,change);
        d.reject('Reaction evidence changed during artwork verification. Scan again.','reaction strip conflict',row);
      }
      if (!prior?.strip) reject('missing comparison baseline','unavailable');
      const removed = records.find(r => [...r.removedNodes].some(n => n.contains(prior.strip)));
      if (removed) reject('removed monitored ancestor','conflict',removed);
      const identityWrite = changed.find(r => r.target === prior.strip && r.attributeName === 'id');
      if (identityWrite || (boundStrip && boundStrip !== prior.strip)) reject('strip identity','conflict',identityWrite);
      const controls = [...readings.keys()];
      const fading = new Set();
      if (reasons.has(reason.duplicate)) reject('duplicate reaction');
      if (reasons.has(reason.ownership)) reject('ownership');
      // A presentation-only hover can change the live control census without
      // changing any already-scanned emoji. Keep the prior scan in that case.
      const originalsMissing = prior.chips.some(c => !readings.has(c.control));
      const shapeHold = activeRows.has(row) && presentationAnimationHold(row,reading,prior);
      trace?.record('row',row,{comparison:{priorControls:prior.chips.length,controls:controls.length,
        bound:boundStrip === prior.strip,originalsMissing,shapeHold,reasons:[...reasons]}});
      const driftHold = shapeHold && (originalsMissing || !boundStrip ||
        presentationCountDrift(prior, reading) || controls.length !== prior.chips.length);
      if (controls.length !== prior.chips.length && !driftHold) reject('control count','conflict',
        changed.find(r => r.type === 'childList'));
      const originalOrder = controls.filter(control => prior.chips.some(c => c.control === control));
      const originalOrderChanged = originalOrder.length === prior.chips.length &&
        prior.chips.some((c, i) => originalOrder[i] !== c.control);
      trace?.record('row',row,{orderMatched:originalOrder.length === prior.chips.length ? !originalOrderChanged : null,
        driftHold});
      if (originalOrderChanged) {
        reject('control order','conflict',changed.find(r => r.type === 'childList'),prior.chips[0].control);
      }
      for (const [i,c] of prior.chips.entries()) {
        const {control,group} = c;
        const next = readings.get(control);
        const movement = changed.find(r => [...r.removedNodes].some(n => n.contains(control)));
        if (controls[i] !== control && !(shapeHold && originalChipUnchanged(c, prior, i, reading))) {
          reject(next ? 'control order' : 'original control replaced','conflict',movement,control);
        }
        if (movement || group.parentElement !== prior.parents[i] || control.parentElement !== group) {
          reject('control placement','conflict',movement,control);
        }
        const write = changed.find(r => r.target === group || r.target === control);
        if (d.enabled(control) !== c.enabled && !(shapeHold && !d.shown(control) &&
            control.getAttribute('aria-disabled') !== 'true')) {
          reject('enabled state','conflict',write,control);
        }
        const intact = d.reactionOwner(group) === c.mine;
        trace?.record('chip',control,{ownerIntact:intact,connected:control.isConnected,bound:!!next});
        if (!intact) reject('ownership','conflict',write,control);
        if (!next) {
          if (!(shapeHold && originalChipUnchanged(c, prior, i, reading))) {
            reject('original control replaced','conflict',movement,control);
          }
          continue;
        }
        if (next.reason === reason.conflict) reject('selection','conflict',write,control);
        if (next.reason === reason.state) reject('state unavailable','unavailable',write,control);
        // Only a previously marked control can still be finishing its
        // original image's visibility transition. Never derive an identity
        // from it. All mutation guards below still apply during the wait.
        if (next.animating) marked.add(control);
        const img = prior.images[i];
        if (next.reason === reason.identity && marked.has(control) &&
            img === d.single(d.all(control,'img')) && !d.shown(img) &&
            (img.style.visibility === 'hidden' || img.style.opacity === '0')) {
          if (next.pressed !== c.pressed) reject('selection','conflict',write,control);
          fading.add(control);
          activeRows.add(row);
          if (changed.length) stripEvent(row,'artwork visibility','continue checking','unavailable',undefined,control);
        }
        if ((!next.reason || next.animating) && !shapeHold) {
          const difference = chipDifference(c,next,activeRows.has(row));
          if (difference) reject(difference,'conflict',changed.find(r => group.contains(r.target)),control);
        } else if (shapeHold && next.pressed && next.pressed !== c.pressed) {
          reject('selection','conflict',write,control);
        }
      }
      if (!boundStrip && !shapeHold) reject('strip placement','unavailable',changed[0]);
      if (shapeHold && presentationCountDrift(prior, reading) && changed.length) {
        stripEvent(row,'presentation count drift','continue checking','presentation',changed[0]);
      }
      for (const r of changed) {
        const change = d.artworkChange(r,prior);
        const {category} = change;
        const chip = prior.chips.find(c => c.group.contains(r.target))?.control;
        if (!category) {
          const name = r.attributeName;
          const failure = !name ? r.type === 'characterData' ? 'text change' :
            r.removedNodes.length ? 'rejected child removal' : 'rejected child insertion' :
            ['aria-disabled','disabled','inert'].includes(name) ? 'enabled state' :
            ['aria-pressed','aria-checked','aria-selected'].includes(name) ? 'selection' :
            ['alt','src','srcset','data-id','data-name','data-emoji-id'].includes(name) ? 'emoji identity write' :
            name === 'aria-label' ? 'counted label write' : 'rejected attribute';
          reject(failure,'rejected mutation',r,chip,change);
        }
        stripEvent(row,category,'continue checking','presentation',r,chip,change);
      }
      for (const issue of reasons) {
        if (activeRows.has(row) && issue === reason.animation) continue;
        if (shapeHold && (issue === reason.structure || issue === reason.unavailable ||
            issue === reason.identity || issue === reason.variant || issue === reason.count ||
            issue === reason.animation)) continue;
        if (issue === reason.identity && fading.size &&
            controls.every(c => readings.get(c).reason !== issue || fading.has(c))) continue;
        const category = issue === reason.identity ? 'emoji identity unavailable' :
          issue === reason.variant ? 'variant unavailable' : issue === reason.count ? 'counted label unavailable' :
          'unexpected reading reason';
        reject(category,'unavailable',undefined,controls.find(control => readings.get(control).reason === issue));
      }
      for (const r of changed) if (r.type === 'childList') d.rememberLayers(r,prior);
      return {changed:changed.length > 0,shapeHold};
    }
    function verifyReviewEvidence(records,activeRows,sample) {
      const {affected,until} = suspension;
      if (outstanding || observation || d.visible(document,d.surfaces).length) {
        d.reject('Review context changed during reaction verification. Scan again.');
      }
      const readings = new Map();
      for (const t of plan) {
        if (records.some(r => t.header.contains(r.target) || t.stamp.contains(r.target) ||
            ([t.wrapper,t.authorWrapper,t.row,t.authorRow].includes(r.target) &&
              ['aria-labelledby','aria-describedby','data-author-id'].includes(r.attributeName)))) {
          d.reject('Author or date evidence changed during reaction verification. Scan again.');
        }
        const host = hostFor(t);
        if (t.kind !== 'reaction') continue;
        const prior = reviewStrips.get(t.row);
        const binding = bindings.get(t);
        if (!readings.has(t.row)) {
          const reading = d.reactions(host);
          if (trace && records.length) trace.record('observe',t,reading,'verification');
          const comparison = compareStrip(t.row,prior,reading,records,activeRows);
          readings.set(t.row,{t,reading,...comparison});
        }
        const {reading} = readings.get(t.row);
        const fresh = binding && d.exactChip({...t,...binding},reading);
        if (!binding || !prior.chips.some(c => c.control === binding.control && c.emoji === t.emoji &&
            c.variant === t.variant && c.pressed === 'true') ||
            (!activeRows.has(t.row) && fresh?.pressed !== 'true')) {
          d.reject('Reviewed reaction binding changed. Scan again.','reaction identity or ownership mismatch',t.row);
        }
        if (sample && !activeRows.has(t.row)) bindings.set(t,fresh);
      }

      // Only advance the pair after checking every host and target binding.
      // Both timed readings must independently match the frozen strip.
      const now = performance.now();
      for (const [row,{t,reading,changed,shapeHold}] of readings) {
        const active = activeRows.has(row);
        let status = affected.get(row);
        if (active && !status) {
          log('reaction verification suspended', () => ({
            row:trace.ref(row),reason:d.reactionReason.animation,selection:'unavailable'}));
          status = {};
          affected.set(row,status);
        }
        if (status && (active || changed)) {
          // A completed pair can go stale while a sibling is still pending.
          // Keep the original cutoff, even after expiry. A sibling's renewed
          // presentation window must never become this row's fallback.
          if (status.recoveryUntil != null) {
            trace?.record('resetPair',row,shapeHold,sample,status.recoveryUntil-now);
            // Bring the first timed reading forward only if waiting for the
            // scheduled turn would leave no room for a second one.
            if (status.verified && !active && now+sampleMs < status.recoveryUntil &&
                suspension.nextSample != null && suspension.nextSample+sampleMs >= status.recoveryUntil) {
              clearTimeout(timer);
              scheduleVerification(1);
            }
          }
          status.since = undefined;
          status.verified = false;
          // A removal record can still signal activity. Only a live, safe
          // shape arms recovery. Only a timed check of renewed presentation
          // can interrupt an existing interval and arm another one.
          if (shapeHold && (sample || status.recoveryUntil == null)) {
            status.presentation = true;
            status.recoveryUntil = undefined;
          }
        }
        if (sample && status && !active && !status.verified) {
          if (status.presentation) {
            status.presentation = false;
            status.recoveryUntil = now + recoveryMs;
            trace?.record('stabilizing',row,until-now,recoveryMs);
          }
          if (now < (status.recoveryUntil ?? until)) {
            status.since ??= now;
            if (now-status.since >= sampleMs) {
              status.verified = true;
              trace?.record('observe',t,reading,'verified pair');
              stripEvent(row,'complete pair','verified','unchanged');
              log('review strip verified', () => ({revision,row:trace.ref(row),selection:'unchanged'}));
            }
          }
        }
        trace?.record('verification',row,active,reading,status,now,until,sample);
      }
    }
    function excludeUnstableRows(pending) {
      const reason = 'Reaction artwork did not stabilize during review.';
      for (const row of pending) {
        for (const candidate of recovered) if (candidate.host.row === row) {
          stopPreceding(candidate);
          recovered.delete(candidate);
        }
        forgetStrip(row);
        log('reaction excluded', () => ({row:trace.ref(row),reason}));
      }
      plan = Object.freeze(plan.filter(t => {
        if (!pending.has(t.row)) return true;
        bindings.delete(t);
        return false;
      }));
      reviewSummary.incompleteReactionRows += pending.size;
      const exclusions = reviewSummary.reactionExclusions;
      reviewSummary.reactionExclusions = {...exclusions,[reason]:(exclusions[reason] || 0)+pending.size};
    }
    // Continued presentation-only animation is not a new identity. Keep the
    // prior verified scan, stay suspended, and wait for fresh complete evidence.
    // The live reading may temporarily report a different control count.
    function originalChipUnchanged(c, prior, index, reading, detail) {
      function changed(predicate) {
        if (detail) Object.assign(detail,{index,predicate});
        return false;
      }
      const {control, group} = c;
      if (!control?.isConnected || !group?.isConnected) return changed('detached');
      if (group.parentElement !== prior.parents[index] || control.parentElement !== group) return changed('parent');
      if (control.getAttribute('aria-pressed') !== c.pressed) return changed('pressed');
      if (d.reactionOwner(group) !== c.mine) return changed('group ownership');
      if (c.enabled && control.getAttribute('aria-disabled') === 'true') return changed('disabled');
      const next = reading?.readings.get(control);
      if (!next) return true;
      if (next.reason === d.reactionReason.conflict || next.reason === d.reactionReason.state) return changed('state conflict');
      if (next.pressed && next.pressed !== c.pressed) return changed('live selection');
      // Temporary SVG, animation classes or extra controls can make the live
      // identity unreadable. The original pressed state and ownership still hold.
      if (next.reason === d.reactionReason.identity || next.reason === d.reactionReason.animation ||
          next.reason === d.reactionReason.structure || next.reason === d.reactionReason.unavailable ||
          next.reason === d.reactionReason.variant || next.reason === d.reactionReason.count ||
          next.animating) {
        return true;
      }
      const change = chipDifference(c,next,true);
      return !change || changed(change);
    }
    function presentationCountDrift(prior, reading) {
      if (!prior?.chips || !reading) return false;
      const controls = [...reading.readings.keys()];
      const changed = controls.length !== prior.chips.length || !reading.boundStrip ||
        prior.chips.some((c, i) => controls[i] !== c.control);
      trace?.record('drift',prior.strip,changed);
      return changed;
    }
    function presentationAnimationHold(row,reading,prior = reviewStrips.get(row)) {
      const detail = trace && {};
      function decision(reason) {
        trace?.record('hold',row,reason,detail,prior);
        return !reason;
      }
      if (!prior?.strip?.isConnected || !prior.chips?.length) return decision('missing baseline');
      if (!prior.chips.some(c => c.group && (d.animationObserved(c.group, []) ||
          d.temporaryGroupShape(c.group,[],detail)))) return decision('no temporary shape');
      // Inner ownership class or label on a peer Super Reaction is presentation.
      // The verified group's own ownership class still has to match.
      if (!d.verifiedGroupsSafe(prior,detail)) return decision('unsafe group');
      const target = plan.find(t => t.kind === 'reaction' && t.row === row);
      if (!target) return decision('no reviewed target');
      if (!reading?.readings) reading = d.reactions(hostFor(target));
      if (reading.reasons.has(d.reactionReason.duplicate) || reading.reasons.has(d.reactionReason.ownership)) {
        return decision('duplicate or conflicting ownership');
      }
      // Temporary extra controls under the verified group are presentation.
      // Original identity, ownership, selection and order still have to match.
      const liveOriginals = [...reading.readings.keys()].filter(control =>
        prior.chips.some(c => c.control === control));
      if (liveOriginals.length === prior.chips.length &&
          prior.chips.some((c, i) => liveOriginals[i] !== c.control)) return decision('original order');
      if (!prior.chips.every((c, i) => originalChipUnchanged(c, prior, i, reading,detail))) return decision('original changed');
      const boundTargets = plan.filter(t => t.kind === 'reaction' && t.row === row).every(t => {
        const binding = bindings.get(t);
        return binding && prior.chips.some(c => c.control === binding.control && c.emoji === t.emoji &&
          c.variant === t.variant && c.pressed === 'true');
      });
      return decision(boundTargets ? null : 'target binding');
    }
    // Once confirmed, compare the full original Super strip, including
    // unselected siblings, until the review can take over monitoring.
    function monitorInitial(row,{boundStrip:strip,verified:chips,readings,reasons}) {
      if (!strip || reasons.size || chips.length !== readings.size ||
          !chips.some(c => c.variant === 'super') || !chips.some(c => c.pressed === 'true') ||
          !chips.every(c => c.enabled && c.countedLabel && c.strip === strip)) return;
      observation.artwork.set(row,stripBaseline(strip,chips));
    }
    // One sampling clock for all unsettled strips. A visit can be asleep for
    // longer than a clean pair, and can reschedule itself during mutation
    // delivery. Neither its timers nor its readings count as artwork samples.
    function scheduleArtwork(pass) {
      if ((!pass.checking.size && !pass.deferred.size) || pass.artworkTimer != null) return;
      pass.artworkTimer = setTimeout(() => {
        if (observation !== pass || state !== 'scanning') return;
        try {
          // Keep the timer marked busy while draining synchronous changes.
          if (!drainDiscovery('artwork drain')) return;
          checkScope();
          if ((!pass.focusDeadline && !document.hasFocus()) || historyScroller() !== pass.scroller ||
              d.visible(document,d.surfaces).length) {
            d.reject('The message viewport or active surface changed. Scan again.');
          }
          verifyInitialArtwork([],true);
          pass.sampleDeferred();
          pass.artworkTimer = null;
          if (pass.checking.size || pass.deferred.size) scheduleArtwork(pass);
          if (!pass.deferred.size && pass.resume) {
            const resume = pass.resume;
            pass.resume = null;
            resume();
          } else if (!pass.checking.size && pass.finish) pass.finish();
        } catch (error) { expireError(error); }
      },sampleMs);
    }
    function verifyInitialArtwork(records,sample = false) {
      const {artwork,checking} = observation;
      const stage = observation.finish ? 'finalization' : observation.stage;
      for (const [row,prior] of artwork) {
        if (observation.timedOut.has(row)) continue;
        let status = checking.get(row);
        if (!status) {
          if (sample || !records.some(r => prior.strip.contains(r.target))) continue;
          const burst = prior.chips.filter(c => c.variant === 'super' && d.temporaryGroupShape(c.group,records));
          if (!burst.length) continue;
          const start = performance.now();
          status = {marked:new Set(),stage,start,
            owner:burst.every(c => c.mine) ? 'own' : burst.every(c => !c.mine) ? 'peer' : 'mixed',
            deadline:Math.min(start + 5000,observation.artworkLimit)};
          checking.set(row,status);
          trace?.record('initialAnimation',row,status,'pending',undefined,stage);
        }
        const targets = plan.filter(t => t.row === row && t.kind === 'reaction');
        if (!targets.length) {
          trace?.record('initialAnimation',row,status,'excluded','original inventory retired',stage);
          checking.delete(row);
          continue;
        }
        const reading = d.reactions(hostFor(targets[0]));
        const changed = records.filter(r => prior.strip.contains(r.target));
        const active = new Set();
        const interactive = 'button,[role="button"],[aria-pressed],a,[tabindex]';
        // Early verification has no settled review to protect it. Do not
        // borrow the review-only tolerance for a different control census.
        if (reading.boundStrip !== prior.strip || reading.readings.size !== prior.chips.length ||
            changed.some(r => [...r.addedNodes,...r.removedNodes].some(n =>
              n instanceof Element && (n.matches(interactive) || n.querySelector(interactive)))) ||
            !targets.every(t => prior.chips.some(c => c.control === bindings.get(t)?.control &&
              c.emoji === t.emoji && c.variant === t.variant && c.pressed === 'true')) ||
            !prior.chips.every((c,i) => d.enabled(c.control) && c.control.contains(prior.images[i]) &&
              prior.images[i].parentElement === prior.wrappers[i] && reading.readings.has(c.control))) {
          d.reject('Reviewed reaction identity, ownership or message strip changed. Scan again.','original strip unavailable',row);
        }
        if (prior.chips.some(c => d.temporaryGroupShape(c.group,records))) active.add(row);
        compareStrip(row,prior,reading,records,active,status.marked);
        if (active.size || changed.length) status.since = null;
        if (!sample) continue;
        const now = performance.now();
        // A fresh, live burst can interrupt a clean pair. It can never
        // renew the absolute strip deadline or either discovery pass.
        if (active.size) status.until = null;
        if (now >= Math.min(status.deadline,status.until ?? Infinity)) {
          trace?.record('initialAnimation',row,status,'excluded',
            now >= status.deadline ? 'deadline' : 'stabilization deadline',stage);
          observation.timedOut.add(row);
          for (const t of targets) observation.excluded.add(t);
          plan = plan.filter(t => t.row !== row || t.kind !== 'reaction');
          for (const candidate of recovered) if (candidate.host.row === row) {
            stopPreceding(candidate);
            recovered.delete(candidate);
          }
          checking.delete(row);
        } else if (!active.size) {
          status.until ??= now + recoveryMs;
          if (status.since == null) {
            status.since = now;
            trace?.record('initialAnimation',row,status,'clean',undefined,stage);
          }
          if (now-status.since >= sampleMs) {
            trace?.record('initialAnimation',row,status,'verified','complete pair',stage);
            checking.delete(row);
          }
        }
      }
      if (!sample) scheduleArtwork(observation);
    }
    function checkAnimation(records, sample = false) {
      const activeRows = new Set();
      for (const [row,{strip,chips}] of reviewStrips) {
        if (strip && (suspension || records.some(r => strip.contains(r.target))) &&
            chips.some(c => {
              const detail = trace && {};
              const marker = d.animationObserved(c.group,records);
              if (!marker && !d.temporaryGroupShape(c.group,records,detail)) return false;
              if (trace && (!suspension || records.length || !suspension.affected.has(row))) {
                trace.record('activity',row,c,marker ? 'animation marker' : detail.indicator);
              }
              return true;
            })) activeRows.add(row);
      }
      if (!suspension && !activeRows.size) return false;
      const onset = !suspension;
      if (onset) {
        const start = performance.now();
        suspension = {start,until:start + animationBudget,affected:new Map(),marked:new Set()};
        log('review animation detected', () => ({revision,rows:activeRows.size,selection:'unavailable',
          documentFocus:document.hasFocus()}));
      }
      const {affected,until} = suspension;
      suspension.phase = onset ? 'onset' : sample ? 'sample' : 'mutation';
      verifyReviewEvidence(records,activeRows,sample);
      if (onset) publishReview();
      if (!sample && !onset) return true;
      const pending = new Set([...affected].filter(([,status]) => !status.verified).map(([row]) => row));
      const now = performance.now();
      const heldPresentation = new Set(), unstable = new Set();
      for (const row of pending) {
        const {recoveryUntil} = affected.get(row);
        if (recoveryUntil != null) {
          if (now >= recoveryUntil) unstable.add(row);
        } else if (now >= until) {
          if (presentationAnimationHold(row)) heldPresentation.add(row);
          else unstable.add(row);
        }
      }
      if (now >= until && (!suspension.presentationExpired || heldPresentation.size)) {
        suspension.presentationExpired = true;
        trace?.record('deadline',pending.size,heldPresentation.size);
        if (heldPresentation.size) {
          const reactions = plan.filter(t => t.kind === 'reaction').length;
          const drifted = [...heldPresentation].some(row => {
            const target = plan.find(t => t.kind === 'reaction' && t.row === row);
            return target && presentationCountDrift(reviewStrips.get(row), d.reactions(hostFor(target)));
          });
          log('presentation animation held', () => ({
            revision,rows:heldPresentation.size,recognized:reviewSummary.recognized,reactions,
            held:plan.filter(held).length,selection:'unavailable',documentFocus:document.hasFocus(),
            controlCountChanged:drifted || undefined
          }));
          for (const row of heldPresentation) {
            const target = plan.find(t => t.kind === 'reaction' && t.row === row);
            const driftedRow = target && presentationCountDrift(reviewStrips.get(row), d.reactions(hostFor(target)));
            stripEvent(row, driftedRow ? 'presentation hold count drift' : 'presentation hold',
              'continue checking','presentation');
            affected.get(row).presentation = true;
          }
          suspension.until = performance.now() + presentationMs;
          suspension.presentationExpired = false;
        }
      }
      if (unstable.size) {
        suspension.excluded = true;
        log('review animation timeout', () => ({revision,rows:unstable.size}));
        for (const row of unstable) {
          const reason = affected.get(row).recoveryUntil ? 'stabilization deadline' : 'deadline';
          stripEvent(row,reason,'exclude strip','unavailable');
          affected.delete(row);
          pending.delete(row);
        }
        excludeUnstableRows(unstable);
      }
      if (pending.size) {
        if (unstable.size) publishReview();
        // An expired presentation timer must not spin while a row is
        // stabilizing. Keep the one timer and wake for the earliest boundary.
        let next = suspension.presentationExpired ? Infinity : suspension.until;
        for (const row of pending) {
          const {since,recoveryUntil} = affected.get(row);
          if (recoveryUntil == null) continue;
          next = Math.min(next,recoveryUntil);
          // An early turn for one row must not delay a sibling's last
          // possible comparison past its own cutoff.
          if (since != null && now+sampleMs >= recoveryUntil) next = Math.min(next,since+sampleMs);
        }
        scheduleVerification(Math.max(1,Math.min(sampleMs,next-performance.now())));
        return true;
      }
      const recovered = !suspension.excluded;
      const remaining = suspension.until - performance.now();
      animationBudget = remaining > 0 ? remaining : presentationMs;
      trace?.record('duration',recovered ? 'verified' : 'excluded');
      suspension = null;
      publishReview();
      if (recovered) log('review recovered', () => ({revision,rows:affected.size}));
      return true;
    }
    function scheduleVerification(delay) {
      suspension.nextSample = performance.now() + delay;
      timer = setTimeout(verifyAnimation,delay);
    }
    function verifyAnimation() {
      if (!suspension || state !== 'review') return;
      suspension.nextSample = null;
      try {
        const records = observer.takeRecords();
        if (records.length) mutations(records,'animation drain');
        if (!suspension) return;
        checkScope();
        checkAnimation([],true);
      } catch (error) { expireError(error); }
    }
    function publishReview(initial = false) {
      if (initial) {
        animationBudget = presentationMs;
        rememberStrips();
      }
      revision++;
      const targets = plan.map(t => {
        const {key,kind,capability,id,emoji,variant} = t;
        const target = {key,kind,capability,id,emoji,variant,held:held(t)};
        if (kind === 'reaction') {
          const binding = bindings.get(t);
          target.controlState = binding ? d.reactionHit(binding.control,panelHost).state : 'simplified';
        }
        return target;
      });
      // One reading of the frozen plan and current bindings per revision.
      // Keep only aggregate decisions outside the bounded event ring.
      const messages = targets.filter(t => t.kind === 'message').length;
      const reactions = targets.length - messages;
      const heldCount = targets.filter(t => t.held).length;
      const {loaded,excluded,incompleteReactionRows,dynamic,reactionExclusions,recognized} = reviewSummary;
      const counts = Object.freeze({documentScan,revision,suspended:!!suspension,loaded,excluded,incompleteReactionRows,dynamic,
        reactionExclusions,recognized,excludedReactions:recognized-reactions,
        eligible:targets.length,messages,reactions,held:heldCount,admitted:targets.length-heldCount,
        admittedReactions:reactions-heldCount,hitTestable:targets.filter(t => t.controlState === 'available').length});
      if (initial && recovered.size) {
        const pending = observer.takeRecords();
        if (pending.length) {
          trace?.record('scopeBatch',pending,'publication drain',scopeHistory);
          scopeStop(pending,'pending publication',null,null);
          for (const candidate of recovered) trace?.record('preceding',candidate,
            precedingWrites(candidate.head,pending),'finalization','pending publication mutation');
          d.reject('Evidence changed during review publication. Scan again.','pending publication mutation');
        }
      }
      if (trace) {
        trace.report.review = counts;
        trace.record('review',counts,plan,targets,bindings,reviewStrips,proven);
      }
      if (initial) log('reaction monitoring', () => ({
        documentScan,recognized,reactions,
        held:heldCount,incompleteReactionRows,documentFocus:document.hasFocus(),
        existingEffects:[...reviewStrips.values()].filter(prior =>
          prior.chips?.some(c => d.decorativeState(c.group).existingEffect)).length,
        animating:[...reviewStrips.values()].filter(prior =>
          prior.chips?.some(c => d.decorativeState(c.group).animating)).length
      }));
      log(initial ? 'scan complete' : 'review updated', () => counts);
      post({...reviewSummary, state, revision, counts, suspended:counts.suspended, proven:[...proven], targets});
    }
    function refreshBinding(t,reading,detached = false) {
      if (outstanding || unresolved.has(t.rowId)) d.reject('An unsettled action prevents reaction binding.');
      const store = evidenceFor(t);
      const old = store.get(t);
      if (state === 'review') trace?.record('observe',t,reading,'review');
      if (!detached && old && d.exactChip({...t,...old},reading)?.pressed === 'true' &&
          (!held(t) || (!reading.reasons.size && reading.boundStrip))) return false;
      if (state !== 'review') trace?.record('observe',t,reading,observation?.stage || 'review');
      if (!t.messageStrip) {
        trace?.record('binding',old,null,detached,t.scopedKey,!!observation);
        if (observation) {
          observation.excluded.add(t);
          return false;
        }
        d.reject('Reviewed reaction control changed or disappeared.');
      }
      const strip = reading.boundStrip;
      let current;
      if (strip && reading.simplified.length && reading.reasons.size === 1 &&
          reading.reasons.has(d.reactionReason.unavailable) && !reading.readings.size) {
        current = null;
      } else {
        current = d.single(reading.verified.filter(c => c.emoji === t.emoji && c.variant === t.variant));
        if (!strip || reading.reasons.size || !current?.enabled || current.pressed !== 'true' ||
            current.strip !== strip || current.countedLabel !== t.countedLabel) {
          log('reaction verification failed', () => ({row:trace.ref(t.row),variant:t.variant,
            reasons:[...reading.reasons],stripVerified:!!strip,uniqueMatch:!!current,
            selection:!current ? 'unavailable' : current.pressed === 'true' ? 'selected' : 'deselected'}));
          d.reject('Reviewed reaction identity, ownership or message strip changed. Scan again.','reaction identity or ownership mismatch',t.row);
        }
      }
      if (!old && !current) return false;
      trace?.record('binding',old,current,detached,t.scopedKey);
      heldIdentities.add(t.scopedKey);
      store.set(t,current);
      log('reaction presentation changed', () => ({row:trace.ref(t.row),variant:t.variant,
        from:old ? 'interactive' : 'simplified',to:current ? 'interactive' : 'simplified'}));
      if (current) log('reaction rebound', () => ({row:trace.ref(t.row),chip:trace.ref(current.control),
        variant:t.variant,hit:d.reactionHit(current.control,panelHost).state,executionHeld:true}));
      return true;
    }
    function scan(settings) {
      // Pending records belong to the old review, never its successor.
      const records = observer.takeRecords();
      if (records.length) mutations(records,'retry drain');
      if (state === 'review') log('review superseded', () => ({state}));
      releaseReview();
      state = 'settings';
      queue = [];
      results = [];
      index = 0;
      evidence = null;
      traceFinished = false;
      lastFocus = document.hasFocus();
      focusChanges = 0;
      documentScan++;
      trace = report = null;
      if (settings?.recordDiagnostics === true) {
        try {
          trace = createDiscordWiperTrace(panelHost);
          trace.report.documentScan = documentScan;
          report = discordWiperDiagnostics.begin(trace);
        } catch {
          if (trace) trace.report.completeness.collectionFailures++;
          trace = null;
        }
      }
      log('scan', () => ({kind:['one-to-one','server-text'].includes(settings.kind) ? settings.kind : 'unknown',documentFocus:lastFocus,everything:settings.everything === true, messages:settings.messages === true, reactions:settings.reactions === true}));
      clearTimeout(timer);
      if (!['one-to-one','server-text'].includes(settings?.kind)) d.reject('Choose an available conversation type before scanning.');
      const next = d.scope(settings.kind);
      if (!bound || !d.sameScope(bound,next)) proven.clear();
      bound = next;
      trace?.record('scope',bound);
      filter = Object.freeze({...settings});
      log('scope verified', () => ({kind:bound.peer ? 'one-to-one' : 'server-text', history:trace.ref(bound.list), accountControl:trace.ref(bound.self)}));
      if (typeof filter.everything !== 'boolean' || !filter.messages && !filter.reactions ||
          (!filter.everything && !(Number.isFinite(filter.from) && Number.isFinite(filter.to) && filter.from <= filter.to))) d.reject('Select valid dates or everything currently loaded.');
      if (filter.messages && (typeof filter.displayName !== 'string' || !filter.displayName.trim())) d.reject('Enter the exact Display Name for message deletion.');
      checkScope();
      if (d.visible(document,d.surfaces).length) d.reject('Close the open menu or dialog before scanning.');
      const nodes = d.all(bound.list,d.rows);
      trace?.record('loaded',nodes.length);
      const ids = new Set();
      let excluded = 0, incompleteReactionRows = 0;
      const exclusions = {};
      const reasonsByHost = new Map();
      const reactionHosts = [];
      const pending = new Set(), animating = new Map(), simplifiedHosts = new Set();
      const initialStrips = new Map(), nested = new Map();
      const initialReadings = new Map();
      const confirmed = new Set();
      const observed = {visited:0, rows:0, selectedNormal:0, selectedSuper:0};
      function exclude(reason) {
        exclusions[reason] = (exclusions[reason] || 0) + 1;
        return null;
      }
      plan = [];
      bindings.clear();
      const recognized = new Set(), provisional = new Map();
      function recognize(host,reading,source,holdOnly = false) {
        const strip = reading.boundStrip;
        const dynamic = source !== 'initial';
        const pendingHold = pendingHandoffs.has(host.reactionScope);
        for (const chip of reading.verified) {
          if (!chip.enabled || chip.pressed !== 'true') continue;
          const messageStrip = chip.countedLabel === true && !!strip && chip.strip === strip;
          if (dynamic && (!messageStrip || reading.reasons.size)) {
            trace?.record('chip',chip.control,{disposition:'incomplete dynamic strip'});
            continue;
          }
          const suffix = '/' + chip.emoji + '/' + chip.variant;
          const key = host.id + suffix;
          if (recognized.has(key)) continue;
          const scopedKey = host.reactionScope + suffix;
          const persistent = trace && heldIdentities.has(scopedKey);
          if (dynamic || pendingHold) heldIdentities.add(scopedKey);
          if (holdOnly) {
            trace?.record('chip',chip.control,{disposition:'outside discovery window',pending:pendingHold});
            continue;
          }
          trace?.record('recognized',chip.control,source,pendingHold,persistent,heldIdentities.has(scopedKey));
          const t = Object.freeze({...host,kind:'reaction',key,scopedKey,
            capability:'reaction/' + chip.variant, emoji:chip.emoji,variant:chip.variant,countedLabel:chip.countedLabel,messageStrip});
          recognized.add(key);
          if (dynamic) provisional.set(t,chip);
          else {
            bindings.set(t,chip);
            plan.push(t);
          }
          log('reaction eligible', () => ({row:trace.ref(host.row),chip:trace.ref(chip.control),
            variant:t.variant,identity:chip.identityClass,source,executionHeld:held(t)}));
        }
        // Ambiguous or partial strips cannot resolve a pending hold. Never
        // infer a selection, variant or identity from simplified artwork.
        if (pendingHold && strip && !reading.reasons.size && reading.verified.some(c => c.pressed === 'true') &&
            reading.verified.every(c => c.enabled && c.countedLabel === true && c.strip === strip)) {
          pendingHandoffs.delete(host.reactionScope);
        }
      }
      for (const row of nodes) {
        trace?.record('row',row,{});
        if (ids.has(row.id)) d.reject('Two loaded rows have the same identity. Scan stopped.','duplicate row identity',row);
        ids.add(row.id);
        if (unresolved.has(row.id)) {
          log('row held', () => ({row:trace.ref(row)}));
          continue;
        }
        const host = d.rowInfo(row,bound,reason => {
          log('row excluded', () => ({row:trace.ref(row),reason}));
          return exclude(reason);
        });
        if (!host) { excluded++; continue; }
        trace?.record('host',host,bound);
        const inRange = filter.everything || ReviewFilters.inDateRange(host.time,filter);
        log('eligibility', () => ({row:trace.ref(row), authorRow:trace.ref(host.authorRow), inRange,
          own:host.author === bound.operator, nameMatch:host.name === filter.displayName}));
        if (!inRange) {
          trace?.record('row',row,{skipped:'outside date range'});
          continue;
        }
        if (filter.messages && host.author === bound.operator && host.name === filter.displayName) {
          log('message eligible', () => ({row:trace.ref(row)}));
          plan.push({...host, kind:'message', capability:'message', rowId:row.id, key:host.id});
        } else if (filter.reactions) {
          host.rowId = row.id;
          host.reactionScope = [bound.operator,bound.guild,bound.channel,host.id].join('/');
          const reading = d.reactions(host);
          trace?.record('observe',host,reading,'initial');
          reactionHosts.push(host);
          reasonsByHost.set(row,reading.reasons);
          if (reading.simplified.length) {
            simplifiedHosts.add(host);
            initialStrips.set(host,{strip:reading.boundStrip,simplified:reading.simplified});
          }
          if (reading.boundStrip && reading.reasons.size &&
              [...reading.reasons].every(reason => reason === d.reactionReason.unavailable || reason === d.reactionReason.animation)) {
            if (reading.reasons.has(d.reactionReason.animation)) animating.set(host,{reading,start:performance.now()});
            pending.add(host);
          }
          recognize(host,reading,'initial');
          if (reading.verified.some(c => c.variant === 'super')) initialReadings.set(row,reading);
        } else trace?.record('row',row,{skipped:'reactions disabled'});
      }
      function finish() {
        const reactionExclusions = {};
        if (observation) {
          if (!drainDiscovery('finalization drain')) return;
          if (observation.checking.size) {
            observation.finish = finish;
            return;
          }
          const readings = new Map();
          for (const host of reactionHosts) {
            const reading = d.reactions(hostFor(host));
            trace?.record('observe',host,reading,'finalization');
            reasonsByHost.set(host.row,reading.reasons);
            if (pending.has(host) && !confirmed.has(host) && !reading.reasons.size) {
              reading.reasons.add('Reaction controls did not stabilize within the observation budget.');
            }
            readings.set(host.row,reading);
          }
          for (const t of plan) {
            hostFor(t);
            if (t.kind === 'reaction') refreshBinding(t,readings.get(t.row));
          }
          for (const t of observation.excluded) {
            reasonsByHost.get(t.row).add(observation.timedOut.has(t.row) ?
              'Reaction controls did not stabilize within the observation budget.' :
              'An initially verified reaction control changed during scanning.');
          }
          plan = plan.filter(t => !observation.excluded.has(t));
          if (recovered.size) {
            if (!drainDiscovery('finalization drain')) return;
            checkScope();
            for (const candidate of recovered) {
              const issue = inventoryFailure(candidate,d.reactions(hostFor(candidate.host)));
              if (issue) d.reject('Regrouped reactions changed. Scan again.',issue,candidate.host.row);
            }
          }
          if (!recovered.size) stopScopeHistory();
          finishObservation('finalization');
        }
        for (const [row,reasons] of reasonsByHost) {
          if (reasons.size) incompleteReactionRows++;
          for (const reason of reasons) {
            reactionExclusions[reason] = (reactionExclusions[reason] || 0) + 1;
            log('reaction excluded', () => ({row:trace.ref(row),reason,
              ...d.decorativeState(row.querySelector('[role=group]') || row),
              documentFocus:document.hasFocus()}));
          }
        }
        plan = Object.freeze(plan.map(t => Object.freeze(t)));
        const dynamic = Object.freeze({initialRows:simplifiedHosts.size,...observed});
        state = 'review';
        reviewSummary = {title:bound.title,kind:bound.peer ? 'One-on-one DM' : 'Server text channel',
          excluded,exclusions,reactionExclusions,incompleteReactionRows,dynamic,loaded:nodes.length,recognized:recognized.size};
        trace?.record('finished',bound.list);
        publishReview(true);
      }
      if (!pending.size && !plan.some(held)) return finish();
      const scroller = historyScroller();
      const recognitionHosts = [...(scroller ? pending : animating.keys())].slice(0,8);
      if (trace) for (const host of pending) if (!recognitionHosts.includes(host)) {
        trace.record('failedVisit',host.row,!scroller && !animating.has(host) ? 'no history scroller' : 'host limit');
      }
      if (!recognitionHosts.length && !plan.some(held)) return finish();
      state = 'scanning';
      const hosts = [...reactionHosts,...plan.filter(t => t.kind === 'message')];
      const rows = new Set(hosts.flatMap(host => [host.row,host.authorRow,...(host.groupPath || [])]));
      // Only this initial host list may contribute targets and only until the
      // recognition finishes. Preparation cannot expand the reviewed set.
      const samples = new Map(), remainingHosts = new Set(recognitionHosts);
      // Before confirmation there is no inventory to restore. Freeze only
      // the original nodes and independently readable state for vetoes.
      // A counted Super instruction can extend observation only.
      const early = new Map(), deferred = new Set();
      function watchEarly(host,reading,start = performance.now()) {
        const {row} = host;
        const {boundStrip:strip,reasons,readings} = reading;
        if (early.has(host) || !remainingHosts.has(host) || !strip || reasons.size !== 1 ||
            !reasons.has(d.reactionReason.animation)) return;
        const chips = [...readings.values()];
        const original = initialStrips.get(host);
        if (!chips.some(c => c.superHint) ||
            !chips.some(c => c.pressed === 'true') || !chips.every(c => c.enabled && c.strip === strip &&
              c.control.parentElement === c.group && d.single(d.all(c.control,'img')))) return;
        if (original && strip !== original.strip) d.reject('A reviewed row or reaction was replaced. Scan again.',
          'original strip unavailable',row);
        const status = {...stripBaseline(strip,chips),start,deadline:Math.min(start+5000,observation.artworkLimit),
          stage:observation.stage,simplified:original?.simplified.length || 0,
          priorSample:samples.has(row),otherVisits:observed.visited};
        early.set(host,status);
        trace?.record('earlyArtwork',row,status,'observed');
      }
      function endEarly(host,outcome,reason) {
        const status = early.get(host);
        if (!status) return;
        trace?.record('earlyArtwork',host.row,status,outcome,reason,observed.visited,plan);
        observer.observe(status.strip,{attributes:true,attributeFilter:[]});
        early.delete(host);
        deferred.delete(host);
      }
      function earlyFailure(status,reading,records) {
        const {strip,chips,parents,images,wrappers} = status;
        const next = [...reading.readings.values()];
        if (reading.boundStrip !== strip || next.length !== chips.length ||
            records.some(r => [...r.removedNodes].some(n => n.contains(strip)))) return 'strip or census changed';
        for (const [i,c] of chips.entries()) {
          const live = next[i];
          if (live.control !== c.control || live.group !== c.group || live.accessories !== c.accessories ||
              c.group.parentElement !== parents[i] || c.control.parentElement !== c.group ||
              d.single(d.all(c.control,'img')) !== images[i] || images[i].parentElement !== wrappers[i]) {
            return 'control order or placement changed';
          }
          if (live.pressed !== c.pressed || live.mine !== c.mine || !live.enabled) return 'selection or ownership changed';
          if (!c.animating && !matchesChip(c,live,true)) return 'reaction identity changed';
        }
        for (const r of records) {
          if (!strip.contains(r.target)) continue;
          // Unrelated group metadata can interrupt a pair but cannot
          // override any supported ownership, count or identity attribute.
          if (r.attributeName?.startsWith('data-') && d.attributeKind(r.attributeName) === 'unsupported' &&
              chips.some(c => c.group === r.target)) continue;
          if (!d.artworkChange(r,status).category) return 'non-presentation mutation';
        }
        if ([...reading.reasons].some(r => r !== d.reactionReason.animation)) return 'incomplete reaction evidence';
      }
      function guardEarly(records) {
        for (const [host,status] of early) {
          if (!records.some(r => host.row.contains(r.target))) continue;
          const reading = d.reactions(hostFor(host));
          const failure = earlyFailure(status,reading,records);
          if (failure) {
            trace?.record('earlyArtwork',host.row,status,'invalidated',failure);
            d.reject('Reaction evidence changed before review. Scan again.',failure,host.row);
          }
          for (const r of records) if (status.strip.contains(r.target)) {
            status.clean = null;
            if (r.type === 'childList') d.rememberLayers(r,status);
          }
        }
      }
      function sampleDeferred() {
        for (const host of deferred) {
          const status = early.get(host);
          const reading = d.reactions(hostFor(host));
          const failure = earlyFailure(status,reading,[]);
          const now = performance.now();
          if (failure || now >= status.deadline || now >= (status.clean?.since ?? Infinity)+recoveryMs) {
            trace?.record('expired',host.row,status.clean,reading,status,status.deadline);
            trace?.record('failedVisit',host.row,failure);
            endEarly(host,failure ? 'invalidated' : 'excluded',failure ||
              (now >= status.deadline ? 'deadline' : 'stabilization deadline'));
            discardSelections(host);
            continue;
          }
          if (reading.reasons.size) {
            status.clean = null;
            continue;
          }
          if (!reading.verified.length || reading.verified.length !== status.chips.length ||
              !reading.verified.every(c => c.enabled && c.countedLabel && c.strip === status.strip)) {
            endEarly(host,'excluded','incomplete selection inventory');
            discardSelections(host);
            continue;
          }
          if (!status.clean) {
            status.clean = {since:now,chips:reading.verified,parents:status.parents};
            trace?.record('earlyArtwork',host.row,status,'clean');
            continue;
          }
          if (now-status.clean.since < sampleMs) continue;
          const matched = sameSample(status.clean,reading);
          if (!matched || performance.now() >= status.deadline) {
            endEarly(host,'excluded',matched ? 'deadline' : 'pair mismatch');
            discardSelections(host);
            continue;
          }
          trace?.record('observe',host,reading,'recognition');
          capturePromotion(nested.get(host),reading);
          recognize(host,reading,'viewport');
          confirm(host,reading);
        }
      }
      // Animation obscures uniqueness for the whole strip. Keep the last
      // complete controls for conflict checks only, never as a timed reading.
      function onlyAnimation(row,reading,records) {
        const prior = samples.get(row);
        if (!prior || !reading.boundStrip || reading.reasons.size !== 1 ||
            !reading.reasons.has(d.reactionReason.animation) || reading.readings.size !== prior.chips.length) return false;
        // The artwork parser stops at an animation marker. Identity writes
        // underneath that marker must still invalidate the observation.
        for (const record of records) {
          if (!reading.boundStrip.contains(record.target)) continue;
          if (['src','srcset','alt','data-id','data-name','data-emoji-id','aria-label','aria-labelledby',
              'aria-describedby','aria-disabled','disabled'].includes(record.attributeName)) return false;
          if ([...record.removedNodes].some(n => n instanceof Element && (n.matches('img') || n.querySelector('img')))) return false;
        }
        return prior.chips.every(c => matchesChip(c,reading.readings.get(c.control),true));
      }
      function sameSample(prior,reading,detail) {
        function mismatch(reason) {
          if (detail) detail.failure = reason;
          return false;
        }
        if (!prior || prior.since === null) return mismatch('no prior sample');
        if (reading.reasons.size) return mismatch('incomplete reading');
        if (!reading.boundStrip) return mismatch('no bound strip');
        if (prior.chips.length !== reading.verified.length) return mismatch('verified count');
        return prior.chips.every((c,i) => {
          if (detail) detail.index = i;
          const checks = detail && (detail.checks = {});
          if (different(c.group.parentElement,prior.parents[i],'parent',checks)) return mismatch('group parent');
          const change = chipDifference(c,reading.verified[i],false,checks);
          return !change || mismatch(change);
        });
      }
      function sample(host,reading,source,trigger = 'mutation') {
        const prior = samples.get(host.row);
        const visit = observation.visit?.host === host ? observation.visit : null;
        const now = performance.now();
        const detail = trace && {};
        const matching = sameSample(prior,reading,detail);
        const status = early.get(host);
        if (status && visit) status.visitBudget = Math.round(visit.deadline-visit.start);
        if (status && !reading.reasons.size && reading.verified.length) trace?.record('earlyArtwork',host.row,status,'clean');
        trace?.record('sample',host.row,prior,reading,visit,now,matching,detail,source,trigger);
        // After the observation cutoff only the outstanding second reading
        // may qualify. A recurrence, replacement or late first sample cannot
        // open another window or add a target.
        if (visit && now >= visit.deadline) {
          if (!matching) visit.finishBy = visit.checkAt = null;
          return !!(matching && now < visit.finishBy && now-prior.since >= 50);
        }
        if (reading.reasons.size || !reading.verified.length || !reading.boundStrip) {
          if (prior) prior.since = null;
          if (visit) visit.checkAt = visit.finishBy = null;
          return false;
        }
        // Track holds immediately, even on cancellation. Only two complete
        // readings on the same controls can survive into preparation.
        capturePromotion(nested.get(host),reading);
        recognize(host,reading,source);
        if (matching) return now-prior.since >= 50;
        samples.set(host.row,{since:now,chips:reading.verified,parents:reading.verified.map(c => c.group.parentElement)});
        if (visit?.animated) {
          visit.checkAt = now + 50;
          // Allow timer jitter only for a clean pair. Never borrow the
          // reserve for subsequent hosts, focus settling or preparation.
          visit.finishBy = Math.max(visit.deadline,Math.min(visit.spareUntil,now + 100));
          log('reaction stability check scheduled', () => ({row:trace.ref(host.row),
            firstMs:Math.round(now-visit.start),budgetMs:Math.round(visit.finishBy-visit.start)}));
        }
        return false;
      }
      function discover(records) {
        const handoff = observation.stage === 'handoff';
        if (!handoff && observation.stage !== 'recognition') return;
        for (const host of handoff ? hosts : reactionHosts) {
          const changed = records.some(r => host.row.contains(r.target));
          if (changed && host.reactionScope) {
            // Recognition is passive. Positioning and preparation still wait
            // for focus and stable geometry, even for a fully verified chip.
            const reading = d.reactions(hostFor(host));
            trace?.record('observe',host,reading,observation.stage);
            const source = handoff ? 'handoff' : 'viewport';
            if (deferred.has(host)) continue;
            const visit = observation.visit?.host === host ? observation.visit : null;
            if (remainingHosts.has(host) && (!visit || performance.now() < visit.deadline)) {
              watchEarly(host,reading);
              visit?.observe(reading);
              sample(host,reading,source);
              if (visit?.checkAt && visit.checkAt > performance.now()) visit.schedule(Math.min(visit.checkAt,visit.finishBy));
            } else {
              if (visit) {
                const prior = samples.get(host.row);
                const detail = trace && {};
                const matching = sameSample(prior,reading,detail);
                trace?.record('sample',host.row,prior,reading,visit,performance.now(),matching,detail,source,'outside visit');
                if (!matching) visit.finishBy = visit.checkAt = null;
              }
              // A new selection outside its visit cannot enter the plan,
              // or lose its dynamic provenance on a later scan.
              recognize(host,reading,source,true);
            }
          } else if (handoff && (changed || records.some(r => host.authorRow.contains(r.target) ||
              r.target.contains(host.row) || host.groupPath?.some(row => row.contains(r.target))))) {
            hostFor(host);
          }
        }
      }
      const peerImage = bound.peer && d.single(d.visible(bound.nav,'img').filter(el =>
        el instanceof HTMLImageElement && d.account(el) === bound.peer));
      const headings = [];
      for (const host of pending) {
        if (!simplifiedHosts.has(host)) continue;
        const proof = d.discoveryHeading(host,bound);
        if (proof && hosts.every(h => h.header !== host.header || (pending.has(h) && simplifiedHosts.has(h)))) {
          const candidate = {host,...proof};
          headings.push(candidate);
          // A retained SPAN group start must keep the same independent
          // evidence through preparation, review and confirmation.
          if (proof.nestedTime) {
            host.headingProof = proof;
            const {wrapper,row,header,stamp} = host;
            Object.assign(candidate,initialStrips.get(host),{
              scope:[bound.panel,bound.nav,bound.composer,...d.headerRegions(bound.main,bound.list)],
              identities:new Map([row,header,stamp].map(el => [el.id,el])),
              decoration:d.single(d.all(proof.parent,'img[class*="avatarDecoration_"]')),
              classes:wrapper.getAttribute('class'),labels:wrapper.getAttribute('aria-labelledby')
            });
            observer.observe(wrapper,{attributes:true,attributeFilter:['class','aria-labelledby'],attributeOldValue:true});
            nested.set(host,candidate);
          }
        }
      }
      if (trace && nested.size) watchScopeHistory(nested.values().next().value);
      trace?.record('headingWatch',headings,nodes,bound,filter);
      // Irreversible within this scan. Neither later mutations nor a visit
      // still scheduled on the original snapshot may rediscover this host.
      const retired = new Set();
      function discardSelections(host) {
        endEarly(host,'excluded',retired.has(host) ? 'host retired' : 'visit budget');
        if (!retired.has(host)) trace?.record('discard',host.row);
        remainingHosts.delete(host);
        samples.delete(host.row);
        for (const t of provisional.keys()) if (t.row === host.row) provisional.delete(t);
        plan = plan.filter(t => {
          if (t.row !== host.row) return true;
          bindings.delete(t);
          return false;
        });
      }
      function retire(host) {
        retired.add(host);
        pendingHandoffs.add(host.reactionScope);
        hosts.splice(hosts.indexOf(host),1);
        reactionHosts.splice(reactionHosts.indexOf(host),1);
        discardSelections(host);
        reasonsByHost.set(host.row,new Set(['Peer heading changed during discovery. Reactions excluded.']));
      }
      observation = {rows,hosts,provisional,onlyAnimation,trial:null,excluded:new Set(),stage:'recognition',discover,peerImage,retired,retire,
        early,deferred,guardEarly,sampleDeferred,
        // The two five-second passes also bound late or repeated artwork.
        scroller,artworkLimit:performance.now()+10000,artwork:new Map(),checking:new Map(),timedOut:new Set(),
        headings,headers:new Map(),confirmed,reactionHosts,loaded:new Set(nodes),ids,quarantine:new Set()};
      for (const [row,reading] of initialReadings) monitorInitial(row,reading);
      for (const [host,{reading,start}] of animating) watchEarly(host,reading,start);
      update('Checking reaction controls on already-loaded messages. Close review to cancel.');
      for (const host of pending) pendingHandoffs.add(host.reactionScope);
      if (recognitionHosts.length && !lastFocus) {
        for (const host of simplifiedHosts) pendingHandoffs.add(host.reactionScope);
      }
      if (pending.size > recognitionHosts.length) log('viewport budget reached', () => ({
        stage:'recognition',remaining:pending.size-recognitionHosts.length}));
      visitRows(recognitionHosts,scroller,(host,reading,first,expired,port,deadline) => {
        if (!expired) watchEarly(host,reading);
        const status = early.get(host);
        if (status && performance.now() >= status.deadline) {
          endEarly(host,'excluded','deadline');
          discardSelections(host);
          return true;
        }
        // Yield the viewport to later hosts. On the last visit keep the
        // normal short-pair path until its budget runs out.
        if (status && !first && (expired || (remainingHosts.size > 1 && reading.reasons.has(d.reactionReason.animation)))) {
          remainingHosts.delete(host);
          deferred.add(host);
          status.visitBudget = Math.round(deadline-observation.visit.start);
          observation.visit = null;
          trace?.record('earlyArtwork',host.row,status,'deferred');
          scheduleArtwork(observation);
          return true;
        }
        if (expired) {
          if (trace) {
            trace.record('expired',host.row,samples.get(host.row),reading,observation.visit,deadline);
            trace.record('failedVisit',host.row);
          }
          discardSelections(host);
          return false;
        }
        const stable = sample(host,reading,'viewport','timer');
        if (first) {
          observed.visited++;
          if (status) status.otherVisits++;
          const anchor = reading.boundStrip || reading.simplified[0];
          const requested = () => log('recognition positioning requested', () => ({
            row:trace.ref(host.row),historyScroll:trace.scrollport(scroller)
          }));
          if (reading.simplified.length && positionInHistory(anchor,port,requested)) {
            trace?.record('row',host.row,{position:'completed'});
            observation.positioned = true;
            observeScroll(observation,scroller);
          } else trace?.record('row',host.row,{position:!reading.simplified.length ? 'not required' :
            !anchor || !port ? 'unavailable' : 'no movement'});
          return false;
        }
        log('recognition viewport observed', () => ({row:trace.ref(host.row),historyScroll:trace.scrollport(port),
          reasons:[...reading.reasons],budgetMs:Math.round(deadline-observation.visit.start)}));
        if (!stable) return false;
        if (performance.now() >= deadline) {
          trace?.record('row',host.row,{promotion:'deadline after comparison'});
          return false;
        }
        return confirm(host,reading);
      },prepare);
      function confirm(host,reading) {
        for (const [t,chip] of provisional) {
          if (t.row !== host.row) continue;
          const current = d.exactChip({...t,...chip},reading);
          if (current?.pressed !== 'true') {
            d.reject('Reaction evidence changed before review. Scan again.','reaction identity or ownership mismatch',t.row);
          }
          provisional.delete(t);
          bindings.set(t,current);
          plan.push(t);
        }
        remainingHosts.delete(host);
        confirmed.add(host);
        endEarly(host,'verified','complete pair');
        monitorInitial(host.row,reading);
        trace?.record('row',host.row,{promotion:'confirmed'});
        observed.rows++;
        for (const c of reading.verified.filter(c => c.enabled && c.pressed === 'true')) {
          if (c.variant === 'super') observed.selectedSuper++;
          else observed.selectedNormal++;
        }
        log('interactive reactions observed', () => ({row:trace.ref(host.row)}));
        return true;
      }
      function prepare() {
        if (!drainDiscovery()) return;
        checkScope();
        if (deferred.size) {
          observation.resume = prepare;
          return;
        }
        for (const candidate of observation.quarantine) inspectSuccessor(candidate,true);
        // End discovery once. Verify the original host universe before any
        // trial and build new, held targets from fresh selected controls.
        for (const host of hosts) hostFor(host);
        for (const host of remainingHosts) {
          trace?.record('failedVisit',host.row,'pass budget exhausted');
          discardSelections(host);
        }
        if (observation.headers.size) {
          plan = plan.map(t => {
            if (!observation.headers.has(t.header)) return t;
            const live = hostFor(t);
            const reading = d.reactions(live);
            const chip = d.exactChip({...t,...bindings.get(t)},reading);
            if (!held(t) || !reading.boundStrip || reading.reasons.size || chip?.pressed !== 'true') {
              d.reject('Reaction evidence changed before review. Scan again.','reaction identity or ownership mismatch',t.row);
            }
            const target = Object.freeze({...t,...live,headingProof:observation.headers.get(t.header)});
            bindings.delete(t);
            bindings.set(target,chip);
            return target;
          });
        }
        observation.stage = 'rebinding';
        const heldTargets = plan.filter(held);
        log('recognition to preparation', () => ({held:heldTargets.length,historyScroll:trace.scrollport(scroller)}));
        const heldRows = new Set(heldTargets.map(t => t.row));
        const rows = new Set([...heldRows].slice(0,8));
        const targets = heldTargets.filter(t => rows.has(t.row));
        if (targets.length < heldTargets.length) log('viewport budget reached', () => ({
          stage:'rebinding',remaining:heldTargets.length-targets.length}));
        visitRows(targets,scroller,prepareVisit,finish);
      }
    }
    function hostFor(t) {
      if (unresolved.has(t.rowId)) d.reject('Manually reconcile this message before acting on it.');
      const header = currentHeader(t);
      const live = d.reviewedHost(header === t.header ? t : {...t,header},bound);
      const proof = t.headingProof || observation?.headers.get(t.header);
      if (proof) {
        const head = live.row === live.authorRow ? live : d.rowInfo(live.authorRow,bound);
        const fresh = head && d.discoveryHeading(head,bound);
        if (fresh?.avatar !== proof.avatar || fresh.heading !== proof.heading || fresh.parent !== proof.parent) {
          d.reject('Reviewed author evidence changed. Scan again.','author evidence changed',t.row);
        }
      }
      if (!filter.everything && !ReviewFilters.inDateRange(live.time,filter)) {
        d.reject('Reviewed row, author or timestamp changed. Scan again.','date-range mismatch',t.row);
      }
      if (t.kind === 'message' && (live.author !== bound.operator || live.name !== filter.displayName)) {
        d.reject('Reviewed row, author or timestamp changed. Scan again.','account or ownership mismatch',t.row);
      }
      return live;
    }
    function chipFor(t,host, observeAnimation = false) {
      const reactions = d.reactions(host);
      const reading = reactions.readings.get(t.control);
      if (observeAnimation && reading?.animating && reading.group === t.group &&
          reading.strip === t.strip && reading.accessories === t.accessories) return reading;
      const chip = d.exactChip(t,reactions);
      if (!chip) d.reject('Reviewed reaction control changed or disappeared.');
      return chip;
    }
    function click(el, target) {
      if (target?.kind === 'reaction' && held(target)) d.reject('Rebound reactions are held from execution.');
      const reaction = target?.kind === 'reaction';
      if (!reaction) clearPanel(el);
      const state = reaction ? d.reactionHit(el,panelHost).state : d.clickability(el);
      log('click check', () => ({phase,state, ...trace.position(el)}));
      evidence.clicks[phase] = state;
      if (state === 'obstructed') d.reject('The required Discord control is covered or outside the viewport.');
      if (state !== 'available') d.reject('The required Discord control is unavailable.');
      if (target?.kind === 'reaction') {
        hostFor(target);
        reactionAttempt = d.prepareReaction(target,target,bound,{requireCompleteStrip:false,evidence});
        if (!reactionAttempt?.claim()) d.reject('The reviewed reaction is no longer available or selected.');
      }
      if (target) {
        outstanding = {attempt:++attemptId, rowId:target.rowId, key:target.key, operator:bound.operator,
          path:'/channels/' + bound.guild + '/' + bound.channel};
      }
      log('dispatch', () => ({phase, outstanding:!!outstanding}));
      const selected = queue[index];
      if (selected.kind === 'message') trace?.watchAction(phase,el,selected);
      try { el.click(); }
      finally { trace?.afterDispatch(); }
    }
    function nextPhase(name) {
      phase = name;
      log('phase', () => ({phase, row:trace.ref(queue[index].row), operation:queue[index].kind}));
      deadline = performance.now() + 3500;
      if (name !== 'ready') update({
        controls:'Checking the row controls.', menu:'Checking the message menu.',
        dialog:'Checking the message-specific confirmation.', outcome:'Waiting for Discord to confirm the action.'
      }[name]);
    }
    function ready() {
      evidence = {kind:queue[index].kind, clicks:{}};
      opener = menu = dialog = null;
      revealAfter = 0;
      nextPhase('ready');
      timer = setTimeout(tick,1000);
    }
    function settle(t,outcome) {
      reactionAttempt?.close();
      reactionAttempt = null;
      trace?.finishAction();
      log('target settled', () => ({outcome, row:trace.ref(t.row), evidence}));
      evidence = null;
      results.push({key:t.key,outcome});
      outstanding = null;
      index++;
      if (index === queue.length) return end('Finished the selected targets.');
      ready();
      update('Waiting for the next target.');
    }
    function step(t) {
      const layers = d.visible(document,d.surfaces);
      evidence.visibleSurfaces = layers.length;
      if (t.kind === 'reaction' && performance.now() >= deadline) {
        d.reject(phase === 'outcome' ? 'Discord did not confirm the reaction before timeout.' : 'Reaction verification timed out.');
      }
      if (phase === 'outcome') {
        if (t.kind === 'reaction') {
          if (layers.length) d.reject('An unexpected Discord surface opened.');
          if (!reactionAttempt.confirmed()) return;
        } else {
          if (layers.length && (layers.length !== 1 || layers[0] !== dialog)) d.reject('An unexpected Discord surface opened.');
          const receipts = d.visible(document,d.feedback).filter(el => !previousReceipts.has(el) &&
            /^message deleted[.!]?$/i.test(el.getAttribute('aria-label') || ''));
          evidence.receipt = {matches:receipts.length, rowDetached:!t.row.isConnected,
            bound:receipts.length === 1 && d.boundToRow(receipts[0],t,false)};
          log('receipt check', () => ({...evidence.receipt, previous:previousReceipts.size,
            detailsPresent:receipts.some(el => el.hasAttribute('aria-details')),
            detailsMatch:receipts.length === 1 && receipts[0].getAttribute('aria-details') === t.rowId,
            remainingRowIds:d.all(document,'#' + CSS.escape(t.rowId)).length}));
          if (receipts.length > 1) d.reject('Discord displayed ambiguous deletion feedback.');
          if (!receipts.length) return;
          if (receipts[0].getAttribute('aria-details') !== t.rowId) d.reject('The deletion feedback does not identify the reviewed message.');
          if (layers.length || !evidence.receipt.bound) return;
        }
        proven.add(t.capability);
        return settle(t,'Confirmed');
      }
      const host = hostFor(t);
      const chip = t.kind === 'reaction' && chipFor(t,host,true);
      if (chip?.animating) {
        evidence.animationObserved = true;
        return;
      }
      if (chip && chip.pressed !== 'true') d.reject('The reviewed reaction is no longer selected.');
      if (phase === 'ready') {
        log('target revalidated', () => ({row:trace.ref(host.row), authorRow:trace.ref(host.authorRow), stamp:trace.ref(host.stamp), own:host.author === bound.operator}));
        if (layers.length) d.reject('Close the unexpected menu or dialog and scan again.');
        log('before scroll', () => trace.position(chip ? chip.control : host.row));
        (chip ? chip.control : host.row).scrollIntoView({block:'center',behavior:'instant'});
        log('after scroll', () => trace.position(chip ? chip.control : host.row));
        nextPhase('controls');
        if (!chip) {
          const before = moreState(host);
          evidence.beforeReveal = before.counts;
          if (before.counts.owned > 1) d.reject('The reviewed row has competing More controls.');
          if (!before.counts.owned || before.counts.hidden) {
            clearPanel(host.row);
            if (d.clickability(host.row) === 'available') {
              host.row.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
              revealAfter = performance.now() + 350;
              log('row mouseover', () => trace.position(host.row));
            } else {
              log('row reveal obstructed', () => trace.position(host.row));
            }
          }
        }
      } else if (phase === 'controls') {
        if (layers.length) d.reject('An unexpected menu or dialog opened.');
        if (chip) {
          if (!evidence.panelAdjustment && d.reactionHit(chip.control,panelHost).state === 'extension-panel' &&
              clearPanel(chip.control)) {
            evidence.panelAdjustment = true;
            return;
          }
          click(chip.control,t);
          nextPhase('outcome');
        } else {
          if (performance.now() < revealAfter) return;
          let inspected = moreState(host);
          if (inspected.counts.obstructed === 1 && clearPanel(inspected.control)) {
            inspected = moreState(host);
          }
          evidence.controls = inspected.counts;
          if (inspected.counts.owned > 1) d.reject('The reviewed row has competing More controls.');
          opener = inspected.opener;
          if (!opener && !evidence.focusTarget && (!inspected.counts.owned || inspected.counts.hidden)) {
            const focusTarget = [host.wrapper,host.row].find(el => el?.hasAttribute('tabindex') && d.clickability(el) === 'available');
            evidence.focusTarget = !focusTarget ? 'none' : focusTarget === host.row ? 'row' : 'wrapper';
            focusTarget?.focus({preventScroll:true});
            evidence.focusLanded = !!focusTarget && document.activeElement === focusTarget;
            log('focus checked', () => ({target:evidence.focusTarget, landed:evidence.focusLanded}));
            return;
          }
          if (!opener) return;
          existingSurfaces = new Set(d.all(document,d.surfaces));
          click(opener);
          nextPhase('menu');
        }
      } else if (phase === 'menu') {
        if (!layers.length) return;
        menu = d.single(layers);
        evidence.menu = {menuRole:!!menu?.matches('[role="menu"]'), fresh:!!menu && !existingSurfaces.has(menu)};
        if (evidence.menu.menuRole) Object.assign(evidence.menu,d.menuEvidence(menu,opener,t));
        if (!evidence.menu.fresh || !evidence.menu.linked) d.reject('Discord did not bind the open menu to the reviewed row.');
        const items = d.surfaceControls(menu,'[role="menuitem"]').filter(d.enabled);
        const edits = items.filter(el => /^Edit Message$/i.test(d.label(el)));
        const deletes = items.filter(el => /^Delete Message$/i.test(d.label(el)));
        evidence.menu.editMatches = edits.length;
        evidence.menu.deleteMatches = deletes.length;
        if (!d.single(edits)) {
          d.reject('Discord does not offer author editing on this exact message.');
        }
        const item = d.single(deletes);
        if (!item) d.reject('This message has no unique Delete Message control.');
        existingSurfaces = new Set(d.all(document,d.surfaces));
        dialogId = item.getAttribute('aria-controls');
        // A changed client might apply this choice without a dialog.
        click(item,t);
        nextPhase('dialog');
      } else if (phase === 'dialog') {
        if (!layers.length || (layers.length === 1 && layers[0] === menu)) return;
        dialog = d.single(layers);
        const confirmation = evidence.confirmation = {
          detailsPresent:!!dialog?.hasAttribute('aria-details'),
          dialogRole:!!dialog?.matches('[role="dialog"],[aria-modal="true"]'),
          fresh:!!dialog && !existingSurfaces.has(dialog),
          rowBound:!!dialog && d.boundToRow(dialog,t,true),
          controlsLink:dialogId === null ? 'absent' : dialog?.id === dialogId && d.uniqueId(dialog) ? 'matched' : 'conflict'
        };
        if (!confirmation.dialogRole || !confirmation.fresh || !confirmation.rowBound || confirmation.controlsLink === 'conflict') {
          d.reject('The confirmation does not independently identify this message. Check Discord before proceeding.');
        }
        const headings = d.surfaceControls(dialog,'h1,h2,h3,[role="heading"]');
        const heading = d.single(headings);
        confirmation.headings = headings.length;
        confirmation.deleteHeading = !!heading && /^Delete Message$/i.test(heading.textContent.trim());
        if (!confirmation.deleteHeading) d.reject('The confirmation has no unique Delete Message heading.');
        const buttons = d.surfaceControls(dialog,'button,[role="button"]').filter(el => /^Delete$/i.test(d.label(el)));
        confirmation.deleteButtons = buttons.length;
        const button = d.single(buttons);
        if (!button) d.reject('The confirmation has no unique Delete button.');
        previousReceipts = new Set(d.all(document,d.feedback));
        click(button);
        nextPhase('outcome');
      }
    }
    function tick() {
      if (state !== 'running') return;
      const current = index;
      try {
        checkScope();
        if (!document.hasFocus()) d.reject('The Discord tab lost focus. Review the conversation again.');
        const checkedPhase = phase;
        try { step(queue[index]); }
        finally { log('execution check', () => ({phase:checkedPhase, scopeVerified:true, tabFocused:document.hasFocus(), evidence})); }
        if (state !== 'running' || index !== current) return;
        if (performance.now() >= deadline) {
          log('timeout', () => ({phase}));
          if (phase === 'controls' && evidence.controls) {
            const {owned, hidden, disabled, obstructed} = evidence.controls;
            if (!owned) d.reject('No More control matched the reviewed row and its action toolbar.');
            if (hidden) d.reject('The reviewed message’s More control is hidden and cannot be safely activated.');
            if (disabled) d.reject('The reviewed message’s More control is disabled.');
            if (obstructed) d.reject('The reviewed message’s More control is covered or outside the viewport.');
          }
          const reason = {
            menu:'The message menu did not appear.',
            dialog:'A confirmation for the reviewed message did not appear. Check the message in Discord.',
            outcome:'Discord did not confirm this exact action. Check the message or reaction before reconciling.'
          };
          d.reject(reason[phase] || 'The action timed out.');
        }
        timer = setTimeout(tick,150);
      } catch (error) {
        proven.delete(queue[index].capability);
        if (!outstanding) results.push({key:queue[index].key,outcome:'Failed'});
        retainFailure(safeReason(error));
        end(safeReason(error));
      }
    }
    function reconcile({rowId,attempt,checked}) {
      const action = unresolved.get(rowId);
      if (checked !== true || !action || action.attempt !== attempt) d.reject('Check the exact target in Discord before recording reconciliation.');
      const scope = d.scope();
      if (action.operator !== scope.operator || action.path !== '/channels/' + scope.guild + '/' + scope.channel) {
        d.reject('Reopen the original conversation with the same Discord account to reconcile this action.');
      }
      if (d.visible(document,d.surfaces).length) d.reject('Dismiss the open Discord menu or dialog before recording reconciliation.');
      unresolved.delete(rowId);
      expire('Manual reconciliation recorded. Scan again to review any new action.');
    }
    function command(msg) {
      if (signal.signal.aborted) return;
      if (['start','pause','resume','skip','stop'].includes(msg.cmd)) log('command', () => ({command:msg.cmd,state}));
      try {
        if (msg.cmd === 'scan' && !isBusy()) return scan(msg.filter);
        if (msg.cmd === 'reconcile' && !isBusy()) return reconcile(msg);
        if (trace && msg.cmd === 'start' && (state !== 'review' || suspension || msg.revision !== revision)) {
          log('start blocked', () => ({reason:state !== 'review' ? 'not reviewing' :
            suspension ? 'animation' : 'stale revision'}));
        }
        if (msg.cmd === 'start' && state === 'review' && !suspension && msg.revision === revision) {
          const pending = observer.takeRecords();
          if (pending.length) mutations(pending,'start drain');
          if (state !== 'review' || suspension || msg.revision !== revision) {
            log('start blocked', () => ({reason:suspension ? 'animation' : 'review changed'}));
            return;
          }
          checkScope();
          if (msg.typed !== 'DELETE' || msg.ack !== true || !Array.isArray(msg.keys)) {
            log('start blocked', () => ({reason:'confirmation incomplete'}));
            d.reject('Confirmation is incomplete.');
          }
          const admitted = plan.filter(t => !held(t));
          if (!admitted.length || msg.keys.length !== admitted.length || admitted.some((t,i) => msg.keys[i] !== t.key)) {
            log('start blocked', () => ({reason:admitted.length ? 'reviewed set changed' : 'zero admitted'}));
            d.reject('The command does not match the complete reviewed set. Scan again.');
          }
          if (admitted.length !== 1 && admitted.some(t => !proven.has(t.capability))) {
            log('start blocked', () => ({reason:'single-target gate'}));
            d.reject('An experimental operation requires exactly one eligible target. Use a disposable conversation or narrower date range.');
          }
          // Pin the exact controls once. No recognition or rebind runs in the queue.
          queue = admitted.map(t => t.kind === 'message' ? t : Object.freeze({...t,...bindings.get(t)}));
          for (const t of queue) {
            const host = hostFor(t);
            if (t.kind === 'reaction' && chipFor(t,host).pressed !== 'true') d.reject('Reaction selection changed.');
          }
          releaseReview();
          state = 'running';
          ready();
          update('Waiting for the first target.');
        } else if (msg.cmd === 'pause' && state === 'running') {
          clearTimeout(timer);
          reactionAttempt?.pause();
          remaining = Math.max(0,deadline - performance.now());
          state = 'paused';
          update('Paused.');
        } else if (msg.cmd === 'resume' && state === 'paused') {
          checkScope();
          state = 'running';
          deadline = performance.now() + remaining;
          reactionAttempt?.resume();
          timer = setTimeout(tick,200);
          update('Resuming the same target.');
        } else if (msg.cmd === 'skip' && state === 'paused' && phase === 'ready') {
          checkScope();
          settle(queue[index],'Skipped');
          clearTimeout(timer);
          remaining = 3500;
        } else if (msg.cmd === 'stop' && ['running','paused'].includes(state)) {
          if (outstanding) retainFailure('Stopped during an outstanding action.');
          evidence = null;
          end('Stopped. Remaining targets were left untouched.');
        }
      } catch (error) { expireError(error); }
    }
    function consent(cleared,disabled,blocked,ack,typed) {
      if (!traceFinished) trace?.record('consent',cleared,disabled,blocked,ack,typed);
    }
    return {command, close, consent};
  };
})();
