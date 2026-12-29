// Runs in Chrome's isolated world. All evidence comes from rendered Discord UI.
(() => {
  'use strict';
  const rows = 'li[id^="chat-messages-"]';
  const rowId = /^chat-messages-(\d{15,22})-(\d{15,22})$/;
  const historySelector = 'ol[data-list-id="chat-messages"]';
  const panelSelector = '[aria-label="User area" i],section[class*="panels_"]';
  const stripSelector = ':scope > div[class^="container_"],:scope > div[class*=" container_"]';
  const profileSelector = '[aria-label="Set Status" i],[aria-label="Your profile" i],[aria-label="Your account" i]';
  const settingsSelector = 'button[aria-label="User Settings" i],[role="button"][aria-label="User Settings" i]';
  const wrapperSelector = '[class^="avatarWrapper_"],[class*=" avatarWrapper_"]';
  const avatarSelector = 'img[class^="avatar_"],img[class*=" avatar_"]';
  const maskedAvatarSelector = ':scope :is(svg[class^="mask_"],svg[class*=" mask_"]) ' +
    ':is([class^="avatarStack_"],[class*=" avatarStack_"]) > :is(' + avatarSelector + ')';
  const messageWrapper = ':scope > div:is([class^="message_"],[class*=" message_"])';
  const composerSelector = '[role="textbox"][contenteditable="true"]';
  const chipSelector = '[class^="reaction_"],[class*=" reaction_"]';
  const reactionSelector = chipSelector + ',[id^="message-reactions-"]';
  const surfaces = '[role="menu"],[role="dialog"],[aria-modal="true"]';
  const nested = '[id^="message-content-"],[id^="message-accessories-"],[class*="repliedMessage_"],blockquote,article';
  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const single = items => items.length === 1 ? items[0] : null;
  const shown = el => !!el?.isConnected && el.checkVisibility({visibilityProperty: true, opacityProperty: true}) && !!el.getClientRects().length;
  const visible = (root, selector) => all(root, selector).filter(shown);
  const enabled = el => shown(el) && !el.closest(':disabled,[aria-disabled="true"],[inert]');
  class EvidenceError extends Error {}
  const reject = (reason,comparison,row) => {
    throw Object.assign(new EvidenceError(reason),{comparison,row});
  };
  const label = el => (el.getAttribute('aria-label') || el.textContent).trim();

  // Only account-bearing avatar paths and profile links count. Default avatars,
  // group icons, nicknames, arbitrary image URLs and avatar pixels convey no ID.
  function account(el) {
    const src = el.tagName === 'A' ? el.href : el.currentSrc || el.src;
    if (!src || !URL.canParse(src, location.href)) return;
    const url = new URL(src, location.href);
    if (url.origin === location.origin && el.tagName === 'A') return /^\/users\/(\d{15,22})\/?$/.exec(url.pathname)?.[1];
    if (el.tagName === 'IMG' && ['https://cdn.discordapp.com','https://media.discordapp.net'].includes(url.origin)) {
      return /^\/(?:avatars\/|guilds\/\d{15,22}\/users\/)(\d{15,22})\/(?:avatars\/)?(?:a_)?[a-f\d]+\.(?:webp|png|gif|jpe?g)$/i.exec(url.pathname)?.[1];
    }
  }
  // A much smaller language than account(): canonical global avatar URLs
  // only. Reject normalization, credentials, ports, fragments and unreviewed
  // parameters. Keep origin, account and the entire asset key together.
  function avatarResource(src) {
    if (!src || !URL.canParse(src)) return;
    const url = new URL(src);
    if (!['https://cdn.discordapp.com','https://media.discordapp.net'].includes(url.origin) ||
        src !== url.origin + url.pathname + url.search ||
        (url.search && !/^\?size=(?:16|32|64|128|256|512|1024|2048|4096)$/.test(url.search))) return;
    const match = /^\/avatars\/(\d{15,22})\/((?:a_)?[a-f\d]+)\.(webp|png|gif)$/.exec(url.pathname);
    if (!match) return;
    const [,id,key,format] = match;
    const animated = key.startsWith('a_');
    if (format === 'gif' && !animated) return;
    return {id,key,animated,format,origin:url.origin};
  }
  // A decoration never supplies an account. Only size may vary on the
  // exact same canonical preset, with separate presentation proof in the DOM.
  function decorationResource(src) {
    const match = /^https:\/\/cdn\.discordapp\.com\/avatar-decoration-presets\/((?:a_)?[a-f\d]+)\.png(?:\?size=(?:16|32|64|128|256|512|1024|2048|4096))?$/.exec(src);
    return match && {key:match[1],format:'png'};
  }
  // Only the rendering size may vary. Require byte-for-byte canonical
  // spelling before considering either of these presentation families.
  function presentationResource(src) {
    const match = /^(https:\/\/(?:(?:cdn\.discordapp\.com|media\.discordapp\.net)\/avatar-decoration-presets\/(?:a_)?[a-f\d]+\.(?:png|webp)|discord\.com\/assets\/[a-f\d]{16,64}\.webp))(?:\?size=(?:16|32|64|128|256|512|1024|2048|4096))?$/.exec(src);
    return match?.[1];
  }
  function identity(elements) {
    const ids = new Set(elements.map(account).filter(Boolean));
    if (ids.size > 1) reject('Conflicting account identities in the visible UI. Scan stopped.');
    return Array.from(ids)[0];
  }
  function accountPanels() {
    return visible(document, panelSelector).filter(el =>
      !el.closest('main,[role="main"],nav,[role="navigation"],' + surfaces + ',' + rows + ',' + nested));
  }
  function profileControls(panel) {
    const explicit = visible(panel, profileSelector);
    // The panels section can also contain voice participants and activity artwork.
    // Only the account strip containing User Settings can supply an avatar wrapper.
    const strips = visible(panel, stripSelector).filter(strip => visible(strip, settingsSelector).length === 1);
    const wrappers = strips.flatMap(strip => visible(strip, wrapperSelector));
    const maskedAvatars = strips.flatMap(strip => visible(strip, maskedAvatarSelector));
    return {explicit, strips, wrappers, maskedAvatars};
  }
  function currentAccount() {
    const panels = accountPanels();
    const panel = single(panels);
    if (!panel) reject((panels.length ? 'Multiple account panels are visible.' : 'The account panel was not found.') +
      ' Open the desktop layout with your lower-left account controls visible.');
    const {explicit, strips, wrappers, maskedAvatars} = profileControls(panel);
    if (strips.length > 1 || visible(panel, settingsSelector).length > 1 || maskedAvatars.length > 1) {
      reject('The account panel has competing account strips or avatars. Scan stopped.');
    }
    if (explicit.length > 1 || wrappers.length > 1 ||
        (explicit.length && wrappers.length && !explicit[0].contains(wrappers[0]) && !wrappers[0].contains(explicit[0]))) {
      reject('The account panel has multiple profile controls. Close extra profile or voice panels and scan again.');
    }
    const masked = single(maskedAvatars);
    const profile = wrappers[0] || explicit[0];
    if (masked) {
      const strip = strips[0];
      const settings = single(visible(strip, settingsSelector));
      if (masked.closest(nested + ',' + surfaces + ',' + rows) || settings.contains(masked) ||
          (profile && !profile.contains(masked)) || visible(strip,avatarSelector).length !== 1) {
        reject('The account strip has ambiguous profile artwork. Scan stopped.');
      }
      identity(visible(strip, 'img,a[href^="/users/"]'));
    }
    const self = profile || masked;
    if (!self) reject('Account panel found. Its profile control could not be identified in this layout. Check that your avatar and User Settings are visible.');
    const {images, sources} = accountSources(self, explicit, wrappers);
    const operator = identity(sources);
    if (!operator) reject('Account profile found. ' + (images.length ? 'Its visible artwork supplies no account ID (default avatars can cause this).' :
      'It has no recognized profile link or visible avatar image.') + ' Ownership could not be verified.');
    return {panel, self, operator};
  }
  function accountSources(self, explicit, wrappers) {
    const profile = explicit[0] || self;
    const controls = [...new Set([self, profile])];
    const links = controls.flatMap(el => [...(el.matches('a') ? [el] : []), ...visible(el,'a[href^="/users/"]')]);
    const images = explicit.length ? visible(profile, 'img') : [];
    if (self.matches('img')) images.push(self);
    if (wrappers.length) images.push(...visible(self, avatarSelector));
    return {images, sources:[...links, ...images]};
  }
  function activeRoute() {
    return /^\/channels\/(@me|\d{15,22})\/(\d{15,22})(?:\/\d{15,22})?\/?$/.exec(location.pathname);
  }
  function selectedLinks(guild, channel, main) {
    return visible(document, 'a[href="/channels/' + guild + '/' + channel + '"]').filter(a =>
      !main?.contains(a) && !a.closest(surfaces + ',' + nested) && a.closest('nav,[role="navigation"]') && !!a.closest('[aria-current="page"],[aria-selected="true"],[class*="modeSelected_"],[class*="selected_"]'));
  }
  function writableComposers(main) {
    return visible(main, composerSelector).filter(el => !el.closest(rows) && enabled(el));
  }
  const toolbarDiv = 'div:is([class^="toolbar_"],[class*=" toolbar_"])';
  const toolbarSelector = '[role="toolbar"],' + toolbarDiv;
  const channelHeader = 'section[aria-label="Channel header" i]';
  const headerSelector = 'header,' + channelHeader + ',' + toolbarSelector;
  const outsideHeader = 'aside,nav,[role="navigation"],[role="complementary"],' + surfaces + ',' + nested + ',' + rows;
  function headerRegions(main, list) {
    const content = main.parentElement;
    const regions = visible(content, headerSelector).filter(bar =>
      !list.contains(bar) && !bar.closest(outsideHeader) &&
      (bar.closest('main,[role="main"]') === main || bar.closest('header,' + channelHeader)?.parentElement === content));

    // Test 9 placed the header and the active history in separate direct children of one chat.
    const chat = content.parentElement;
    const contentSelector = 'div:is([class^="content_"],[class*=" content_"])';
    if (!main.matches('main:is([class^="chatContent_"],[class*=" chatContent_"])') ||
        !content.matches(contentSelector) || !chat?.matches('div:is([class^="chat_"],[class*=" chat_"])')) return regions;
    if (main.closest(outsideHeader) || single(visible(chat,':scope > ' + contentSelector)) !== content ||
        single(visible(chat,'main,[role="main"]')) !== main) return [];

    const siblings = visible(chat,':scope > div:not([role]) > ' + channelHeader)
      .filter(el => el.parentElement !== content && !el.closest(outsideHeader));
    if (!siblings.length) return regions;
    const header = single(siblings);
    if (!header || header.parentElement !== content.previousElementSibling) return [];
    const toolbars = visible(header,':scope > ' + toolbarDiv + ',:scope > div:not([role]) > ' + toolbarDiv)
      .filter(el => !el.closest(outsideHeader));
    return [...regions,header,...toolbars];
  }
  // Return the first failed check so inspection and verification use the same rules.
  function profileToggleRejection(button) {
    if (button.closest(outsideHeader)) return 'excluded region';
    if (button.closest('[aria-hidden="true"],[inert]')) return 'aria-hidden or inert';
    const toggle = /^(?:Show|Hide) User Profile$/i;
    const name = button.getAttribute('aria-label');
    if (!button.hasAttribute('aria-labelledby') && name !== null) {
      return toggle.test(name.trim()) ? null : 'unrecognized aria-label';
    }
    // Text on a header button can also be a participant's name. Require a
    // toolbar toggle with the corresponding expanded state for text-derived names.
    if (!button.closest(toolbarSelector)) return 'text outside toolbar';
    let source = button;
    if (button.hasAttribute('aria-labelledby')) {
      const id = button.getAttribute('aria-labelledby').trim();
      if (!id || /\s/.test(id)) return 'expected one label reference';
      source = document.getElementById(id);
      if (!source) return 'missing label target';
      if (!button.contains(source)) return 'external label target';
      if (!shown(source)) return 'hidden label target';
      if (!uniqueId(source)) return 'duplicate label ID';
    }
    const text = source.innerText?.trim();
    if (!toggle.test(text)) return 'unrecognized label text';
    if (name !== null && name.trim().toLowerCase() !== text.toLowerCase()) return 'conflicting labels';
    return button.getAttribute('aria-expanded') === (/^Hide/i.test(text) ? 'true' : 'false') ?
      null : 'missing or inconsistent expanded state';
  }
  function dmHeaderEvidence(main, regions) {
    const headers = regions.filter(el => el.matches('header,' + channelHeader));
    const candidates = headers.length ? headers : regions;
    const primary = single(candidates.filter(el => !candidates.some(parent => parent !== el && parent.contains(el))));
    if (!primary) return {primary:null, toggles:[]};
    const buttons = 'button,[role="button"]';
    const sibling = !main.parentElement.contains(primary);
    // headerRegions includes only the depth-checked toolbars from this sibling section.
    const toolbars = sibling ? regions.filter(el => el !== primary && primary.contains(el)) : [];
    const toolbar = single(toolbars);
    function rejection(el) {
      if (!el.matches(buttons)) return 'not a button';
      if (!shown(el)) return 'not visible';
      if (sibling) {
        if (!toolbar) return toolbars.length ? 'multiple bound toolbars' : 'no bound toolbar';
        if (!toolbar.contains(el) || el === toolbar) return 'outside bound toolbar';
        if (el.closest(toolbarSelector) !== toolbar) return 'different toolbar owner';
        if (el.closest('header,' + channelHeader) !== primary) return 'different header owner';
      }
      return profileToggleRejection(el);
    }
    const root = sibling ? toolbar : primary;
    const toggles = root ? all(root,buttons).filter(el => rejection(el) === null) : [];
    return {primary, toggles, sibling, toolbars, rejection};
  }
  function channelIconNames(nav) {
    const icons = visible(nav, 'svg').filter(svg => !svg.closest('button,[role="button"]'));
    // An SVG title describes the visible icon but has no layout box of its own.
    return icons.flatMap(svg => {
      const graphic = svg.parentElement.closest('[role="img"]');
      return [svg.getAttribute('aria-label'), svg.querySelector(':scope > title')?.textContent,
        graphic && nav.contains(graphic) && graphic !== nav ? graphic.getAttribute('aria-label') : ''];
    }).filter(Boolean).map(name => name.trim());
  }
  function scope(expectedKind) {
    const route = activeRoute();
    if (location.origin !== 'https://discord.com' || !route || document.hidden) reject('Open a conversation in the active Discord Web tab.');
    const [, guild, channel] = route;
    const kind = guild === '@me' ? 'one-to-one' : 'server-text';
    if (expectedKind !== undefined && expectedKind !== kind) reject('Conversation type mismatch. Select the type of the open Discord conversation and scan again.');
    const list = single(visible(document, historySelector));
    const main = list?.closest('main,[role="main"]');
    if (!main || list.closest('[role="dialog"],aside')) reject('Cannot identify one primary message history. Close extra panes and scan again.');
    const nav = single(selectedLinks(guild, channel, main));
    if (!nav) reject('The sidebar has no unique selected link for this conversation. Open the sidebar and select the conversation directly.');
    const {panel, self, operator} = currentAccount();
    const composer = single(writableComposers(main));
    if (!composer) reject('Conversation access changed or its writable message box is unavailable.','access mismatch');
    let peer = null;
    if (guild === '@me') {
      peer = identity(visible(nav, 'img,a[href^="/users/"]'));
      if (!peer || peer === operator) reject('The selected DM sidebar entry has no distinct peer account ID. Open a one-on-one DM with its sidebar visible.','account or ownership mismatch');
      const regions = headerRegions(main,list);
      const headerAccount = identity(regions.flatMap(region => visible(region,'img,a[href^="/users/"]')));
      if (headerAccount && headerAccount !== peer) reject('The DM header and selected sidebar peer disagree. Scan stopped.');
      const groupLabel = /\bgroup (?:dm|direct message)s?\b/i;
      const groupEvidence = [nav,...regions].some(region => {
        const markers = visible(region,'[aria-label],h1,h2,[role="heading"]').filter(el =>
          !el.closest('button,[role="button"]'));
        return (region === nav && groupLabel.test(nav.innerText)) ||
          [region,...markers].some(el => groupLabel.test(el.getAttribute('aria-label') || '')) ||
          markers.some(el => el.matches('h1,h2,[role="heading"]') && groupLabel.test(el.innerText)) ||
          channelIconNames(region).some(name => groupLabel.test(name));
      });
      if (groupEvidence) reject('Group DM evidence is visible. Only one-on-one DMs are supported.');
      const {primary,toggles} = dmHeaderEvidence(main,regions);
      if (!primary) reject('Cannot verify a one-on-one DM. No unique conversation header could be bound to the active history.');
      if (!single(toggles)) reject('Cannot verify a one-on-one DM. The selected peer needs one identifiable user-profile toggle in the conversation header.');
    } else {
      const names = channelIconNames(nav);
      if (!names.length || !names.every(name => /^(?:Text|Text Channel|Text icon|Text Channel icon)$/i.test(name))) {
        reject((names.length ? 'The sidebar icon does not identify an ordinary text channel.' :
          'The selected sidebar entry has no readable channel-type icon.') + ' Open the channel directly with its sidebar visible.');
      }
    }
    return { list, nav, main, panel, self, composer, operator, peer, guild, channel, url: location.href,
      title: nav.getAttribute('aria-label') || nav.textContent.trim() || channel };
  }
  function sameScope(a, b) {
    return ['list','nav','main','panel','self','composer','operator','peer','guild','channel','url'].every(k => a[k] === b[k]);
  }
  const groupStart = '[class^="groupStart_"],[class*=" groupStart_"]';
  const groupBoundary = groupStart + ',[class^="divider_"],[class*=" divider_"],[role="separator"]';
  const localAuthorMarkers = '[id^="message-username-"],[class^="username_"],[class*=" username_"],' +
    avatarSelector + ',h2,h3,[role="heading"],[data-author-id],a[href^="/users/"]';

  // Read only what this row declares. A headerless row supplies no author by itself.
  function readRow(row, s, exclude) {
    const match = rowId.exec(row.id);
    if (!row.matches(rows) || !match || match[1] !== s.channel || !shown(row) || row.closest('ol') !== s.list || !s.list.contains(row) ||
        row.parentElement.closest(rows + ',' + nested + ',' + surfaces) || !uniqueId(row)) return exclude('Row identity or history');
    if (row.matches('[class*="systemMessage_"]') || visible(row,'[class*="botTag_"],[class*="threadStarterMessage_"],[class*="systemMessage_"]').length) return exclude('Special message type');
    const id = match[2];
    const {owned, headers, timestamps} = rowSelectors(row,id);
    const wrappers = all(row,messageWrapper);
    if (wrappers.length > 1) return exclude('Ambiguous message wrapper');
    const wrapper = single(wrappers);
    const labels = (wrapper?.getAttribute('aria-labelledby') || '').split(/\s+/);
    const authors = labels.filter(token => token.startsWith('message-username-'));
    const header = single(headers);
    if (!header && !authors.length) return exclude('Row-local author header');
    const stamp = single(timestamps);
    const time = Date.parse(stamp?.dateTime);
    if (!stamp || !Number.isFinite(time) || !/(?:Z|[+-]\d\d:\d\d)$/.test(stamp.dateTime)) return exclude('Original sent time');
    if (!header) {
      const authorHeaderId = single(authors);
      if (!authorHeaderId || !/^message-username-\d{15,22}$/.test(authorHeaderId) || !shown(wrapper) ||
          row.parentElement !== s.list || row.matches(groupBoundary + ',[data-author-id]') ||
          all(row, groupBoundary + ',' + localAuthorMarkers).some(owned) ||
          all(row, 'a[href]').some(link => owned(link) && account(link)) || row.querySelector(rows) ||
          !wrapper.contains(stamp) || stamp.id !== 'message-timestamp-' + id || !uniqueId(stamp) ||
          single(labels.filter(token => token.startsWith('message-timestamp-'))) !== stamp.id) {
        return exclude('Grouped author relationship');
      }
      return {row, id, wrapper, stamp, time, authorHeaderId};
    }
    if (!uniqueId(header) || (authors.length && single(authors) !== header.id)) return exclude('Row-local author header');
    if (!shown(stamp)) return exclude('Original sent time');
    const names = visible(header, '[class^="username_"],[class*=" username_"]').filter(owned);
    if (names.length > 1) return exclude('Ambiguous displayed author');
    const author = identity([...visible(row,avatarSelector).filter(owned), ...visible(header, 'a[href^="/users/"]').filter(owned),
      ...(header.matches('a') ? [header] : [])]);
    if (!author || (s.peer && author !== s.peer && author !== s.operator)) return exclude('Row-local account ID');
    return {row, id, wrapper, stamp, time, authorRow:row, authorRowId:row.id, header, author, name:(names[0] || header).textContent};
  }
  function matchesGroupHead(head, headerId) {
    if (head.header.id !== headerId || !head.wrapper?.matches(groupStart) || !head.wrapper.contains(head.header)) return false;
    const authorMarkers = all(head.row, '[id^="message-username-"],a[href],[data-author-id]').filter(el =>
      el.closest(rows) === head.row && !el.closest(content + ',' + surfaces));
    return [head.row, ...authorMarkers].every(el => {
      if (el.id.startsWith('message-username-') && el !== head.header) return false;
      if (el.hasAttribute('data-author-id') && el.getAttribute('data-author-id') !== head.author) return false;
      const linkedAccount = el.matches('a') && account(el);
      return !linkedAccount || linkedAccount === head.author;
    });
  }
  function rowInfo(row, s, exclude = () => null) {
    const target = readRow(row, s, exclude);
    if (!target || target.header) return target;

    // Every intervening sibling must independently qualify as a continuation of
    // this exact header. Stop at the first local author, divider or unknown row.
    const groupPath = [];
    for (let sibling = row.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
      const member = readRow(sibling, s, () => null);
      if (!member) break;
      if (member.header) {
        if (!matchesGroupHead(member, target.authorHeaderId)) break;
        return {...target, groupPath:Object.freeze(groupPath), authorWrapper:member.wrapper,
          header:member.header, authorRow:sibling, authorRowId:sibling.id,
          author:member.author, name:member.name};
      }
      if (member.authorHeaderId !== target.authorHeaderId) break;
      groupPath.push(sibling);
    }
    return exclude('Group continuity');
  }
  // Only a quarantined successor may be inspected before its avatar loads.
  // A pending image can never supply the final heading proof.
  function discoveryHeading(host,bound,allowLoading = false) {
    const {row,wrapper,header,author,stamp} = host;
    if (!bound.peer || author !== bound.peer || row !== host.authorRow || row.parentElement !== bound.list ||
        !wrapper?.matches(groupStart) || !wrapper.contains(stamp) || !matchesGroupHead(host,header.id) ||
        !(wrapper.getAttribute('aria-labelledby') || '').split(/\s+/).includes(header.id)) return null;
    const owned = el => el.closest(rows) === row && !el.closest(content + ',' + surfaces);
    const heading = single(all(row,'h2,h3,[role="heading"]').filter(owned));
    const avatar = single(all(row,avatarSelector).filter(owned));
    const loading = avatar && !avatar.complete;
    if (!heading || heading !== header.parentElement || !heading.matches('h3') ||
        !shown(avatar) || !wrapper.contains(avatar) || heading.contains(avatar) ||
        avatar.hasAttribute('srcset') || account(avatar) !== author ||
        (loading ? !allowLoading || (avatar.currentSrc && avatar.src !== avatar.currentSrc) :
          !avatar.naturalWidth || avatar.src !== avatar.currentSrc) ||
        heading.querySelector('button,[aria-pressed]')) return null;
    const links = all(row,'a[href]').filter(owned);
    const buttons = all(heading,'[role="button"]');
    // The username may itself be clickable. It supplies no account identity.
    const username = single(buttons);
    const labels = heading.getAttribute('aria-labelledby');
    if (header.matches('span') && !links.length && heading.parentElement === avatar.parentElement &&
        (!buttons.length || (username?.parentElement === header && shown(username) &&
          username.matches('span:is([class^="username_"],[class*=" username_"])[aria-expanded="false"]'))) &&
        (labels === null || labels.trim().split(/\s+/).join(' ') === header.id + ' ' + stamp.id) &&
        single(all(heading,'time')) === stamp && stamp.id === 'message-timestamp-' + host.id &&
        uniqueId(stamp) && single(wrapper.getAttribute('aria-labelledby').split(/\s+/)
          .filter(token => token.startsWith('message-timestamp-'))) === stamp.id) {
      return {heading,avatar,parent:heading.parentElement,nestedTime:true,loading};
    }
    if (buttons.length || heading.contains(stamp) || heading.querySelector('time') ||
        single(links) !== header || account(header) !== author) return null;
    return {heading,avatar,parent:heading.parentElement};
  }
  // Reuse the complete continuation walk. Narrow this transition further
  // to a single adjacent nested peer start and a single new row-owned time.
  function regroupedPeer(original,bound,parent) {
    const {row,wrapper,id,time,author,name} = original;
    let reason;
    const live = rowInfo(row,bound,issue => { reason = issue; });
    if (!live || live.id !== id || live.wrapper !== wrapper || live.groupPath?.length !== 0 ||
        live.authorRow !== row.previousElementSibling) return {failure:reason || 'continuation ancestry'};
    const head = rowInfo(live.authorRow,bound);
    const proof = head && discoveryHeading(head,bound,true);
    if (!proof?.nestedTime || live.author !== author || live.name !== name ||
        single(all(head.row,'[id^="message-username-"]')) !== live.header ||
        single(all(head.row,'[class^="username_"],[class*=" username_"]'))?.parentElement !== live.header ||
        head.row.matches('[role="separator"]') || head.row.querySelector('[role="separator"],[class*="divider_"]')) {
      return {failure:'preceding peer evidence'};
    }
    const {stamp} = live;
    if (stamp === original.stamp || !parent.contains(stamp) ||
        !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(stamp.dateTime) ||
        new Date(stamp.dateTime.slice(0,10)).toISOString().slice(0,10) !== stamp.dateTime.slice(0,10) ||
        single(all(row,'time')) !== stamp || single(all(row,'[id^="message-timestamp-"]')) !== stamp ||
        row.querySelector('[class*="edited_"],[id^="message-edited-"]') ||
        stamp.dateTime !== original.stamp.dateTime || live.time !== time) return {failure:'sent time evidence'};
    return {live,proof};
  }
  // Only these pre-existing, non-interactive leaves have a paint-only
  // transition. Match the entire serialized style, including the old value.
  // CSS parsing alone would discard duplicates and malformed declarations.
  function precedingPaint(head) {
    const paint = new Map();
    const {wrapper,id} = head;
    const text = single(all(wrapper,':scope > div[id="message-content-' + id + '"]'));
    if (text && uniqueId(text) && shown(text) && getComputedStyle(text).position === 'static' &&
        text.childNodes.length === 1 &&
        text.firstChild.nodeType === Node.TEXT_NODE && !text.isContentEditable &&
        text.getAttributeNames().every(name => ['id','class','style'].includes(name)) &&
        [...text.classList].every(name => /^(?:markup|messageContent)_/.test(name)) &&
        wrapper.getAttribute('aria-labelledby').split(/\s+/).includes(text.id)) {
      const value = text.getAttribute('style');
      if (!value || (/^color: rgb\(\d{1,3}, \d{1,3}, \d{1,3}\);$/.test(value) && text.style.cssText === value)) {
        paint.set(text,{kind:'content color',value});
      }
    }
    // Reading another row supplies no selections to discovery. Even a glow
    // must belong to a complete, independently verified unselected Super chip.
    const reading = reactions(head);
    if (!reading.boundStrip || reading.reasons.size || reading.verified.length !== reading.readings.size) return paint;
    for (const chip of reading.verified) {
      if (!chip.enabled || !chip.countedLabel || chip.variant !== 'super' || chip.mine ||
          chip.pressed !== 'false' || chip.strip !== reading.boundStrip) continue;
      const glow = single(all(chip.control,':scope > div[class^="burstGlow_"][aria-hidden="true"]'));
      if (!glow || glow.classList.length !== 1 || glow.childNodes.length || glow.isContentEditable ||
          !glow.getAttributeNames().every(name => ['class','aria-hidden','style'].includes(name)) ||
          getComputedStyle(glow).pointerEvents !== 'none' || getComputedStyle(glow).position !== 'static') continue;
      const value = glow.getAttribute('style');
      if (!value || (/^opacity: (?:0(?:\.\d+)?|1);$/.test(value) && glow.style.cssText === value)) {
        paint.set(glow,{kind:'reaction glow',value,chip});
      }
    }
    return paint;
  }
  function reviewedHost(t,bound) {
    const fail = comparison => reject('Reviewed row, author or timestamp changed. Scan again.',comparison,t.row);
    const matches = all(bound.list,'[id="' + t.rowId + '"]');
    if (!matches.length) fail('missing original row');
    if (matches.length > 1) fail('duplicate row identity');
    if (matches[0] !== t.row) fail('different row node');
    const live = rowInfo(t.row,bound,reason => {
      if (reason === 'Group continuity' || reason === 'Grouped author relationship') fail('group ancestry change');
      if (reason === 'Row-local account ID') fail('account or ownership mismatch');
      fail('row information unavailable');
    });
    if (live.id !== t.id) fail('message identity mismatch');
    if (live.time !== t.time) fail('timestamp value mismatch');
    if (live.stamp !== t.stamp) fail('timestamp node replacement');
    if (live.author !== t.author) fail('author identity mismatch');
    if (live.name !== t.name) fail('display name mismatch');
    if (live.authorRowId !== t.authorRowId) fail('author-row identity mismatch');
    if (live.authorRow !== t.authorRow) fail('author-row node replacement');
    if (live.header !== t.header) fail('header replacement');
    if (live.wrapper !== t.wrapper) fail('wrapper replacement');
    if (t.groupPath) {
      if (live.authorWrapper !== t.authorWrapper) fail('author-wrapper replacement');
      if (live.groupPath?.length !== t.groupPath.length ||
          t.groupPath.some((row,i) => row !== live.groupPath[i])) fail('group ancestry change');
    }
    return live;
  }
  function rowSelectors(row,id) {
    const owned = el => el.closest(rows) === row && !el.closest(content + ',' + surfaces);
    const headers = visible(row, '[id="message-username-' + id + '"]').filter(owned);
    const timeId = 'message-timestamp-' + id;
    // A dialog can separately display a copy of the time. Only row-owned markers
    // supply the date. A continuation's IDREF additionally requires global uniqueness.
    const marker = single(all(row, '[id="' + timeId + '"]').filter(owned));
    const timestamps = marker ?
      (marker.matches('time[datetime]') ? [marker] : all(marker, 'time[datetime]').filter(owned)) : [];
    return {owned, headers, timestamps};
  }
  const reactionReason = Object.freeze({
    identity:'Reaction emoji identity could not be verified.',
    variant:'Reaction variant could not be verified.',
    count:'Reaction count could not be verified.',
    state:'Reaction selected state could not be verified.',
    conflict:'Reaction selection signals conflict.',
    unavailable:'Reaction controls are temporarily unavailable in the simplified presentation.',
    structure:'Reaction structure or row binding could not be verified.',
    ownership:'Both reaction variants claim current-account ownership.',
    animation:'Reaction artwork is temporarily animating.',
    duplicate:'A reaction has duplicate emoji and variant evidence.'
  });
  const animationStems = ['shakeReaction','effectsWrapper','effect','hideEmoji'];
  const markers = stems => stems.map(stem =>
    '[class^="' + stem + '_"],[class*=" ' + stem + '_"]').join(',');
  const animationSelector = markers(animationStems);
  const layerSelector = markers(['effectsWrapper','effect']);
  const animationClass = name => animationStems.some(stem => name.startsWith(stem + '_'));
  function animationObserved(group,records) {
    return group.matches(animationSelector) || group.querySelector(animationSelector) || records.some(r => group.contains(r.target) &&
      ((r.attributeName === 'class' && r.oldValue?.split(/\s+/).some(animationClass)) ||
       [...r.removedNodes].some(node => node instanceof Element && node.matches(animationSelector))));
  }
  // Decorative painting cannot identify a reaction. Known paint names stay
  // classified for diagnostics; unknown presentation names are not a closed set.
  const paintAttributes = new Set(['class','style','width','height','viewBox','d','fill','stroke',
    'transform','opacity','stroke-width','xmlns','fill-opacity','stroke-opacity','fill-rule','clip-rule',
    'stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-dasharray','stroke-dashoffset',
    'preserveAspectRatio','color','stop-color','stop-opacity','offset','vector-effect','paint-order']);
  const interactiveSelector = 'button,input,select,textarea,a,summary,[role="button"],[role="link"],' +
    '[role="menuitem"],[role="tab"],[contenteditable]:not([contenteditable="false"])';
  const resourceSelector = 'img,picture,source,video,audio,track,embed,object,iframe,frame,script,link,' +
    'image,use,feImage,foreignObject';
  const xlinkNamespace = 'http://www.w3.org/1999/xlink';
  function attributeKind(name) {
    if (['aria-pressed','aria-checked','aria-selected'].includes(name)) return 'selection';
    if (['data-count','data-reaction-count'].includes(name)) return 'count';
    if (['data-author-id','data-user-id','data-owner-id'].includes(name)) return 'ownership';
    if (['id','alt','src','srcset','data-id','data-name','data-emoji-id'].includes(name)) return 'identity';
    if (['href','target','download','xlink:href'].includes(name)) return 'navigation';
    if (['tabindex','contenteditable','disabled','inert','autofocus','draggable','focusable','pointer-events'].includes(name) ||
        name.startsWith('on')) return 'interaction';
    if (name === 'role' || name === 'title' || name.startsWith('aria-')) return 'accessibility';
    if (name === 'xmlns' || name.startsWith('xmlns:')) return 'namespace';
    if (['clip-path','mask','filter','xlink:href'].includes(name)) return 'resource';
    if (paintAttributes.has(name)) return 'presentation';
    if (['overflow','display','visibility','xml:space','baseProfile','version'].includes(name)) return 'rendering';
    return 'unsupported';
  }
  function localPaintServer(value) {
    return /^(?:none|url\(\s*(['"]?)#[^)'"]+\1\s*\))$/i.test((value || '').trim());
  }
  // A fragment must stay inside the current SVG. Schemes, paths and empty
  // references can load or resolve content from outside that document.
  function localFragmentValue(value) {
    return /^#[^#/:?\s"'<>\\]+$/.test(String(value || '').trim());
  }
  // Fixed shape labels for optional diagnostics. Never export the raw value.
  function referenceShape(value) {
    const text = String(value || '').trim();
    if (!text) return 'empty';
    if (/[\s"'<>\\]/.test(text)) return 'other';
    if (localFragmentValue(text)) return 'fragment';
    if (/^(?:https?:)?\/\//i.test(text) || /^https?:/i.test(text)) return 'absolute-http';
    if (/^blob:/i.test(text)) return 'blob';
    if (/^data:/i.test(text)) return 'data';
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text)) return 'other-scheme';
    return 'relative';
  }
  // Inside a verified decorative layer the reference only paints. Fragments,
  // paths and ordinary asset URLs cannot change emoji identity or selection.
  function presentationAssetValue(value) {
    const text = String(value || '').trim();
    if (!text || /[\s"'<>\\]/.test(text)) return false;
    if (localFragmentValue(text)) return true;
    if (/^(?:javascript|vbscript|file|about|data\s*:\s*text\/html)/i.test(text)) return false;
    if (/^(?:https?:)?\/\//i.test(text) || /^https?:/i.test(text) || /^blob:/i.test(text) ||
        /^data:image\//i.test(text)) return true;
    return !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text);
  }
  function vectorReferenceNode(node) {
    return node instanceof SVGElement && (node.localName === 'use' || node.localName === 'image');
  }
  function fragmentValues(node) {
    const values = [];
    const add = value => {
      if (value !== null && value !== undefined && !values.includes(value)) values.push(value);
    };
    if (node.hasAttribute('href')) add(node.getAttribute('href'));
    if (node.hasAttribute('xlink:href')) add(node.getAttribute('xlink:href'));
    if (node.hasAttributeNS(xlinkNamespace, 'href')) add(node.getAttributeNS(xlinkNamespace, 'href'));
    return values;
  }
  function localVectorReference(node) {
    if (!vectorReferenceNode(node)) return false;
    const values = fragmentValues(node);
    return values.length > 0 && values.every(localFragmentValue);
  }
  function pendingReferenceValue(value) {
    return !String(value || '').trim();
  }
  // Discord can insert <use> or <image> before href is populated. Inside a
  // verified decorative layer that pending paint does not change identity.
  function pendingVectorReference(node) {
    if (!vectorReferenceNode(node)) return false;
    const values = fragmentValues(node);
    return !values.length || values.every(pendingReferenceValue);
  }
  function presentationVectorReference(node) {
    if (!vectorReferenceNode(node)) return false;
    const values = fragmentValues(node);
    return !values.length || values.every(value =>
      pendingReferenceValue(value) || presentationAssetValue(value));
  }
  function presentationAssetReference(node) {
    return presentationVectorReference(node) && !localVectorReference(node) &&
      !pendingVectorReference(node);
  }
  function externalVectorReference(node) {
    return vectorReferenceNode(node) && fragmentValues(node).some(value => !localFragmentValue(value));
  }
  function unsafeVectorReference(node) {
    return vectorReferenceNode(node) && fragmentValues(node).some(value =>
      String(value || '').trim() && !presentationAssetValue(value));
  }
  function vectorReferenceShape(node) {
    if (!vectorReferenceNode(node)) return;
    const values = fragmentValues(node);
    if (!values.length) return 'empty';
    const shapes = values.map(referenceShape);
    return shapes.find(shape => shape === 'other-scheme' || shape === 'other') ||
      shapes.find(shape => shape !== 'empty' && shape !== 'fragment') ||
      shapes.find(shape => shape !== 'empty') || 'empty';
  }
  // Presentation references may paint inside an effects wrapper of an
  // already-scanned reaction control, even when that wrapper is unmarked.
  function scannedControlLayer(prior, node) {
    if (!node) return null;
    const layer = node.matches?.(layerSelector) ? node : node.closest?.(layerSelector);
    if (!layer) return null;
    return prior.chips.some(({control}) => control.contains(layer)) ? layer : null;
  }
  function treeHasLocalFragment(root) {
    if (!(root instanceof Element) && root?.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return false;
    if (root instanceof Element && localVectorReference(root)) return true;
    return [...(root.querySelectorAll?.('use,image') || [])].some(localVectorReference);
  }
  function treeHasPresentationAsset(root) {
    if (!(root instanceof Element) && root?.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return false;
    if (root instanceof Element && presentationAssetReference(root)) return true;
    return [...(root.querySelectorAll?.('use,image') || [])].some(presentationAssetReference);
  }
  function treeHasPendingReference(root) {
    if (!(root instanceof Element) && root?.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return false;
    if (root instanceof Element && pendingVectorReference(root)) return true;
    return [...(root.querySelectorAll?.('use,image') || [])].some(pendingVectorReference);
  }
  function decorativeAttribute(node, name, presentation) {
    if (name === 'aria-hidden') return node.getAttribute(name) === 'true';
    if (name === 'xmlns' || name.startsWith('xmlns:')) return true;
    // SVG paint servers need local ids. HTML ids can still collide with identity.
    if (name === 'id') return node instanceof SVGElement;
    if ((name === 'href' || name === 'xlink:href') && vectorReferenceNode(node)) {
      const value = name === 'href' ? node.getAttribute('href') :
        (node.getAttribute('xlink:href') ?? node.getAttributeNS(xlinkNamespace, 'href'));
      return presentation ? (pendingReferenceValue(value) || presentationAssetValue(value)) :
        localFragmentValue(value);
    }
    const kind = attributeKind(name);
    if (['selection','count','ownership','identity','navigation','interaction','accessibility'].includes(kind)) {
      return false;
    }
    if (kind === 'resource') return localPaintServer(node.getAttribute(name));
    return true;
  }
  const countMarker = markers(['reactionCount']);
  // This is the decision itself. Keep the first failing node in memory only
  // until the optional trace has assigned it a local reference.
  function decorativeFailure(root,formatting,budget,presentation) {
    const walker = document.createTreeWalker(root);
    for (let node = root; node; node = walker.nextNode()) {
      if (budget && --budget.left < 0) return {limited:true};
      if (!(node instanceof Element)) {
        if (formatting && (node.nodeType === Node.COMMENT_NODE ||
            (node.nodeType === Node.TEXT_NODE && node.length <= 128 && !/[^\t\n\f\r ]/.test(node.data)))) continue;
        return {node,rule:'non-element'};
      }
      const allowedReference = presentation ? presentationVectorReference(node) : localVectorReference(node);
      if (node.matches(resourceSelector) && !allowedReference) {
        return {node,rule:'resource element',
          attribute:(presentation ? unsafeVectorReference(node) : externalVectorReference(node)) ?
            'external resource' : undefined,
          shape:vectorReferenceShape(node)};
      }
      if (node.matches(interactiveSelector)) return {node,rule:'interactive element'};
      // HTML stays limited to wrappers and canvas. Arbitrary SVG presentation
      // is ignored for identity once the surrounding effect is decorative.
      if (!(node instanceof SVGElement) && !node.matches('div,span,canvas')) {
        return {node,rule:'unsupported element'};
      }
      if (reactionOwner(node)) return {node,rule:'ownership marker'};
      if (node.matches(countMarker)) return {node,rule:'count marker'};
      if (node.matches(nestedReactionEvidence + ',' + innerSelector)) return {node,rule:'reaction structure'};
      for (const name of node.getAttributeNames()) {
        if (decorativeAttribute(node, name, presentation)) continue;
        return {node,rule:'unsupported attribute',name,attribute:attributeKind(name)};
      }
    }
  }
  function besideArtwork(prior,parent) {
    return prior.chips.some(({control},i) =>
      parent === control || (parent === prior.wrappers[i] && parent.parentElement === control));
  }
  function rememberedAncestor(prior,node) {
    for (let parent = node.parentElement, steps = 0; parent && steps < 32; parent = parent.parentElement, steps++) {
      const known = prior.layers.get(parent);
      if (known) return known;
    }
  }
  function trackLayer(prior,node,parent) {
    if (!node?.matches?.(layerSelector) || node.parentElement !== parent) return;
    const hidden = node.getAttribute('aria-hidden') === 'true';
    const ancestor = rememberedAncestor(prior,node);
    prior.layers.set(node,{parent,formatting:hidden && (besideArtwork(prior,parent) || !!ancestor?.formatting)});
  }
  // Record successful insertions only after comparing the whole delivery.
  // A new marker in the current batch cannot establish its own history.
  function rememberLayers(record,prior) {
    for (const node of record.removedNodes) {
      prior.layers.delete(node);
      if (node.querySelectorAll) for (const child of node.querySelectorAll(layerSelector)) prior.layers.delete(child);
    }
    for (const node of record.addedNodes) {
      if (!(node instanceof Element)) continue;
      trackLayer(prior,node,record.target);
      // Nested marked effects inserted inside an unmarked wrapper are not
      // direct added roots. Record them only after the delivery was accepted.
      for (const child of node.querySelectorAll(layerSelector)) trackLayer(prior,child,child.parentElement);
    }
  }
  function seedLayers(prior) {
    if (!prior?.chips || !prior.layers) return;
    for (const {group} of prior.chips) {
      for (const node of group.querySelectorAll(layerSelector)) {
        const hidden = node.getAttribute('aria-hidden') === 'true';
        // An unmarked effects wrapper on a scanned control can still hold
        // presentation vector references. Unsafe contents remain untracked.
        const presentation = hidden || !!scannedControlLayer(prior, node);
        if (decorativeFailure(node,hidden,undefined,presentation)) continue;
        trackLayer(prior,node,node.parentElement);
      }
    }
  }
  function decorativeState(group) {
    if (!group) return {existingEffect:false,animating:false,decorativeSvg:false};
    return {existingEffect:!!(group.matches(layerSelector) || group.querySelector(layerSelector)),
      animating:!!animationObserved(group,[]),
      decorativeSvg:!!group.querySelector(layerSelector + ' svg')};
  }
  // A continued hover can keep presentation artwork on screen after the
  // original verification budget. Identity still comes from the prior scan.
  function presentationLayersSafe(prior,detail) {
    if (!prior?.chips) return false;
    for (const {control} of prior.chips) {
      if (!control?.isConnected) return false;
      for (const node of control.querySelectorAll(layerSelector)) {
        const hidden = node.getAttribute('aria-hidden') === 'true';
        const presentation = hidden || !!scannedControlLayer(prior, node);
        const failure = decorativeFailure(node, hidden, undefined, presentation);
        if (failure) {
          if (detail) detail.failure = failure;
          return false;
        }
      }
    }
    return true;
  }
  function verifiedReactionChip(prior, node) {
    if (!prior?.chips || !node) return null;
    const el = node instanceof Element ? node : node.parentElement;
    if (!el) return null;
    return prior.chips.find(({group, control}) =>
      el === group || el === control || group.contains(el) || control.contains(el)) || null;
  }
  function settledChipNode(prior, node) {
    if (!prior?.chips || !(node instanceof Element)) return false;
    return prior.chips.some(({group, control}) => {
      if (node === group || node === control) return true;
      const img = control.querySelector('img');
      const count = control.querySelector(countMarker);
      return node === img || node === count || !!(img && img.contains(node)) ||
        !!(count && count.contains(node));
    });
  }
  function extraGroupControl(prior, node) {
    if (!(node instanceof Element) || settledChipNode(prior, node)) return false;
    if (prior?.chips?.some(({control}) => control === node || control.contains(node))) return false;
    // Removed temporary controls are detached, so containment cannot be required.
    return node.matches('[aria-pressed],button[aria-pressed],[role="button"][aria-pressed]');
  }
  // A peer Super Reaction can carry an ownership class or label inside an
  // already-recognized group. That inner marker is presentation. The group's
  // own reactionMe class and the original control label stay identity evidence.
  function innerOwnershipPresentation(prior, node) {
    if (!(node instanceof Element) || !prior?.chips || settledChipNode(prior, node)) return false;
    if (prior.chips.some(({group, control}) => node === group || node === control)) return false;
    return reactionOwner(node) || node.hasAttribute('aria-label');
  }
  function temporaryGroupRoot(prior, root) {
    if (!(root instanceof Element)) {
      return root?.nodeType === Node.COMMENT_NODE ||
        (root?.nodeType === Node.TEXT_NODE && root.length <= 128 && !/[^\t\n\f\r ]/.test(root.data));
    }
    return root instanceof SVGElement && root.localName === 'svg' || extraGroupControl(prior, root) ||
      innerOwnershipPresentation(prior, root);
  }
  function temporaryGroupShape(group, records = [], detail) {
    if (!group) return false;
    if (animationObserved(group, records)) return true;
    if (group.querySelector('svg')) {
      if (detail) detail.indicator = 'svg';
      return true;
    }
    const controls = [...group.querySelectorAll('button,[role="button"],[aria-pressed]')]
      .filter(el => !el.closest(addReaction));
    if (detail) detail.indicator = controls.length > 1 ? 'temporary controls' : 'none';
    return controls.length > 1;
  }
  // Temporary animation trees inside an already-verified group can rewrite
  // into SVG, vector references or extra controls. Unsafe schemes, interactive
  // nodes that are not extra reaction controls, foreignObject content, text
  // and identity attributes still fail.
  function temporaryPresentationFailure(root, prior, budget, detail) {
    if (!(root instanceof Element) && root?.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
      if (root?.nodeType === Node.COMMENT_NODE ||
          (root?.nodeType === Node.TEXT_NODE && root.length <= 128 && !/[^\t\n\f\r ]/.test(root.data))) {
        return;
      }
      return {node:root,rule:'non-element'};
    }
    const walker = document.createTreeWalker(root);
    for (let node = root; node; node = walker.nextNode()) {
      if (budget && --budget.left < 0) return {limited:true};
      if (!(node instanceof Element)) {
        if (node.parentElement && settledChipNode(prior, node.parentElement)) continue;
        if (node.nodeType === Node.COMMENT_NODE ||
            (node.nodeType === Node.TEXT_NODE && node.length <= 128 && !/[^\t\n\f\r ]/.test(node.data))) continue;
        return {node,rule:'non-element'};
      }
      if (settledChipNode(prior, node)) continue;
      const extra = extraGroupControl(prior, node) ||
        !!(node.parentElement && extraGroupControl(prior, node.closest('[aria-pressed],[role="button"],button')));
      const allowedReference = presentationVectorReference(node);
      if (node.matches(resourceSelector) && !allowedReference) {
        return {node,rule:'resource element',
          attribute:unsafeVectorReference(node) ? 'external resource' : undefined,
          shape:vectorReferenceShape(node)};
      }
      if (node.matches(interactiveSelector) && !extra) {
        return {node,rule:'interactive element'};
      }
      if (!(node instanceof SVGElement) && !node.matches('div,span,canvas') && !extra) {
        return {node,rule:'unsupported element'};
      }
      const innerOwner = innerOwnershipPresentation(prior, node);
      if (detail) {
        if (extra) detail.temporaryControl = true;
        if (innerOwner) detail.innerPresentation = true;
      }
      if (reactionOwner(node) && !extra && !innerOwner) return {node,rule:'ownership marker'};
      if (node.matches(countMarker)) return {node,rule:'count marker'};
      for (const name of node.getAttributeNames()) {
        if (extra && ['class','style','role','tabindex','aria-pressed','aria-expanded','aria-disabled',
              'aria-hidden','aria-label'].includes(name)) continue;
        if (innerOwner && name === 'aria-label') continue;
        if (decorativeAttribute(node, name, true)) continue;
        return {node,rule:'unsupported attribute',name,attribute:attributeKind(name)};
      }
    }
  }
  function verifiedGroupsSafe(prior,detail) {
    if (!prior?.chips || !presentationLayersSafe(prior,detail)) return false;
    if (detail) detail.layersSafe = true;
    for (const {control, group} of prior.chips) {
      if (!control?.isConnected || !group?.isConnected) return false;
      const failure = temporaryPresentationFailure(group, prior,undefined,detail);
      if (failure) {
        if (detail) detail.failure = failure;
        return false;
      }
    }
    return true;
  }
  function artworkChange(r,prior,budget) {
    const layer = (r.target.closest ? r.target : r.target.parentElement)?.closest(layerSelector);
    const known = prior.layers.get(layer);
    const formatting = !!known?.formatting && known.parent === layer.parentElement &&
      layer.getAttribute('aria-hidden') === 'true';
    const attached = !!(layer && prior.chips.some(({control}) => control.contains(layer)));
    const unmarked = !!(layer && layer.getAttribute('aria-hidden') !== 'true');
    const groupChip = verifiedReactionChip(prior, r.target);
    const inVerifiedGroup = !!(groupChip && (groupChip.group === r.target ||
      groupChip.group.contains(r.target) || groupChip.control.contains(r.target)));
    // Keep the existing effects-wrapper diagnostics. Temporary shapes that
    // rewrite the verified group itself, outside those wrappers, use the
    // group presentation rule. Writes on the original control, image or
    // count stay on the earlier identity path.
    const groupPresentation = !!(!layer && inVerifiedGroup);
    const groupAttributePresentation = !!(groupPresentation && r.target instanceof Element &&
      !settledChipNode(prior, r.target));
    const result = {layer,previous:!!known,formatting,unmarked:unmarked || undefined};
    // aria-hidden still controls the formatting exception. Presentation
    // references are accepted inside an attached scanned-control wrapper
    // even when that wrapper is unmarked. Temporary animation trees inside
    // an already-verified reaction group use the same presentation rule.
    const presentation = !!(groupAttributePresentation ||
      (attached && (!known || known.parent === layer.parentElement)));
    const groupSafe = () => {
      const failure = temporaryPresentationFailure(groupChip.group, prior, budget);
      result.groupFailure = failure;
      result.groupSafe = !failure;
      return !failure;
    };
    const layerSafe = () => {
      const failure = decorativeFailure(layer, formatting, budget, true);
      result.layerFailure = failure;
      result.layerSafe = !failure;
      return !failure;
    };
    if (r.attributeNamespace) {
      // Namespaced href on <use> or <image> is presentation-only inside an
      // attached effects wrapper. Unverified effects still need a local fragment
      // unless the inserted wrapper belongs to the scanned control.
      if (presentation && r.target instanceof Element &&
          (r.attributeName === 'href' || r.attributeName === 'xlink:href') &&
          presentationVectorReference(r.target) &&
          (groupAttributePresentation ? groupSafe() : layerSafe())) {
        return {...result,category:'verified decorative presentation',
          fragment:localVectorReference(r.target) || undefined,
          asset:presentationAssetReference(r.target) || undefined,
          pending:pendingVectorReference(r.target) || undefined,
          shape:vectorReferenceShape(r.target)};
      }
      return {...result,rule:'namespaced write',
        pending:r.target instanceof Element && pendingVectorReference(r.target) || undefined,
        shape:r.target instanceof Element && vectorReferenceShape(r.target) || undefined};
    }
    if (r.attributeName === 'style') return {...result,category:'presentation style'};
    if (r.attributeName === 'class') {
      const before = (r.oldValue || '').split(/\s+/).filter(Boolean);
      const after = [...r.target.classList];
      // Do not finish on a leftover layer whose formatting was allowed
      // only while marked. Normal removal goes through childList below.
      if (!r.target.matches(layerSelector) && prior.layers.get(r.target)?.formatting) {
        const failure = decorativeFailure(r.target,false,budget);
        if (failure) return {...result,source:'enclosing layer',layerFailure:failure,...failure,
          pending:pendingVectorReference(failure.node) || undefined};
      }
      const transition = layer && !decorativeFailure(layer,formatting,budget,presentation);
      const fixed = names => names.filter(name => !animationClass(name) &&
        !(transition && /^(transition|enter|exit)_/.test(name))).sort().join(' ');
      if (fixed(before) === fixed(after)) return {...result,category:transition ? 'decorative class' : 'animation class'};
      const owner = names => names.some(name => name.startsWith('reactionMe_'));
      const innerOwnerClass = groupAttributePresentation && groupChip && r.target !== groupChip.group &&
        r.target !== groupChip.control && owner(before) !== owner(after) &&
        fixed(before.filter(name => !name.startsWith('reactionMe_'))) ===
          fixed(after.filter(name => !name.startsWith('reactionMe_')));
      result.innerOwner = !!innerOwnerClass;
      if (innerOwnerClass && groupSafe()) {
        return {...result,category:'verified decorative presentation'};
      }
      return {...result,rule:'class change',attribute:owner(before) !== owner(after) ? 'ownership' : undefined};
    }
    if (r.type !== 'childList') {
      // Presentation writes inside an already verified decorative layer cannot
      // change identity. Dangerous attributes still fail the structural walk.
      if (presentation && r.target instanceof Element &&
          (decorativeAttribute(r.target, r.attributeName, true) ||
            (groupAttributePresentation && r.attributeName === 'aria-label' &&
              (result.innerOwner = innerOwnershipPresentation(prior, r.target)))) &&
          (groupAttributePresentation ? groupSafe() : layerSafe())) {
        return {...result,category:'verified decorative presentation',
          fragment:localVectorReference(r.target) || undefined,
          asset:presentationAssetReference(r.target) || undefined,
          pending:pendingVectorReference(r.target) || undefined,
          shape:vectorReferenceShape(r.target)};
      }
      return {...result,rule:r.attributeName ? 'attribute write' : 'text write',
        attribute:r.attributeName && attributeKind(r.attributeName),
        shape:r.target instanceof Element && vectorReferenceShape(r.target) || undefined};
    }

    // The observer sees the layer AFTER the edit. Test the delta separately
    // so a bad descendant cannot masquerade as a missing layer marker.
    result.layerFailure = layer && decorativeFailure(layer,formatting,budget,presentation);
    for (const [source,nodes] of [['added',r.addedNodes],['removed',r.removedNodes]]) {
      for (const root of nodes) {
        const cleanup = source === 'removed' && prior.layers.get(root);
        const inserted = root instanceof Element &&
          (scannedControlLayer(prior, root) || scannedControlLayer(prior, r.target));
        // A tracked effects wrapper leaves the control on removal. Its earlier
        // presentation references must use the same acceptance rule as insertion.
        const removedPresentation = !!(cleanup && root.matches?.(layerSelector));
        const temporaryRoot = groupPresentation && temporaryGroupRoot(prior, root);
        if (temporaryRoot) result.temporaryRoot = true;
        const failure = temporaryRoot ? temporaryPresentationFailure(root, prior, budget) :
          decorativeFailure(root,formatting ||
          (cleanup?.formatting && cleanup.parent === r.target && root.matches(layerSelector) &&
           root.getAttribute('aria-hidden') === 'true'),budget,
          presentation || !!inserted || removedPresentation);
        if (failure) return {...result,source,root,...failure,
          unmarked:result.unmarked || (root instanceof Element && root.matches?.(layerSelector) &&
            root.getAttribute('aria-hidden') !== 'true') || undefined,
          pending:pendingVectorReference(failure.node) || treeHasPendingReference(root) || undefined,
          shape:failure.shape};
        if (!layer && !root.matches?.(layerSelector) && !temporaryRoot) {
          return {...result,source,root,node:root,rule:'missing layer'};
        }
      }
    }
    if (result.layerFailure) return {...result,source:'enclosing layer',...result.layerFailure,
      pending:pendingVectorReference(result.layerFailure.node) || undefined,
      shape:result.layerFailure.shape};
    const fragment = [...r.addedNodes, ...r.removedNodes].some(treeHasLocalFragment) ||
      (r.target instanceof Element && localVectorReference(r.target));
    const asset = [...r.addedNodes, ...r.removedNodes].some(treeHasPresentationAsset) ||
      (r.target instanceof Element && presentationAssetReference(r.target));
    const pending = [...r.addedNodes, ...r.removedNodes].some(treeHasPendingReference) ||
      (r.target instanceof Element && pendingVectorReference(r.target));
    const changedLayer = layer || [...r.addedNodes, ...r.removedNodes].find(node =>
      node instanceof Element && node.matches?.(layerSelector));
    const unmarkedChange = !!(changedLayer && changedLayer.getAttribute('aria-hidden') !== 'true');
    const shapeNode = [...r.addedNodes, ...r.removedNodes].find(node =>
      node instanceof Element && (vectorReferenceNode(node) || node.querySelector?.('use,image')));
    const shape = shapeNode instanceof Element ?
      (vectorReferenceShape(shapeNode) || vectorReferenceShape(shapeNode.querySelector?.('use,image'))) :
      (r.target instanceof Element && vectorReferenceShape(r.target) || undefined);
    return {...result,unmarked:unmarkedChange || undefined,
      category:layer ? (known ? 'verified decorative presentation' : 'decorative layer contents') :
      'decorative layer', fragment:fragment || undefined, asset:asset || undefined,
      pending:pending || undefined, shape:shape || undefined};
  }
  const unicodeEmoji = /^\p{RGI_Emoji}$/v;
  const customAsset = /^\/emojis\/([1-9]\d{14,19})\.(?:webp|png|gif|jpe?g)$/;
  function artworkKey(source, glyph, counted) {
    if (!source || !URL.canParse(source, location.href)) return;
    const url = new URL(source, location.href);
    if (url.username || url.password) return;
    if (url.origin === 'https://cdn.discordapp.com') {
      const id = customAsset.exec(url.pathname)?.[1];
      if (id && BigInt(id) <= 0xffffffffffffffffn) return 'custom/' + id;
    }
    if (url.origin === location.origin && url.pathname.startsWith('/assets/') &&
        (!counted || url.pathname.endsWith('.svg')) && unicodeEmoji.test(glyph)) return glyph;
  }
  function countedArtworkMatches(img, control, description, custom) {
    const name = img.alt;
    if (!description.trim() || !img.matches('.emoji[data-type="emoji"][draggable="false"]') ||
        !img.complete || !img.naturalWidth || !img.currentSrc ||
        img.hasAttribute('aria-labelledby') || img.closest('[hidden],[aria-hidden="true"],[inert]') ||
        (img.parentElement !== control && img.parentElement.parentElement !== control)) return false;
    for (const attr of ['title','aria-label']) {
      const hint = img.getAttribute(attr);
      if (hint !== null && hint !== name && hint !== description) return false;
    }
    if (custom) {
      return !unicodeEmoji.test(name) && !unicodeEmoji.test(description) &&
        (name === description || name === ':' + description + ':') &&
        (!img.hasAttribute('data-name') || [description,name].includes(img.dataset.name));
    }
    return img.currentSrc === img.src && img.dataset.name === name &&
      (!unicodeEmoji.test(description) || description === name);
  }
  const countedInstruction = /^([^,\r\n]+), ([1-9]\d*) (super )?(reactions?), press to (remove your (?:super )?reaction|(?:super )?react)$/;
  function reactionIdentity(control, group, pressed) {
    const label = control.getAttribute('aria-label') || '';
    const counted = countedInstruction.exec(label);
    if (animationObserved(group,[])) {
      // A hint can reserve observation time only. Identity and ownership
      // still depend on the full settled reading below.
      return {reason:reactionReason.animation, animating:true, superHint:!!counted?.[3]};
    }
    const img = single(all(control, 'img'));
    if (!shown(img) || control.hasAttribute('aria-labelledby') || img.closest('button,[role="button"]') !== control ||
        control.querySelector('svg,canvas,video,picture,object,[role="img"]:not(img)') || img.hasAttribute('srcset')) {
      return {reason:reactionReason.identity,rule:'artwork visibility or competing representation'};
    }
    const name = img.alt;
    const emoji = artworkKey(img.getAttribute('src'), name, counted);
    if (!name || !emoji || (img.currentSrc && artworkKey(img.currentSrc, name, counted) !== emoji)) {
      return {reason:reactionReason.identity,rule:'asset or glyph mismatch'};
    }
    const custom = emoji.startsWith('custom/');
    // A rendered asset ID must agree byte-for-byte with both URL identities.
    if (img.hasAttribute('data-emoji-id') ||
        (custom ? !img.currentSrc || emoji !== 'custom/' + img.dataset.id : img.hasAttribute('data-id'))) {
      return {reason:reactionReason.identity,rule:'asset identifier mismatch'};
    }
    const identityClass = custom ? 'custom asset' : 'Unicode sequence';
    if (!custom && img.hasAttribute('data-name') && img.dataset.name !== name) return {reason:reactionReason.identity,rule:'Unicode name mismatch'};
    if (!counted) {
      // A counted control with a damaged instruction must never be admitted
      // by the older explicit-variant fixture shape.
      if (control.matches('[aria-expanded][tabindex]') && img.matches('.emoji[data-type="emoji"]')) {
        return {reason:reactionReason.variant};
      }
      const prefix = name + ', ';
      if (label.startsWith(prefix)) {
        const variant = /^(normal|super) reaction$/i.exec(label.slice(prefix.length))?.[1].toLowerCase();
        return variant ? {emoji, identityClass, variant} : {emoji, reason:reactionReason.variant};
      }
      return label === name ? {emoji, reason:reactionReason.variant} : {reason:reactionReason.identity,rule:'uncounted label mismatch'};
    }

    const [, description, numeral, superCount, noun, action] = counted;
    if (!control.closest(accessorySelector) || !control.closest(stripIdSelector)?.matches('[class^="reactions_"],[class*=" reactions_"]') ||
        control.parentElement !== group ||
        !group.matches('div:not([role],[tabindex]):is(' + chipSelector + ')') ||
        !control.matches('div[role="button"][tabindex="0"][aria-expanded="false"]:is([class^="reactionInner_"],[class*=" reactionInner_"])') ||
        single(all(group, 'button,[role="button"]')) !== control || control.querySelector(nestedReactionEvidence + ',a,[tabindex]')) {
      return {reason:reactionReason.structure,rule:'counted control placement'};
    }
    // The control describes the reaction. Its single ordinary image supplies the
    // identity. Optional descriptions may corroborate it but cannot override it.
    if (!countedArtworkMatches(img, control, description, custom)) return {reason:reactionReason.identity,rule:'counted artwork mismatch'};
    const selected = action.startsWith('remove your ');
    if (selected !== (pressed === 'true') ||
        selected !== group.matches('[class^="reactionMe_"],[class*=" reactionMe_"]')) return {reason:reactionReason.conflict,rule:'counted instruction, pressed or group owner'};
    if (control.getAttribute('aria-disabled') !== 'false' || !enabled(control)) return {reason:reactionReason.state,rule:'counted control disabled'};
    const count = single(all(control, '[class^="reactionCount_"],[class*=" reactionCount_"]'));
    if (!shown(count) || count.parentElement !== control || count.contains(img) || count.closest('[aria-hidden="true"]') ||
        count.innerText.trim() !== numeral || (numeral === '1') !== (noun === 'reaction')) return {reason:reactionReason.count};
    if (!!superCount !== action.includes('super ')) return {emoji, reason:reactionReason.variant};
    return {emoji, identityClass, variant:superCount ? 'super' : 'normal', countedLabel:true};
  }
  const accessorySelector = '[id^="message-accessories-"]';
  const stripIdSelector = '[id^="message-reactions-"]';
  const reactionContent = '[id^="message-content-"],blockquote,article,[class*="repliedMessage_"],' +
    '[class*="markup_"],[class*="embed_"],[class*="forwardedMessage_"],[contenteditable="true"],' +
    'video,audio,picture,[role="toolbar"],[class*="buttonContainer_"],[class*="buttons_"],' + surfaces;
  function reactionRegion(el, host) {
    if (el.closest(rows) !== host.row || el.closest(reactionContent)) return false;
    const strip = el.closest(stripIdSelector);
    if (strip && (strip.id !== 'message-reactions-' + host.id || !uniqueId(strip))) return false;
    const accessories = el.closest(accessorySelector);
    if (!accessories) return true;
    const wrapper = accessories.parentElement;
    return !!strip && strip.parentElement === accessories && accessories.id === 'message-accessories-' + host.id &&
      uniqueId(accessories) && strip.matches('[role="group"]') && wrapper === single(all(host.row,messageWrapper)) &&
      (wrapper.getAttribute('aria-describedby') || '').split(/\s+/).includes(strip.id);
  }
  const addReaction = '[class^="reactionBtn_"],[class*=" reactionBtn_"],[aria-label="Add Reaction" i]';
  const nestedReactionEvidence = [rows, reactionContent, accessorySelector, reactionSelector, addReaction].join(',');
  const innerSelector = '[class^="reactionInner_"],[class*=" reactionInner_"]';
  function simplifiedGroup(group) {
    const strip = group.parentElement;
    if (!strip?.matches(stripIdSelector) || !strip.closest(accessorySelector) || group.closest('[hidden],[inert],[aria-hidden="true"]') ||
        !strip.matches('[class^="reactions_"],[class*=" reactions_"]') ||
        !group.matches('div:is(' + chipSelector + '):is(' + innerSelector + ')') ||
        group.matches('[role],[tabindex],[aria-label],[aria-labelledby],[aria-pressed],[aria-disabled],[aria-expanded]') ||
        group.querySelector(nestedReactionEvidence + ',[role],button,a,[tabindex],[aria-pressed],video,svg,canvas')) return false;
    const img = single(all(group,'img'));
    const count = single(all(group,'[class^="reactionCount_"],[class*=" reactionCount_"]'));
    return shown(img) && img.matches('.emoji') && shown(count) && count.parentElement === group && !count.contains(img);
  }
  function reactionPlacement(host, control) {
    const group = control.closest(reactionSelector);
    if (!group || group.matches(innerSelector) || !host.row.contains(group) || !reactionRegion(control,host) || control.closest(addReaction)) return false;
    if (!control.closest(accessorySelector)) return true;
    const strip = control.closest(stripIdSelector);
    const container = group.parentElement;
    if (container === strip) return true;

    // Test 10 adds one div between the bound strip and the chip. Its own inner
    // button supplies the state. Sibling toggles cannot borrow the strip's binding.
    return container.parentElement === strip && container.matches('div:not([role],[tabindex],[aria-pressed])') &&
      !container.matches(reactionSelector) && group.matches('div:not([role],[tabindex]):is(' + chipSelector + ')') &&
      control.matches('div[role="button"]:is([class^="reactionInner_"],[class*=" reactionInner_"])') &&
      single(all(group, ':scope > :is(button,[role="button"])')) === control && !control.querySelector('button,[role="button"]');
  }
  const reactionOwner = group => group.matches('[class^="reactionMe_"],[class*=" reactionMe_"]');
  function readReaction(control) {
    const group = control.closest(reactionSelector);
    const pressed = control.getAttribute('aria-pressed');
    if (!['true','false'].includes(pressed)) return {reason:reactionReason.state,rule:'pressed unavailable'};
    const mine = reactionOwner(group);
    if ((mine && pressed !== 'true') || ['aria-pressed','aria-selected','aria-checked'].some(attr =>
      group.hasAttribute(attr) && group.getAttribute(attr) !== pressed) || ['aria-selected','aria-checked'].some(attr =>
      control.hasAttribute(attr) && control.getAttribute(attr) !== pressed)) return {reason:reactionReason.conflict,rule:'selection attributes or group owner'};
    return {...reactionIdentity(control,group,pressed), control, group, mine, strip:control.closest(stripIdSelector),
      accessories:control.closest(accessorySelector), enabled:enabled(control), pressed};
  }
  // Walk the bound strip down to the recognized chips. A wrapper can contain
  // both an understood control and a second, unreadable sibling.
  function simplifiedStripComplete(strip, simplified, controls) {
    const chips = new Set([...simplified, ...controls.map(control => control.closest(chipSelector))]);
    function understood(el) {
      if (chips.has(el)) return true;
      if (el.matches(addReaction) && el.matches('button,[role="button"]')) {
        // The Add button can have an SVG icon, but cannot hide another toggle or chip.
        const state = '[aria-pressed],[aria-checked],[aria-selected]';
        return !el.matches(state + ',' + chipSelector + ',' + innerSelector) &&
          (!el.hasAttribute('aria-label') || el.matches('[aria-label="Add Reaction" i]')) &&
          !el.querySelector(state + ',[role="button"],[tabindex]') &&
          all(el,'*').every(node => node instanceof SVGElement && node.matches('svg,g,path,title'));
      }
      if (!el.matches('div,span') || !el.getAttributeNames().every(name =>
          ['class','style','id','hidden','aria-hidden','dir','aria-label'].includes(name)) ||
          ![...el.classList].every(name => /^(?:container|hiddenVisually)_/.test(name))) return false;
      const label = el.getAttribute('aria-label');
      if (label !== null && (label !== 'Add Reaction' || el.childElementCount)) return false;
      if (!el.childElementCount) {
        const text = el.textContent.trim();
        return !text || text === 'Add Reaction';
      }
      return [...el.childNodes].every(node => node.nodeType === Node.ELEMENT_NODE ? understood(node) :
        node.nodeType === Node.COMMENT_NODE || !node.textContent.trim());
    }
    return [...strip.children].every(understood);
  }
  function reactions(host) {
    const localGroups = all(host.row, reactionSelector).filter(el =>
      el.closest(rows) === host.row && !el.closest(reactionContent + ',' + addReaction));
    const groups = localGroups.filter(el => reactionRegion(el,host));
    const controls = visible(host.row, 'button,[role="button"]').filter(control => reactionPlacement(host,control));
    const readings = new Map(controls.map(control => [control,readReaction(control)]));
    const candidates = [...readings.values()];
    const reasons = new Set(candidates.map(chip => chip.reason).filter(Boolean));
    const simplified = groups.filter(group => shown(group) && simplifiedGroup(group));
    if (simplified.length) reasons.add(reactionReason.unavailable);
    const missing = groups.length !== localGroups.length || groups.some(group => {
      if (simplified.includes(group)) return false;
      if (group.matches(stripIdSelector) && simplified.some(chip => chip.parentElement === group)) {
        return !simplifiedStripComplete(group,simplified,controls);
      }
      if (controls.some(control => group.contains(control))) return false;
      const leaves = all(group, '*').filter(el => !el.childElementCount);
      return !leaves.length || leaves.some(el => !el.closest(addReaction));
    });
    if (missing) reasons.add(reactionReason.structure);

    // Without an identity, an unreadable sibling could be a duplicate of any
    // chip on this row. With a known emoji, only its possible variants overlap.
    const verified = [];
    let ambiguousSelectedIdentity = false;
    for (const chip of candidates) {
      if (chip.reason) continue;
      const duplicate = candidates.some(other => other !== chip && other.emoji === chip.emoji && other.variant === chip.variant);
      const ownershipConflict = chip.pressed === 'true' && candidates.some(other =>
        !other.reason && other.pressed === 'true' && other.emoji === chip.emoji && other.variant !== chip.variant &&
        (chip.countedLabel || other.countedLabel));
      if (ownershipConflict) {
        chip.blockedReason = reactionReason.ownership;
        reasons.add(reactionReason.ownership);
        ambiguousSelectedIdentity = true;
      } else if (duplicate) {
        chip.blockedReason = reactionReason.duplicate;
        reasons.add(reactionReason.duplicate);
        if (chip.enabled && chip.pressed === 'true') ambiguousSelectedIdentity = true;
      } else if (missing || simplified.length || candidates.some(other => other.reason && (!other.emoji || other.emoji === chip.emoji))) {
        chip.blockedReason = 'Reaction uniqueness could not be verified.';
      } else {
        verified.push(chip);
      }
    }
    const boundStrip = logicalStrip(host,readings,simplified);
    if (!boundStrip && verified.some(chip => chip.countedLabel)) {
      reasons.add(reactionReason.structure);
      for (const chip of verified) chip.blockedReason = reactionReason.structure;
      verified.length = 0;
    }
    return {verified, groups, readings, reasons, simplified, ambiguousSelectedIdentity, boundStrip,
      rule:groups.length !== localGroups.length ? 'row region' : missing ? 'unreadable group' :
        !boundStrip && groups.length ? 'strip unbound' : undefined};
  }
  // Rebinding requires the complete, uniquely message-bound strip. Older
  // row-local controls remain eligible only under the original exact binding.
  function logicalStrip(host, readings, simplified) {
    const strip = single(all(host.row,stripIdSelector));
    if (!strip || !strip.closest(accessorySelector) || !reactionRegion(strip,host) ||
        !shown(strip) || strip.closest('[hidden],[aria-hidden="true"],[inert]')) return null;
    const controls = [...readings.keys()];
    if (controls.some(c => !strip.contains(c)) ||
        all(strip,'button,[role="button"],[aria-pressed]').some(el =>
          !el.matches(addReaction) && !controls.includes(el)) ||
        !simplifiedStripComplete(strip,simplified,controls)) return null;
    return strip;
  }
  const feedback = '[role="alert"],[role="status"]';
  const content = nested + ',[contenteditable="true"],[class*="markup_"],[class*="embed_"],[class*="forwardedMessage_"]';
  const labeledButton = 'button[aria-label],[role="button"][aria-label]';
  function ownsControl(host, el) {
    return el.closest(rows) === host.row && !el.closest(content + ',' + surfaces + ',' + reactionSelector);
  }
  function controls(host) {
    return visible(host.row, labeledButton).filter(el => ownsControl(host,el) && enabled(el));
  }
  function clickability(el) {
    if (!shown(el) || el.closest('[aria-hidden="true"],[hidden]')) return 'hidden';
    if (!enabled(el)) return 'disabled';
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return 'hidden';
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && el.contains(hit) ? 'available' : 'obstructed';
  }
  // Reaction preparation and claim use the same point and clipping checks.
  // A positioned descendant can escape overflow between it and its containing block.
  function reactionHit(el, panel) {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width/2, y = rect.top + rect.height/2;
    const hit = document.elementFromPoint(x,y);
    let clip = null, state;
    if (!el.isConnected) state = 'presentation-replaced';
    else if (!shown(el) || el.closest('[aria-hidden="true"],[hidden]') || !rect.width || !rect.height) state = 'hidden';
    else if (!enabled(el)) state = 'disabled';
    else if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) state = 'outside-viewport';
    else if (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight) state = 'viewport-clipped';
    else {
      for (let node = el; node && node !== document.documentElement;) {
        const position = getComputedStyle(node).position;
        node = ['absolute','fixed'].includes(position) ? node.offsetParent : node.parentElement;
        if (!node || node === document.documentElement) break;
        const style = getComputedStyle(node);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const r = node.getBoundingClientRect();
        const sx = node.offsetWidth ? r.width/node.offsetWidth : 1;
        const sy = node.offsetHeight ? r.height/node.offsetHeight : 1;
        const left = r.left + node.clientLeft*sx, top = r.top + node.clientTop*sy;
        // client dimensions are integer CSS pixels. Allow for their rounding at the far edge.
        if ((style.overflowX !== 'visible' && (rect.left < left || rect.right > left + (node.clientWidth+0.5)*sx)) ||
            (style.overflowY !== 'visible' && (rect.top < top || rect.bottom > top + (node.clientHeight+0.5)*sy))) {
          clip = node;
          break;
        }
      }
      if (clip) state = 'scrollport-clipped';
      else if (hit && el.contains(hit)) state = 'available';
      else if (panel && hit === panel) state = 'extension-panel';
      else state = hit ? 'other-element' : 'no-hit';
    }
    return {state,hit,clip,rect,x,y};
  }
  // Once pinned, only this exact chip, its row and its owning wrappers can supply evidence.
  function exactChip(t,reactions) {
    const chip = single(reactions.verified.filter(c => c.emoji === t.emoji && c.variant === t.variant));
    return chip?.enabled && chip.control === t.control &&
      chip.countedLabel === t.countedLabel && chip.group === t.group && chip.strip === t.strip &&
      chip.accessories === t.accessories ? chip : null;
  }
  function unselectedInterval(pressed,evidence,since) {
    if (pressed === 'true' && !evidence.observedUnselected) return null;
    if (pressed !== 'false') reject('Discord did not retain the unselected reaction state.');
    evidence.observedUnselected = true;
    return since ?? performance.now();
  }

  // Classify rendered evidence writes without retaining page text or attribute values.
  // Before pinning, style-only changes can settle through fresh geometry and hit samples.
  function reactionMutation(target,binding,bound,records) {
    const context = [bound.self,bound.composer,bound.nav];
    const host = [target.header,target.stamp];
    const anchors = [bound.main,bound.list,bound.panel,...context,target.row,target.authorRow,
      ...host,target.wrapper,target.authorWrapper,...(target.groupPath || []),
      binding?.control,binding?.group,binding?.strip,binding?.accessories].filter(Boolean);
    // Keep the deciding record only for the synchronous caller. Never export it.
    const anchor = records.find(r => [...r.removedNodes].some(node => anchors.some(a => node.contains(a))) ||
      (r.type === 'attributes' && r.attributeName === 'id' && anchors.includes(r.target)));
    if (anchor) return {reason:'anchor changed',record:anchor};
    let presentation = null;
    const strip = binding?.strip || binding?.group;
    for (const record of records) {
      const {target:node,attributeName} = record;
      if (context.some(el => el.contains(node))) return {reason:'account or access evidence',record};
      if (host.some(el => el.contains(node))) return {reason:'author or date evidence',record};
      if (strip?.contains(node)) {
        if (attributeName === 'style') {
          presentation = {reason:'presentation style',record};
          continue;
        }
        if (['aria-pressed','aria-selected','aria-checked'].includes(attributeName)) return {reason:'reaction selection evidence',record};
        if (['alt','src','srcset','data-id','data-name','aria-label'].includes(attributeName)) return {reason:'reaction identity evidence',record};
        return {reason:'reaction strip mutation',record};
      }
      if (record.type === 'attributes' && anchors.includes(node)) return {reason:'anchor attribute',record};
    }
    return presentation;
  }

  const consumedReactions = new WeakSet();
  const outstandingReactionRows = new WeakSet();
  // This object never dispatches. Claim once, immediately before a gesture.
  // A scan closes its trial pin without claiming it.
  function prepareReaction(target,binding,bound,{requireCompleteStrip = true,inspectionOnly = false,evidence = {}} = {}) {
    if (!binding || (requireCompleteStrip && !target.messageStrip) || binding.emoji !== target.emoji ||
        binding.variant !== target.variant || binding.countedLabel !== target.countedLabel) return null;
    const pinned = Object.freeze({...target,...binding});
    let state = 'prepared', since = null, deadline, remaining;
    let invalidation = null;
    const observer = new MutationObserver(changes);
    function close() {
      if (state === 'outstanding' || state === 'paused') outstandingReactionRows.delete(target.row);
      state = 'closed';
      observer.disconnect();
    }
    function changes(records) {
      const reason = records.length && reactionMutation(target,binding,bound,records)?.reason;
      if (reason && (reason === 'anchor changed' || state === 'prepared')) {
        invalidation ||= reason;
        close();
      }
      if (records.some(r => target.row.contains(r.target) || r.target.contains(target.row))) {
        if (since !== null) evidence.stabilityRestarts = (evidence.stabilityRestarts || 0) + 1;
        since = null;
      }
    }
    function read(outcome = false) {
      changes(observer.takeRecords());
      if (state === 'closed' || document.hidden || !sameScope(bound,scope(bound.peer ? 'one-to-one' : 'server-text')) ||
          visible(document,surfaces).length) reject('Reaction preparation is no longer valid.');
      const reading = reactions(reviewedHost(target,bound));
      const current = reading.readings.get(pinned.control);
      if (outcome && current?.animating && current.group === pinned.group && current.strip === pinned.strip &&
          current.accessories === pinned.accessories) return current;
      if (requireCompleteStrip && (reading.reasons.size || reading.boundStrip !== pinned.strip)) return null;
      return exactChip(pinned,reading);
    }
    function verified() {
      if (state !== 'prepared') return false;
      try {
        if (!consumedReactions.has(target) && !outstandingReactionRows.has(target.row) &&
            read()?.pressed === 'true') return true;
      } catch (error) { if (!(error instanceof EvidenceError)) throw error; }
      close();
      return false;
    }
    function ready() {
      if (!verified()) return false;
      if (reactionHit(pinned.control).state === 'available') return true;
      close();
      return false;
    }
    if (!(inspectionOnly ? verified() : ready())) return null;
    observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});
    return Object.freeze({control:pinned.control, verified, ready, close,
      get invalidation() { return invalidation; },
      claim() {
        if (inspectionOnly || !ready()) return false;
        if (!document.hasFocus()) { close(); return false; }
        consumedReactions.add(target);
        outstandingReactionRows.add(target.row);
        state = 'outstanding';
        deadline = performance.now() + 3500;
        return true;
      },
      pause() {
        if (state !== 'outstanding') return;
        remaining = Math.max(0,deadline - performance.now());
        since = null;
        state = 'paused';
      },
      resume() {
        if (state !== 'paused') return;
        deadline = performance.now() + remaining;
        state = 'outstanding';
      },
      confirmed() {
        if (state !== 'outstanding') reject('No outstanding reaction on this binding.');
        try {
          const chip = read(true);
          if (!chip || performance.now() >= deadline || !document.hasFocus()) reject('Could not confirm the exact prepared reaction.');
          if (chip.animating) {
            evidence.animationObserved = true;
            since = null;
            return false;
          }
          evidence.reactionPressed = chip.pressed === 'true';
          since = unselectedInterval(chip.pressed,evidence,since);
          if (since === null || performance.now() - since < 750) return false;
          close();
          return true;
        } catch (error) {
          close();
          throw error;
        }
      }
    });
  }
  function inspectMore(host) {
    const buttons = all(host.row,labeledButton);
    const matches = buttons.filter(el => /^(More|More Options|More message actions)$/i.test(el.getAttribute('aria-label').trim()));
    const wrapper = single(all(host.row,messageWrapper));
    const owned = matches.filter(el => {
      if (!ownsControl(host,el)) return false;
      if (el.parentElement === host.row || el.parentElement === wrapper) return true;
      const group = el.closest('[role="group"],[role="toolbar"]');
      if (!group) return false;
      const container = group.parentElement;
      return (group.matches('[role="toolbar"]') && [host.row,wrapper].includes(container)) ||
        (container.matches('[class^="buttonContainer_"],[class*=" buttonContainer_"]') && container.parentElement === wrapper);
    });
    const counts = {labeledButtons:buttons.length, moreLabels:matches.length, owned:owned.length, hidden:0, disabled:0, obstructed:0, available:0};
    let candidate;
    for (const el of owned) {
      const state = clickability(el);
      counts[state]++;
      if (state === 'available') candidate = el;
    }
    return {matches, owned, control:single(owned), opener:owned.length === 1 ? candidate : null, counts};
  }
  function uniqueId(el) {
    return !!el.id && single(all(document, '#' + CSS.escape(el.id))) === el;
  }
  function menuEvidence(menu, opener, target) {
    const row = menu.closest(rows);
    const controlsId = opener.getAttribute('aria-controls');
    const labelId = menu.getAttribute('aria-labelledby');
    const owners = menu.id ? all(document, '[aria-controls~="' + CSS.escape(menu.id) + '"]') : [];
    const evidence = {
      // Opening a menu may cover its opener. Verify the original visible control
      // and its identity here; only click targets must pass the center hit test.
      rowOwnedOpener:(inspectMore(target).control === opener) && enabled(opener) && !opener.closest('[aria-hidden="true"],[hidden]'),
      menuRegion:!menu.closest(content) && (!row || row === target.row),
      menuId:!menu.id ? 'absent' : uniqueId(menu) ? 'unique' : 'duplicate',
      controlsOwners:owners.length,
      ownerMatches:!owners.length || single(owners) === opener,
      controlsLink:controlsId === null ? 'absent' : menu.id && controlsId === menu.id ? 'matched' : 'conflict',
      labelLink:labelId === null ? 'absent' : uniqueId(opener) && labelId === opener.id ? 'matched' : 'conflict',
      detailsLink:!menu.hasAttribute('aria-details') ? 'absent' : boundToRow(menu,target,true) ? 'matched' : 'conflict'
    };
    evidence.linked = evidence.rowOwnedOpener && evidence.menuRegion && evidence.menuId !== 'duplicate' && evidence.ownerMatches &&
      evidence.controlsLink !== 'conflict' && evidence.labelLink !== 'conflict' && evidence.detailsLink !== 'conflict' &&
      (evidence.controlsLink === 'matched' || evidence.labelLink === 'matched');
    return evidence;
  }
  function boundToRow(surface, target, present) {
    // Only a relationship declared by the application surface itself is proof.
    // User-authored links, excerpts and copied timestamp IDs are never evidence.
    if (surface.closest(content + ',' + rows) || surface.getAttribute('aria-details') !== target.rowId) return false;
    const matches = all(document, '#' + CSS.escape(target.rowId));
    return present ? single(matches) === target.row : !target.row.isConnected && matches.length === 0;
  }
  function surfaceControls(surface, selector) {
    return visible(surface, selector).filter(el => !el.closest(content + ',' + rows) && el.closest(surfaces) === surface);
  }
  globalThis.DiscordWiperDOM = Object.freeze({rows, surfaces, all, single, shown, enabled, visible, label, reject,
    scope, sameScope, rowInfo, discoveryHeading, regroupedPeer, precedingPaint, reviewedHost, reactions, exactChip, prepareReaction, reactionMutation, reactionReason, inspectMore, clickability, reactionHit, uniqueId, menuEvidence, boundToRow, surfaceControls, feedback,
    EvidenceError, account, avatarResource, decorationResource, presentationResource, currentAccount, accountPanels, profileControls, activeRoute, selectedLinks, writableComposers,
    accountSources, rowSelectors, readRow, matchesGroupHead, groupStart, avatarSelector,
    headerSelector, toolbarSelector, headerRegions, dmHeaderEvidence, channelIconNames, reactionPlacement, controls,
    rowId, nested, historySelector, panelSelector, stripSelector, profileSelector, settingsSelector, wrapperSelector,
    composerSelector, reactionSelector, messageWrapper, addReaction, animationObserved, artworkChange, rememberLayers, seedLayers, decorativeState, presentationLayersSafe, verifiedGroupsSafe, temporaryGroupShape, layerSelector, reactionOwner, attributeKind, animationClass});
})();
