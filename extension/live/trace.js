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
  globalThis.createDiscordWiperTrace = panel => {
    const start = performance.now();
    const refs = new WeakMap();
    let count = 0;
    const report = {schemaVersion:2, eventLimit:384, omitted:0,
      surfaceLimits:{roots:nodeLimit, mutationRecords:mutationLimit, changesPerDispatch:sampleLimit,
        descendants:8, idrefsPerAttribute:4}, surfaceChangesOmitted:0, events:[]};
    let watch;
    const d = globalThis.DiscordWiperDOM;
    function ref(el) {
      if (!el) return null;
      if (!refs.has(el) && count < 2048) refs.set(el, ++count);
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
    function paintSample(nodes) {
      const sample = [];
      for (let i = 0; i < Math.min(3,nodes.length); i++) {
        const root = nodes[i];
        const summary = {...paintNode(root),visited:0,elements:0,depth:0};
        const walker = document.createTreeWalker(root);
        let node = root;
        while (node && summary.visited < 32) {
          summary.visited++;
          if (node instanceof Element) summary.elements++;
          let depth = 0;
          for (let p = node; p !== root; p = p.parentNode) depth++;
          summary.depth = Math.max(summary.depth,depth);
          node = walker.nextNode();
        }
        summary.truncated = !!node;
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
        rule,attribute,source,root:ref(root),failed:paintNode(node),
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
        const entry = {ms:Math.round(performance.now()-start), type, ...structuredClone(details)};
        if (report.events.length === report.eventLimit) {
          report.events.splice(32,1);
          report.omitted++;
        }
        if (type === 'review strip comparison' && entry.disposition === 'invalidate') report.stripFailure = entry;
        if (type === 'review invalidated') report.failed = true;
        report.events.push(entry);
      } catch { report.omitted++; }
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
      } catch { report.omitted++; }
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
      } catch { report.omitted++; }
    }
    function afterDispatch() {
      if (!watch) return;
      try { surfaceSnapshot(watch,'after dispatch',watch.observer.takeRecords()); }
      catch { report.omitted++; }
    }
    return {event, ref, position, scrollport, inspectionMutation, removal, artwork, report, watchAction, afterDispatch, finishAction};
  };
})();
