// Keep bounded timelines in this isolated document. Route keys never enter the report.
((inspect) => {
  'use strict';
  if (globalThis.discordWiperDiagnostics) return;
  let recorded, route, scope;
  // Only adjacent verified attempts share a namespace. Invalidate on navigation
  // even if the user later returns to exactly the same path.
  function invalidate() { scope = undefined; }
  let watching = false;

  function correlate(bound, attempt) {
    if (!watching) {
      window.navigation?.addEventListener('navigate', invalidate);
      window.addEventListener('popstate', invalidate);
      window.addEventListener('pagehide', invalidate);
      watching = true;
    }
    const {operator,guild,channel,peer,list,self} = bound;
    const same = scope && scope.scan + 1 === attempt.documentScan && scope.operator === operator &&
      scope.guild === guild && scope.channel === channel && scope.peer === peer &&
      scope.list.deref() === list && scope.self.deref() === self;
    if (!same) {
      scope = {operator,guild,channel,peer,list:new WeakRef(list),self:new WeakRef(self),
        nodes:new WeakMap(), identities:new Map(), next:0};
    }
    scope.scan = attempt.documentScan;
    attempt.correlation = same ? 'adjacent' : 'unavailable';
    // Strings are established scoped identities, never serialized. Elements
    // get independent weak references so replacement can be distinguished.
    return key => {
      if (!scope || scope.scan !== attempt.documentScan || !key) return null;
      const table = typeof key === 'string' ? scope.identities : scope.nodes;
      if (!table.has(key)) {
        if (scope.next >= 2048 || key.length > 160) {
          attempt.completeness.correlationExhausted = true;
          return null;
        }
        table.set(key,++scope.next);
      }
      return table.get(key);
    };
  }
  function latest() {
    if (route !== location.pathname) {
      recorded = undefined;
      invalidate();
    }
    if (recorded?.executionDiagnostics) {
      const current = recorded.executionDiagnostics;
      try {
        recorded.summary = globalThis.summarizeWiperAttempt(current,recorded.previousAttempts.at(-1));
        recorded.summary.historyOmitted = recorded.historyOmitted.attempts;
        recorded.summary.incomplete ||= recorded.historyOmitted.attempts > 0 ||
          !!recorded.omittedNodeVisits || !!recorded.messages?.omitted;
        current.summary = recorded.summary;
      } catch {
        current.completeness.collectionFailures++;
        recorded.summary = {incomplete:true,reason:'summary unavailable'};
      }
    }
    return recorded;
  }
  function snapshot() {
    try { return inspect(); } catch { return {status:'incomplete'}; }
  }

  function collect() {
    const passive = snapshot();
    if (passive.status !== 'complete') return passive;
    if (latest()?.executionDiagnostics) {
      recorded.currentSnapshot = passive.report;
    } else {
      route = location.pathname;
      recorded = {...passive.report, inspection:passive.status, reportType:'passive snapshot', executionDiagnostics:null};
    }
    return {status:'complete', report:recorded};
  }
  globalThis.discordWiperDiagnostics = Object.freeze({snapshot:collect, latest, correlate, invalidate,
    begin(trace) {
      const passive = snapshot();
      // Include panel reopens on this route. A passive snapshot on its own
      // has no attempts to retain.
      const previous = latest();
      const retry = !!previous?.executionDiagnostics;
      const prior = retry ? [...previous.previousAttempts,previous.executionDiagnostics] : [];
      const historyLimit = 3;
      const omitted = retry ? {...previous.historyOmitted} : {attempts:0,events:0,surfaceChanges:0};
      if (prior.length > historyLimit) {
        const failure = prior.find(entry => entry.failed);
        const index = prior[1] === failure ? 2 : 1;
        const [drop] = prior.splice(index,1);
        omitted.attempts++;
        omitted.events += drop.events.length + drop.omitted;
        omitted.surfaceChanges += drop.surfaceChangesOmitted;
      }
      trace.report.attempt = retry ? previous.executionDiagnostics.attempt + 1 : 1;
      trace.report.completeness.snapshot = passive.status;
      route = location.pathname;
      recorded = {...passive.report, reportType:'recorded scan', schemaVersion:2, inspection:passive.status, historyLimit,
        historyOmitted:omitted,previousAttempts:prior,executionDiagnostics:trace.report};
      return recorded;
    }
  });
})(() => {
  'use strict';
  const d = globalThis.DiscordWiperDOM;
  if (globalThis.discordWiperActionInProgress?.()) return {status:'busy'};
  if (location.origin !== 'https://discord.com' || !/^\/channels(?:\/|$)/.test(location.pathname) || document.hidden) {
    return {status:'unavailable'};
  }

  const sampleLimit = 12;
  const rowLimit = 24;
  const nodeLimit = 512;
  let omittedNodeVisits = 0;
  const graph = [];
  const references = new WeakMap();
  const relationships = [];
  const parents = [];
  const identityRefs = new Map();
  function identityRef(id) {
    if (!id) return null;
    if (!identityRefs.has(id)) identityRefs.set(id, identityRefs.size + 1);
    return identityRefs.get(id);
  }
  // Preserve only reviewed UI vocabulary. All other strings, including unknown
  // class stems, attribute names, and accessibility labels, stay in the tab.
  const tags = new Set(('a aside article blockquote body button dd div dl dt em footer foreignObject form h1 h2 h3 h4 header img input ' +
    'label li main nav ol p section small span strong svg time title ul use').split(' '));
  const classStems = new Set(('account accountContainer accountPanel accountProfilePopoutWrapper actions activityPanel app avatar avatarDecoration ' +
    'avatarHoverTarget avatarStack avatarWrapper banner botTag button buttonContainer buttonInner buttonSection buttons channel ' +
    'channelAvatar channelIcon channelTextArea chat chatContent childWrapper clickTarget clickable closeButton ' +
    'compact container content contentWrapper controlButton controls defaultColor description divider embed ' +
    'forumOrHome forwardedMessage groupStart guildIcon header headerText icon iconContainer iconWrapper inner ' +
    'interactive layout link linkButton linkTop listItem main mainContent markup mask member memberInner ' +
    'menu message messageContent messageListItem messagesWrapper modeSelected name nameTag panel panels ' +
    'reaction reactionBtn reactionCount reactionInner reactionMe reactions replyBadge repliedMessage row ' +
    'scroller scrollerContent scrollerInner section selected selectedRow side sidebar sidebarList status ' +
    'statusWrapper systemMessage threadSidebar threadStarterMessage timestamp timestampInline title toolbar ' +
    'topic typeDefault unread userArea userPanel username userSettings voicePanel withTagAsButton withTagless wrapper').split(' '));
  const labels = [
    'User area', 'Set Status', 'Your profile', 'Your account', 'User Settings', 'Channel header',
    'Show User Profile', 'Hide User Profile', 'Messages', 'Direct Messages', 'Private Channels', 'Group DM', 'Group Direct Message',
    'Text', 'Text Channel', 'Text icon', 'Text Channel icon', 'Announcement', 'Announcement Channel', 'News Channel',
    'Public Thread', 'Private Thread', 'Thread', 'Forum', 'Forum Channel', 'Voice', 'Voice Channel', 'Voice Chat',
    'Stage Channel', 'More', 'More Options', 'More message actions', 'Edit Message', 'Delete Message', 'Delete',
    'Message deleted', 'Message deleted.', 'Message deleted!', 'Add Reaction', 'Reply', 'Forward', 'Send a gift',
    'Mute', 'Deafen', 'Start Voice Call', 'Start Video Call', 'Pinned Messages', 'Add Friends to DM',
    'Show Member List', 'Hide Member List', 'Search', 'Inbox', 'Help'
  ];
  const roles = new Set(('alert application button checkbox complementary dialog document feed group heading img link list ' +
    'listbox listitem log main menu menuitem menuitemcheckbox menuitemradio navigation none option presentation region ' +
    'search status tab tablist textbox toolbar tooltip tree treeitem').split(' '));
  const relations = ['aria-activedescendant','aria-controls','aria-describedby','aria-details','aria-labelledby','aria-owns'];
  const flags = ['aria-checked','aria-disabled','aria-expanded','aria-hidden','aria-modal','aria-pressed','aria-selected','contenteditable'];
  const fields = [
    'alt','aria-description','aria-label','aria-live','aria-roledescription','aria-current','aria-haspopup','data-list-id',
    'data-list-item-id','data-message-id','data-user-id','data-author-id','data-channel-id','data-guild-id','data-testid',
    'datetime','disabled','href','hidden','id','inert','role','src','srcset','style','tabindex','title','type','loading',
    ...relations, ...flags
  ];
  const idStems = ['chat-messages', 'message-username', 'message-timestamp', 'message-content', 'message-accessories',
    'message-reactions', 'actions', 'message-actions', 'popout', 'uid'];
  const idPattern = value => {
    const stem = idStems.find(prefix => value.startsWith(prefix + '-'));
    if (!stem) return /^\d{15,22}$/.test(value) ? '<id>' : '<redacted>';
    const rest = value.slice(stem.length + 1);
    if (/^\d{15,22}-\d{15,22}$/.test(rest)) return stem + '-<id>-<id>';
    return stem + (/^\d{15,22}$/.test(rest) ? '-<id>' : '-<redacted>');
  };
  const uiLabel = value => labels.find(label => label.toLowerCase() === value?.trim().toLowerCase()) || '<redacted>';

  function routePattern(path) {
    if (/^\/channels\/@me\/?$/.test(path)) return '/channels/@me';
    if (/^\/channels\/@me\/\d{15,22}\/?$/.test(path)) return '/channels/@me/<id>';
    if (/^\/channels\/\d{15,22}\/\d{15,22}\/?$/.test(path)) return '/channels/<id>/<id>';
    if (/^\/channels\/\d{15,22}\/\d{15,22}\/\d{15,22}\/?$/.test(path)) return '/channels/<id>/<id>/<id>';
    if (/^\/channels\/@me\/\d{15,22}\/\d{15,22}\/?$/.test(path)) return '/channels/@me/<id>/<id>';
    return '/channels/<redacted>';
  }
  function urlPattern(value) {
    if (!value || !URL.canParse(value, location.href)) return '<redacted>';
    const url = new URL(value, location.href);
    if (url.origin === location.origin) {
      if (/^\/channels(?:\/|$)/.test(url.pathname)) return routePattern(url.pathname);
      if (/^\/users\/\d{15,22}\/?$/.test(url.pathname)) return '/users/<id>';
      if (url.pathname.startsWith('/assets/')) return '/assets/<redacted>';
    }
    if (['https://cdn.discordapp.com','https://media.discordapp.net'].includes(url.origin)) {
      if (/^\/avatars\/\d{15,22}\//.test(url.pathname)) return 'Discord CDN /avatars/<id>/<asset>';
      if (/^\/guilds\/\d{15,22}\/users\/\d{15,22}\/avatars\//.test(url.pathname)) {
        return 'Discord CDN /guilds/<id>/users/<id>/avatars/<asset>';
      }
      if (url.pathname.startsWith('/embed/avatars/')) return 'Discord CDN /embed/avatars/<asset>';
      if (url.pathname.startsWith('/emojis/')) return 'Discord CDN /emojis/<asset>';
    }
    return '<redacted>';
  }
  function timestampPattern(value) {
    if (!Number.isFinite(Date.parse(value))) return 'unparseable';
    return /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? 'offset-bearing' : 'no explicit offset';
  }
  function attributePattern(el, name) {
    const value = el.getAttribute(name);
    if (name === 'id') return idPattern(value);
    if (name === 'href' || name === 'src') return urlPattern(value);
    if (name === 'datetime') return timestampPattern(value);
    if (name === 'aria-label' || name === 'aria-roledescription') return uiLabel(value);
    if (name === 'role') return roles.has(value) ? value : '<redacted>';
    if (name === 'data-list-id') return value === 'chat-messages' ? value : '<redacted>';
    if (name === 'data-list-item-id') {
      if (/^(?:channels|chat-messages|guildsnav)___\d{15,22}$/.test(value)) return value.split('___')[0] + '___<id>';
    }
    if (name.startsWith('data-') && name.endsWith('-id')) return idPattern(value);
    if (flags.includes(name) && ['true','false','mixed','plaintext-only'].includes(value)) return value;
    if (name === 'aria-current' && ['page','true','false'].includes(value)) return value;
    if (name === 'aria-haspopup' && ['true','false','menu','listbox','tree','grid','dialog'].includes(value)) return value;
    if (name === 'tabindex' && ['0','-1'].includes(value)) return value;
    return '<present>';
  }
  function classPattern(value) {
    if (classStems.has(value)) return value;
    const stem = /^([a-zA-Z]+)_[\w-]+$/.exec(value)?.[1];
    return classStems.has(stem) ? stem + '_*' : '<redacted>';
  }
  function describe(el) {
    if (!el) return null;
    if (references.has(el)) return references.get(el);
    if (graph.length >= nodeLimit) {
      omittedNodeVisits++;
      return null;
    }
    const ref = graph.length + 1;
    references.set(el, ref);
    const tag = tags.has(el.localName) ? el.localName : '<other>';
    const node = {ref, tag, visible:d.shown(el), classes:[...new Set([...el.classList].map(classPattern))], attributes:{}};
    graph.push(node);
    for (const name of fields.filter(name => el.hasAttribute(name))) {
      if (relations.includes(name)) {
        const tokens = el.getAttribute(name).trim().split(/\s+/).filter(Boolean);
        const links = tokens.slice(0, sampleLimit).map(token => ({pattern:idPattern(token)}));
        node.attributes[name] = {count:tokens.length, links};
        relationships.push({tokens:tokens.slice(0, sampleLimit), links});
      } else {
        node.attributes[name] = attributePattern(el, name);
      }
    }
    node.otherAttributeCount = el.attributes.length - Object.keys(node.attributes).length - Number(el.hasAttribute('class'));
    if (tag === 'svg') {
      const title = el.querySelector(':scope > title');
      if (title) node.svgTitle = uiLabel(title.textContent);
    }
    if (tag === 'a' || tag === 'img') {
      node.accountRef = identityRef(d.account(el));
      node.suppliesAccountId = node.accountRef !== null;
    }
    const message = d.rowId.exec(el.id);
    if (message) {
      node.channelRef = identityRef(message[1]);
      node.messageRef = identityRef(message[2]);
    } else {
      const part = /^message-(?:username|content|timestamp|accessories|reactions)-(\d{15,22})$/.exec(el.id);
      if (part) node.messageRef = identityRef(part[1]);
    }
    parents.push({node, parent:el.parentElement});
    return ref;
  }
  function sample(elements) {
    const unique = [...new Set(elements)];
    return {count:unique.length, nodes:unique.slice(0, sampleLimit).map(el => describe(el))};
  }
  function check(read) {
    try {
      return {result:'matched', value:read()};
    } catch (error) {
      return {result:'failed', reason:error instanceof d.EvidenceError ? error.message : 'An evidence check failed.'};
    }
  }
  const outcome = ({result,reason}) => reason ? {result,reason} : {result};
  const select = (root, selector) => root ? d.all(root, selector) : [];
  const controls = 'button,[role="button"]';
  const accountCandidates = select(document, d.panelSelector);
  const panelMatches = d.accountPanels();
  const accountCheck = check(d.currentAccount);
  const settingsControls = select(document, d.settingsSelector);
  const accountRegions = [...new Set([
    ...accountCandidates,
    ...select(document, 'aside,[class*="accountPanel_"],[class*="userPanel_"],[class*="userArea_"]'),
    ...settingsControls.map(el => el.parentElement?.parentElement).filter(Boolean)
  ])];
  const account = {
    check:outcome(accountCheck),
    panelCandidates:sample(accountCandidates),
    matchedPanels:sample(panelMatches),
    settingsControls:sample(settingsControls),
    verifiedProfile:describe(accountCheck.value?.self),
    regions:sample(accountRegions),
    panels:accountRegions.slice(0, sampleLimit).map(panel => {
      const matches = d.profileControls(panel);
      const self = matches.wrappers[0] || matches.explicit[0] || d.single(matches.maskedAvatars);
      return {
        node:describe(panel),
        panelSelector:!panel.matches(d.panelSelector) ? 'unmatched' : panelMatches.includes(panel) ? 'matched' :
          d.shown(panel) ? 'excluded by containing region' : 'hidden',
        directChildren:sample(panel.children),
        stripCandidates:sample(select(panel, d.stripSelector)),
        matchedStrips:sample(matches.strips),
        stripEvidence:select(panel,d.stripSelector).slice(0, sampleLimit).map(strip => ({
          node:describe(strip), visibleSettings:sample(d.visible(strip,d.settingsSelector))
        })),
        profileCandidates:sample(select(panel, d.profileSelector)),
        matchedExplicitProfiles:sample(matches.explicit),
        wrapperCandidates:sample(select(panel, d.wrapperSelector)),
        matchedWrappers:sample(matches.wrappers),
        matchedMaskedAvatars:sample(matches.maskedAvatars),
        controls:sample(select(panel, controls + ',[tabindex],[aria-haspopup]')),
        identityCandidates:sample(select(panel, 'img,a[href]')),
        selectorIdentitySources:sample(self ? d.accountSources(self,matches.explicit,matches.wrappers).sources : [])
      };
    })
  };

  const route = d.activeRoute();
  const [,guild,channel] = route || [];
  const historyMatches = d.visible(document, d.historySelector);
  const list = d.single(historyMatches);
  const main = list?.closest('main,[role="main"]');
  const navMatches = route ? d.selectedLinks(guild, channel, main) : [];
  const navCandidates = route ? select(document, 'a[href^="/channels/"]').filter(el => {
    const path = new URL(el.href, location.href).pathname;
    const base = '/channels/' + guild + '/' + channel;
    return path === base || path.startsWith(base + '/');
  }) : [];
  const navRoots = select(document, 'nav,[role="navigation"]');
  const selected = '[aria-current="page"],[aria-selected="true"],[class*="modeSelected_"],[class*="selected_"]';
  const scope = check(d.scope);
  const mainRegions = select(document, 'main,[role="main"]');
  const historyCandidates = select(document, d.historySelector + ',[data-list-id="chat-messages"],[class*="scrollerInner_"],[role="log"]')
    .concat(mainRegions.flatMap(region => select(region, 'ol,[role="list"]')));
  const headers = main ? d.headerRegions(main,list) : [];
  const dmHeader = d.dmHeaderEvidence(main,headers);
  const headerCandidates = select(document,d.headerSelector);
  const sampledHeaders = [...new Set([...headers,...headerCandidates])].slice(0,sampleLimit);
  // Index IDs once so a duplicate never looks like a unique relationship.
  const targets = new Map();
  for (const el of select(document, '[id]')) {
    const match = targets.get(el.id);
    if (match) match.count++;
    else targets.set(el.id, {el, count:1});
  }

  // These observations never supply a name to the matcher. Compare only the
  // profile vocabulary and never export the underlying text or ID references.
  function profileWord(value) {
    if (value == null) return 'absent';
    if (!value.trim()) return 'empty';
    switch (uiLabel(value)) {
      case 'Show User Profile': return 'show';
      case 'Hide User Profile': return 'hide';
      default: return 'other';
    }
  }
  function labelLinks(el, attribute) {
    const tokens = (el.getAttribute(attribute) || '').trim().split(/\s+/).filter(Boolean);
    return {count:tokens.length, links:tokens.slice(0,sampleLimit).map(token => {
      const match = targets.get(token);
      if (!match || match.count !== 1) return {target:match ? 'duplicate' : 'missing'};
      const target = match.el;
      const visible = d.shown(target);
      return {target:el.contains(target) ? 'inside' : 'external', node:describe(target),
        tooltip:target.matches('[role="tooltip"]'), visible,
        text:visible ? profileWord(target.innerText) : 'unavailable'};
    })};
  }
  function profileCandidate(el) {
    const label = profileWord(el.getAttribute('aria-label'));
    const title = profileWord(el.getAttribute('title'));
    const description = profileWord(el.getAttribute('aria-description'));
    const visible = d.shown(el);
    const text = visible ? profileWord(el.innerText) : 'unavailable';
    const labelledBy = labelLinks(el,'aria-labelledby');
    const describedBy = labelLinks(el,'aria-describedby');
    const source = el.hasAttribute('aria-labelledby') ? 'aria-labelledby' :
      el.hasAttribute('aria-label') ? 'aria-label' : 'innerText';
    const words = [label,title,description,text,...labelledBy.links.map(link => link.text),...describedBy.links.map(link => link.text)]
      .filter(word => word === 'show' || word === 'hide' || word === 'other');
    const agreement = words.length < 2 || words.every(word => word === 'other') ? 'unknown' :
      words.every(word => word === words[0]) ? 'agree' : 'disagree';
    return {node:describe(el), toolbar:describe(el.closest(d.toolbarSelector)),
      visible, disabled:!!el.closest(':disabled,[aria-disabled="true"],[inert]'),
      source, label, title, description, text, labelledBy, describedBy, agreement,
      rejection:dmHeader.rejection(el)};
  }
  function profileInspection() {
    const {primary, sibling, toolbars, toggles} = dmHeader;
    if (!primary) return {result:'no unique header'};
    // Sample controls before decorated wrappers and labelled icons.
    const candidates = [...new Set([
      ...select(primary,controls + ',a[href],[tabindex]'),
      ...select(primary,'[aria-labelledby],[aria-describedby],[aria-description],[aria-label],[title]')
    ])];
    return {
      placement:sibling ? 'sibling' : 'content',
      requiredToolbars:sample(toolbars),
      result:toggles.length > 1 ? 'multiple matches' : toggles.length ? 'one match' : 'no match',
      count:candidates.length, omitted:Math.max(0,candidates.length - sampleLimit),
      candidates:candidates.slice(0,sampleLimit).map(profileCandidate)
    };
  }
  const conversation = {
    check:outcome(scope),
    route:routePattern(location.pathname),
    routeFamily:route ? guild === '@me' ? 'DM route' : 'Server route' : 'Other Discord channels view',
    navRoots:sample(navRoots),
    routeLinks:sample(navCandidates),
    selectedLinks:sample(navMatches),
    selectedNavigation:sample(navRoots.flatMap(nav => select(nav, selected))),
    routeLinkEvidence:navCandidates.slice(0, sampleLimit).map(link => ({
      node:describe(link),
      iconsAndArtwork:sample(select(link, 'svg,[role="img"],img')),
      channelTypes:d.channelIconNames(link).slice(0, sampleLimit).map(uiLabel)
    })),
    mainRegions:sample(mainRegions),
    histories:sample(historyCandidates),
    matchedHistories:sample(historyMatches),
    composers:sample(select(document, '[role="textbox"],[contenteditable="true"]')),
    matchedComposers:sample(main ? d.writableComposers(main) : []),
    headerCandidates:sample(headerCandidates),
    matchedHeaderRegions:sample(headers),
    headerControls:sample(headerCandidates.flatMap(region => select(region,controls + ',a[href],[tabindex]'))),
    headerEvidence:sampledHeaders.map(region => ({
      node:describe(region), matched:headers.includes(region), inMain:!!main?.contains(region), children:sample(region.children),
      controls:sample(select(region,controls + ',a[href],[tabindex]')),
      buttonLabels:select(region,controls).slice(0,sampleLimit).map(el => ({
        node:describe(el), visibleText:uiLabel(el.innerText), title:uiLabel(el.getAttribute('title'))
      })),
      artwork:sample(select(region,'svg,[role="img"],img')),
      identitySources:sample(select(region,'img,a[href^="/users/"]')),
      headings:sample(select(region,'h1,h2,h3,[role="heading"]'))
    })),
    primaryHeader:describe(dmHeader.primary),
    matchedDmProfileControls:sample(dmHeader.toggles),
    dmProfile:guild === '@me' ? profileInspection() : null
  };

  const exactRows = select(document, d.rows);
  const rowCandidates = select(document, d.rows + ',[id^="chat-messages-"],[class*="messageListItem_"],' +
    '[data-list-id="chat-messages"] [role="listitem"],[data-list-id="chat-messages"] > li');
  const rowIds = new Map();
  for (const row of select(list, d.rows)) rowIds.set(row.id, (rowIds.get(row.id) || 0) + 1);
  const exclusions = {};
  // Reserve sample slots for rarer structures even if they occur late in history.
  const priority = new Set();
  for (const selector of ['[id^="message-reactions-"]', d.messageWrapper + '[aria-labelledby]']) {
    const candidates = rowCandidates.filter(row => {
      const match = row.querySelector(selector);
      return match && (selector.startsWith('[id') || !row.querySelector('[id^="message-username-"]'));
    });
    for (const row of candidates.slice(0, 6)) priority.add(row);
  }
  for (const row of rowCandidates) {
    if (priority.size >= rowLimit) break;
    priority.add(row);
  }
  const rows = rowCandidates.filter(row => priority.has(row)).map(row => {
    const [,rowChannel,id] = d.rowId.exec(row.id) || [];
    const rowScope = scope.value || {list, channel};
    let exclusion;
    const verification = check(() => {
      if (!rowScope.list) exclusion = 'Row identity or history';
      else return d.rowInfo(row, rowScope, reason => { exclusion = reason; });
    });
    const {headers,timestamps} = id ? d.rowSelectors(row,id) : {headers:[],timestamps:[]};
    const reason = list?.contains(row) && rowIds.get(row.id) > 1 ? 'Duplicate row identity' : verification.reason || exclusion;
    if (reason) exclusions[reason] = (exclusions[reason] || 0) + 1;
    const host = {row,id};
    const reactions = d.reactions(host);
    const chips = [...reactions.readings.keys()].filter(control => control.hasAttribute('aria-pressed'));
    const buttons = select(row, controls + ',[role="menuitem"]');
    const more = d.inspectMore(host);
    const reactionCandidates = d.reactionSelector + ',[class*="reactions_"],[class*="reactionInner_"]';
    const reactionButtons = buttons.filter(el => el.hasAttribute('aria-pressed') || el.closest(reactionCandidates));
    return {
      node:describe(row),
      matchesRowSelector:row.matches(d.rows),
      channelMatchesRoute:rowChannel && channel ? rowChannel === channel : null,
      check:reason ? {result:'excluded',reason} : {result:scope.value ? 'matched' : 'row evidence only'},
      headerCandidates:sample(select(row, '[id^="message-username-"],[class*="username_"],h2,h3')),
      matchedHeaders:sample(headers),
      labelOwners:sample(select(row, d.messageWrapper + '[aria-labelledby]')),
      verifiedAuthorRow:describe(verification.value?.authorRow),
      verifiedAuthorHeader:describe(verification.value?.header),
      verifiedAuthorRef:identityRef(verification.value?.author),
      avatarCandidates:sample(select(row, 'img[class*="avatar"],a[href^="/users/"]')),
      timestampCandidates:sample(select(row, 'time,[id^="message-timestamp-"]')),
      matchedTimestamps:sample(timestamps),
      reactions:{
        groups:sample(select(row, reactionCandidates)),
        matchedGroups:sample(reactions.groups),
        simplifiedPresentations:reactions.simplified.length,
        groupContents:select(row, reactionCandidates).slice(0, sampleLimit).map(group => ({
          node:describe(group), children:sample(group.children),
          stateAndArtwork:sample(select(group, '[role],[aria-label],[aria-pressed],[aria-checked],img,svg'))
        })),
        addControls:sample(reactionButtons.filter(el => el.closest(d.addReaction))),
        controls:sample(reactionButtons),
        artwork:sample(reactionButtons.slice(0, sampleLimit).flatMap(el => select(el,'img,svg'))),
        matchedControls:sample(chips),
        check:reactions.reasons.size ? {result:'failed', reason:[...reactions.reasons][0]} : {result:'matched'},
        reasons:[...reactions.reasons],
        incomplete:reactions.reasons.size > 0,
        excludedControls:reactionButtons.filter(control => !chips.includes(control)).slice(0, sampleLimit).map(control => {
          let reason = 'Reaction structure or row binding could not be verified.';
          if (control.closest(d.addReaction)) reason = 'Add Reaction control.';
          else if (!d.shown(control)) reason = 'Reaction control is hidden.';
          else if (control.matches(controls) && d.reactionPlacement(host,control)) reason = 'Reaction selected state could not be verified.';
          return {node:describe(control), reason};
        }),
        chips:chips.slice(0, sampleLimit).map(control => {
          const chip = reactions.readings.get(control);
          let reason = chip.reason || null;
          if (!reason && !chip.enabled) reason = 'Reaction control is disabled.';
          else if (!reason && chip.pressed === 'false') reason = 'Reaction is unselected.';
          return {node:describe(control), identity:chip.identityClass || null, animating:chip.animating === true,
            selection:chip.reason ? 'uncertain' : chip.pressed === 'true' ? 'selected' : 'unselected',
            variant:chip.variant || null, enabled:d.enabled(control),
            reason:reason || chip.blockedReason || null};
        }),
        ambiguousSelectedIdentity:reactions.ambiguousSelectedIdentity
      },
      actions:{
        candidates:sample(buttons),
        rowOwnedEnabled:sample(d.controls(host)),
        matchedMore:sample(more.opener ? [more.opener] : []),
        moreVisibility:more.counts
      }
    };
  });
  const surfaces = d.visible(document,d.surfaces);
  const feedback = d.visible(document,d.feedback);
  const actions = {
    surfaces:sample(surfaces),
    currentSurfaceControls:sample(surfaces.slice(0, sampleLimit).flatMap(surface =>
      d.surfaceControls(surface, controls + ',[role="menuitem"],[role="heading"],h1,h2,h3'))),
    feedback:sample(feedback)
  };
  // Follow message-specific labels on sampled wrappers, including headers outside
  // the row sample. Other accessibility edges only point to already reported nodes.
  for (const row of priority) {
    for (const wrapper of select(row, d.messageWrapper + '[aria-labelledby]').slice(0, sampleLimit)) {
      const tokens = wrapper.getAttribute('aria-labelledby').trim().split(/\s+/).slice(0, sampleLimit);
      for (const token of tokens) {
        if (/^message-(?:username|content|timestamp)-\d{15,22}$/.test(token)) {
          const match = targets.get(token);
          if (match?.count === 1) describe(match.el);
        }
      }
    }
  }
  // Newly described parents append their own parent to this queue, up to body.
  for (const {node,parent} of parents) node.parent = parent && node.tag !== 'body' ? describe(parent) : null;
  for (const {tokens,links} of relationships) {
    tokens.forEach((token,index) => {
      const match = targets.get(token);
      links[index].targetPresent = !!match;
      links[index].targetCount = match?.count || 0;
      links[index].node = match?.count === 1 ? references.get(match.el) || null : null;
    });
  }
  return {
    status:'complete',
    report:{
      schemaVersion:2, limits:{nodesPerSample:sampleLimit, rows:rowLimit, nodes:nodeLimit}, omittedNodeVisits,
      account, conversation, messages:{candidates:rowCandidates.length, selectorMatches:exactRows.length,
        omitted:rowCandidates.length - rows.length, excludedInSample:exclusions, rows}, actions, nodes:graph
    }
  };
});
