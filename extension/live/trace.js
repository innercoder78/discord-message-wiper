// Values supplied by the executor are fixed labels, counts and decisions.
// Page elements enter the report only through the structural allowlists below.
(() => {
  'use strict';
  if (globalThis.createDiscordWiperTrace) return;
  const tags = new Set('html body main ol li div span button a img svg path section input aside h2 h3 time'.split(' '));
  const roles = new Set('button menu menuitem dialog alert status toolbar group link textbox'.split(' '));
  const stems = ['buttonContainer','buttons','wrapper','message','messageListItem','contents','button'];
  globalThis.createDiscordWiperTrace = panel => {
    const start = performance.now();
    const refs = new WeakMap();
    let count = 0;
    const report = {schemaVersion:1, eventLimit:384, omitted:0, events:[]};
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
    function position(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x,y);
      const ancestry = [];
      for (let parent = el; parent && ancestry.length < 6; parent = parent.parentElement) ancestry.push(node(parent));
      const chain = [];
      for (let parent = hit; parent && chain.length < 5; parent = parent.parentElement) chain.push(node(parent));
      let scroller = el.parentElement;
      while (scroller && scroller.scrollHeight <= scroller.clientHeight) scroller = scroller.parentElement;
      return {ancestry, rect:[r.left,r.top,r.width,r.height].map(Math.round),
        viewport:[innerWidth,innerHeight], scroll:[Math.round(scrollX),Math.round(scrollY)],
        ancestorScroll:scroller ? [ref(scroller),Math.round(scroller.scrollTop),scroller.clientHeight,scroller.scrollHeight] : null,
        focus:node(document.activeElement), documentFocus:document.hasFocus(), hit:chain,
        containsHit:!!hit && el.contains(hit), panelHit:!!panel && hit === panel};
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
        report.events.push(entry);
      } catch { report.omitted++; }
    }
    return {event, ref, position, report};
  };
})();
