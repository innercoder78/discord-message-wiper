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
  const composerSelector = '[role="textbox"][contenteditable="true"]';
  const reactionSelector = '[class*="reaction_"],[id^="message-reactions-"]';
  const surfaces = '[role="menu"],[role="dialog"],[aria-modal="true"]';
  const nested = '[id^="message-content-"],[id^="message-accessories-"],[class*="repliedMessage_"],blockquote,article';
  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const single = items => items.length === 1 ? items[0] : null;
  const shown = el => !!el?.isConnected && el.checkVisibility({visibilityProperty: true, opacityProperty: true}) && !!el.getClientRects().length;
  const visible = (root, selector) => all(root, selector).filter(shown);
  const enabled = el => shown(el) && !el.closest(':disabled,[aria-disabled="true"],[inert]');
  class EvidenceError extends Error {}
  const reject = reason => { throw new EvidenceError(reason); };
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
    return {explicit, strips, wrappers};
  }
  function currentAccount() {
    const panels = accountPanels();
    const panel = single(panels);
    if (!panel) reject((panels.length ? 'Multiple account panels are visible.' : 'The account panel was not found.') +
      ' Open the desktop layout with your lower-left account controls visible.');
    const {explicit, wrappers} = profileControls(panel);
    if (explicit.length > 1 || wrappers.length > 1 ||
        (explicit.length && wrappers.length && !explicit[0].contains(wrappers[0]) && !wrappers[0].contains(explicit[0]))) {
      reject('The account panel has multiple profile controls. Close extra profile or voice panels and scan again.');
    }
    const self = wrappers[0] || explicit[0];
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
    if (wrappers.length) images.push(...visible(self, 'img[class^="avatar_"],img[class*=" avatar_"]'));
    return {images, sources:[...links, ...images, ...controls.filter(el => el.matches('img'))]};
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
  function dmProfileControls(main, list) {
    const toolbars = visible(main.parentElement, 'header,[role="toolbar"],section[aria-label="Channel header"],div[class^="toolbar_"]');
    return toolbars.filter(bar => !list.contains(bar) && !bar.closest('aside,nav,' + surfaces + ',' + nested) &&
      (!bar.closest('main,[role="main"]') || main.contains(bar))).flatMap(bar =>
      visible(bar, '[role="button"][aria-label],button[aria-label]').filter(el => /^(Show|Hide) User Profile$/i.test(label(el))));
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
    if (!composer) reject('Conversation access changed or its writable message box is unavailable.');
    let peer = null;
    if (guild === '@me') {
      peer = identity(visible(nav, 'img,a[href^="/users/"]'));
      if (!peer || peer === operator) reject('The selected DM sidebar entry has no distinct peer account ID. Open a one-on-one DM with its sidebar visible.');
      if (!dmProfileControls(main, list).length) reject('The DM header has no recognizable one-on-one profile control. Close other panes and scan again.');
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
  function rowInfo(row, s, exclude = () => null) {
    const match = rowId.exec(row.id);
    if (!match || match[1] !== s.channel || !shown(row) || row.closest('ol') !== s.list ||
        row.parentElement.closest(rows) || !s.list.contains(row)) return exclude('Row identity or history');
    if (row.matches('[class*="systemMessage_"]') || visible(row,'[class*="botTag_"],[class*="threadStarterMessage_"],[class*="systemMessage_"]').length) return exclude('Special message type');
    const id = match[2];
    const {owned, headers, timestamps} = rowSelectors(row,id);
    const header = single(headers), stamp = single(timestamps);
    if (!header) return exclude('Row-local author header');
    const names = visible(header, '[class^="username_"],[class*=" username_"]').filter(owned);
    if (names.length > 1) return exclude('Ambiguous displayed author');
    if (!stamp || !/(?:Z|[+-]\d\d:\d\d)$/.test(stamp.dateTime)) return exclude('Original sent time');
    const author = identity([...visible(row,'img[class*="avatar_"]').filter(owned),
      ...visible(header, 'a[href^="/users/"]'), ...(header.matches('a') ? [header] : [])]);
    const time = Date.parse(stamp.dateTime);
    if (!Number.isFinite(time)) return exclude('Original sent time');
    if (!author || (s.peer && author !== s.peer && author !== s.operator)) return exclude('Row-local account ID');
    return { row, id, author, time, name: (names[0] || header).textContent };
  }
  function rowSelectors(row,id) {
    const owned = el => el.closest(rows) === row && !el.closest(nested);
    const headers = visible(row, '[id="message-username-' + id + '"]').filter(owned);
    const timestamps = visible(row, '[id="message-timestamp-' + id + '"] time[datetime],time[id="message-timestamp-' + id + '"][datetime]').filter(owned);
    return {owned, headers, timestamps};
  }
  function reactionIdentity(control) {
    const img = single(visible(control, 'img'));
    if (!img || control.hasAttribute('aria-labelledby')) return null;
    if (!URL.canParse(img.currentSrc || img.src, location.href)) return null;
    const url = new URL(img.currentSrc || img.src, location.href);
    const custom = url.origin === 'https://cdn.discordapp.com' && /^\/emojis\/(\d{15,22})\.(?:webp|png|gif)$/.exec(url.pathname);
    const unicode = url.origin === location.origin && url.pathname.startsWith('/assets/') && /^\p{RGI_Emoji}$/v.test(img.alt);
    if (!custom && !unicode) return null;

    // Parse the chip's own accessible label. Emoji names can contain words
    // such as "super"; neither those names nor the absence of a badge is a variant.
    const name = img.alt;
    const prefix = name + ', ';
    const label = control.getAttribute('aria-label') || '';
    if (!name || !label.startsWith(prefix)) return null;
    const variant = /^(normal|super) reaction$/i.exec(label.slice(prefix.length))?.[1].toLowerCase();
    if (!variant) return null;
    return {emoji:custom ? 'custom/' + custom[1] : name, variant, name};
  }
  function reactionGroups(host) {
    return visible(host.row, reactionSelector).filter(el => el.closest(rows) === host.row && !el.closest(nested));
  }
  function reactionControls(host) {
    return visible(host.row, 'button[aria-pressed],[role="button"][aria-pressed]').filter(control => {
      const group = control.closest(reactionSelector);
      const strip = control.closest('[id^="message-reactions-"]');
      return group && host.row.contains(group) && control.closest(rows) === host.row && !control.closest(nested) &&
        (!strip || strip.id === 'message-reactions-' + host.id);
    });
  }
  function reactions(host, missingState) {
    const found = [];
    for (const control of reactionControls(host)) {
      const identity = reactionIdentity(control);
      const pressed = control.getAttribute('aria-pressed');
      if (!identity || !['true','false'].includes(pressed)) reject('The reaction control has an unclear emoji, variant or selected state. Turn off reaction removal to scan messages alone.');
      found.push({...identity, control, pressed, enabled:enabled(control)});
    }
    if (missingState && reactionGroups(host).some(group => !found.some(chip => group.contains(chip.control)))) missingState();
    return found;
  }
  function controls(host) {
    return visible(host.row, 'button[aria-label],[role="button"][aria-label]').filter(el =>
      enabled(el) && el.closest(rows) === host.row && !el.closest(nested));
  }
  const moreControls = host => controls(host).filter(el => /^(More|More Options|More message actions)$/i.test(label(el)));
  const feedback = '[role="alert"],[role="status"]';
  const content = nested + ',[contenteditable="true"],[class*="markup_"],[class*="embed_"],[class*="forwardedMessage_"]';
  function uniqueId(el) {
    return !!el.id && single(all(document, '#' + CSS.escape(el.id))) === el;
  }
  function linkedMenu(menu, opener, target) {
    if (menu.closest(content) || !controls(target).includes(opener)) return false;
    const row = menu.closest(rows);
    if (row && row !== target.row) return false;
    const controlsId = opener.getAttribute('aria-controls');
    const labelId = menu.getAttribute('aria-labelledby');
    if (menu.id) {
      if (!uniqueId(menu)) return false;
      const owners = all(document, '[aria-controls~="' + CSS.escape(menu.id) + '"]');
      if (owners.length && single(owners) !== opener) return false;
    }
    if (controlsId !== null && (!menu.id || controlsId !== menu.id)) return false;
    if (labelId !== null && (!uniqueId(opener) || labelId !== opener.id)) return false;
    if (menu.hasAttribute('aria-details') && !boundToRow(menu,target,true)) return false;
    return controlsId !== null || labelId !== null;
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
    scope, sameScope, rowInfo, reactions, moreControls, uniqueId, linkedMenu, boundToRow, surfaceControls, feedback,
    EvidenceError, account, currentAccount, accountPanels, profileControls, activeRoute, selectedLinks, writableComposers,
    accountSources, rowSelectors,
    dmProfileControls, channelIconNames, reactionControls, reactionGroups, reactionIdentity, controls,
    rowId, nested, historySelector, panelSelector, stripSelector, profileSelector, settingsSelector, wrapperSelector,
    composerSelector, reactionSelector});
})();
