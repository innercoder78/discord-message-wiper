// Runs in Chrome's isolated world. All evidence comes from rendered Discord UI.
(() => {
  'use strict';
  const rows = 'li[id^="chat-messages-"]';
  const surfaces = '[role="menu"],[role="dialog"],[aria-modal="true"]';
  const nested = '[id^="message-content-"],[id^="message-accessories-"],[class*="repliedMessage_"],blockquote,article';
  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const single = items => items.length === 1 ? items[0] : null;
  const shown = el => !!el?.isConnected && el.checkVisibility({visibilityProperty: true, opacityProperty: true}) && !!el.getClientRects().length;
  const visible = (root, selector) => all(root, selector).filter(shown);
  const enabled = el => shown(el) && !el.closest(':disabled,[aria-disabled="true"],[inert]');
  const reject = reason => { throw new Error(reason); };
  const label = el => (el.getAttribute('aria-label') || el.textContent).trim();

  // Only account-bearing avatar paths and profile links count. Default avatars,
  // group icons, nicknames, arbitrary image URLs and avatar pixels convey no ID.
  function account(el) {
    const url = new URL(el.tagName === 'A' ? el.href : el.currentSrc || el.src, location.href);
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
  function scope() {
    const route = /^\/channels\/(@me|\d{15,22})\/(\d{15,22})(?:\/\d{15,22})?\/?$/.exec(location.pathname);
    if (location.origin !== 'https://discord.com' || !route || document.hidden) reject('Open a conversation in the active Discord Web tab.');
    const [, guild, channel] = route;
    const list = single(visible(document, 'ol[data-list-id="chat-messages"]'));
    const main = list?.closest('main,[role="main"]');
    if (!main || list.closest('[role="dialog"],aside')) reject('Cannot identify one primary message history. Close extra panes and scan again.');
    const nav = single(visible(document, 'a[href="/channels/' + guild + '/' + channel + '"]').filter(a =>
      !main.contains(a) && !!a.closest('[aria-current="page"],[aria-selected="true"],[class*="modeSelected_"],[class*="selected_"]')));
    if (!nav) reject('The selected navigation item does not identify this conversation.');
    const panel = single(visible(document, '[aria-label="User area"],[aria-label="User Area"]'));
    const self = panel && single(visible(panel, '[aria-label="Set Status" i],[aria-label="Your profile" i],[aria-label="Your account" i]'));
    const operator = self && identity([...(self.matches('a,img') ? [self] : []), ...visible(self, 'img,a[href^="/users/"]')]);
    if (!operator) reject('Cannot verify your account from the visible user panel.');
    const composer = single(visible(main, '[role="textbox"][contenteditable="true"]').filter(el => !el.closest(rows) && enabled(el)));
    if (!composer) reject('Conversation access changed or its writable message box is unavailable.');
    let peer = null;
    if (guild === '@me') {
      peer = identity(visible(nav, 'img,a[href^="/users/"]'));
      const toolbar = visible(main.parentElement, 'header,[role="toolbar"],section[aria-label="Channel header"]');
      const profile = toolbar.some(bar => !list.contains(bar) && !bar.closest('aside,[role="dialog"]') &&
        visible(bar, '[role="button"][aria-label],button[aria-label]').some(el => /^(Show|Hide) User Profile$/i.test(label(el))));
      if (!peer || peer === operator || !profile) reject('Cannot verify a one-on-one DM from its peer and profile toolbar.');
    } else {
      const icons = visible(nav, 'svg[aria-label],svg title').map(el => el.getAttribute('aria-label') || el.textContent);
      if (!icons.some(name => /^(?:Text|Text Channel|Text icon|Text Channel icon)$/i.test(name))) reject('Cannot verify the selected channel as an ordinary text channel.');
    }
    return { list, nav, main, panel, composer, operator, peer, guild, channel, url: location.href,
      title: nav.getAttribute('aria-label') || nav.textContent.trim() || channel };
  }
  function sameScope(a, b) {
    return ['list','nav','main','panel','composer','operator','peer','guild','channel','url'].every(k => a[k] === b[k]);
  }
  function rowInfo(row, s) {
    const match = /^chat-messages-(\d{15,22})-(\d{15,22})$/.exec(row.id);
    if (!match || match[1] !== s.channel || !shown(row) || row.closest('ol') !== s.list ||
        row.parentElement.closest(rows) || !s.list.contains(row)) return null;
    if (row.matches('[class*="systemMessage_"]') || visible(row,'[class*="botTag_"],[class*="threadStarterMessage_"],[class*="systemMessage_"]').length) return null;
    const id = match[2];
    const owned = el => el.closest(rows) === row && !el.closest(nested);
    const header = single(visible(row, '[id="message-username-' + id + '"]').filter(owned));
    const stamp = single(visible(row, '[id="message-timestamp-' + id + '"] time[datetime],time[id="message-timestamp-' + id + '"][datetime]').filter(owned));
    if (!header || !stamp || !/(?:Z|[+-]\d\d:\d\d)$/.test(stamp.dateTime)) return null;
    const author = identity([...visible(row,'img[class*="avatar_"]').filter(owned),
      ...visible(header, 'a[href^="/users/"]'), ...(header.matches('a') ? [header] : [])]);
    const time = Date.parse(stamp.dateTime);
    if (!author || !Number.isFinite(time) || (s.peer && author !== s.peer && author !== s.operator)) return null;
    return { row, id, author, time, name: header.textContent.trim() };
  }
  function reactions(host) {
    const found = [];
    for (const control of visible(host.row, 'button[aria-pressed],[role="button"][aria-pressed]')) {
      if (!enabled(control) || control.closest(rows) !== host.row ||
          !control.closest('[class*="reaction_"],[id="message-reactions-' + host.id + '"]') ||
          control.closest('[id^="message-content-"],[class*="repliedMessage_"],blockquote,article')) continue;
      const img = single(visible(control,'img'));
      if (!img) continue;
      const url = new URL(img.currentSrc || img.src, location.href);
      const custom = url.origin === 'https://cdn.discordapp.com' && /^\/emojis\/(\d{15,22})\.(?:webp|png|gif)$/.exec(url.pathname);
      const emoji = custom ? 'custom/' + custom[1] : /^\p{RGI_Emoji}$/v.test(img.alt) ? img.alt : null;
      if (emoji) found.push({control, emoji, name: img.alt, pressed: control.getAttribute('aria-pressed')});
    }
    return found;
  }
  function controls(host) {
    return visible(host.row, 'button[aria-label],[role="button"][aria-label]').filter(el =>
      enabled(el) && el.closest(rows) === host.row && !el.closest(nested));
  }
  function linkedMenu(menu, opener, target, scope) {
    if (target.row.contains(menu) || targetMarker(menu,target,scope)) return true;
    if (opener.id && menu.getAttribute('aria-labelledby') === opener.id &&
        document.querySelectorAll('[id="' + CSS.escape(opener.id) + '"]').length === 1) return true;
    if (!menu.id || opener.getAttribute('aria-controls') !== menu.id) return false;
    // Some clients reuse a global menu id for every row's opener.
    const linked = visible(scope.list,'[aria-controls]').filter(el => el.getAttribute('aria-controls') === menu.id);
    return single(linked) === opener;
  }
  function targetMarker(root, target, s) {
    // Only message UI chrome can bind an action surface. A pasted user link or
    // quoted reply inside a message body must never bind a confirmation.
    const path = '/channels/' + s.guild + '/' + s.channel + '/' + target.id;
    const markers = visible(root, '[id^="message-timestamp-"],a[href^="/channels/"]').filter(el => !el.closest(nested));
    return markers.length > 0 && markers.every(el => el.tagName === 'A' ?
      el.getAttribute('href') === path : el.id === 'message-timestamp-' + target.id);
  }
  globalThis.DiscordWiperDOM = Object.freeze({rows, surfaces, all, single, shown, enabled, visible, label, reject,
    scope, sameScope, rowInfo, reactions, controls, linkedMenu, targetMarker});
})();
