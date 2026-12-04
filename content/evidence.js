// Evidence contract for the offline fixture. These selectors have no verified
// meaning in Discord. Neither this file nor the run controller is injected.
const ConversationEvidence = (() => {
  'use strict';

  const id = /^\d{15,25}$/;
  const route = /^#(\/channels\/(@me|\d{15,25})\/(\d{15,25}))(?:\/\d{15,25})?$/;
  const instant = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  const surfaces = '[role="menu"], [role="dialog"], [aria-modal="true"]';
  const serverKinds = ['server-text', 'server-announcement'];
  const threadKinds = ['public-thread', 'private-thread'];
  const threadPanes = 'main[data-pane="thread-full"], main > aside[data-pane="thread-side"]';
  const forumPane = 'main > aside[data-pane="forum-post"]';
  const forumLayouts = ['forum-list', 'forum-gallery'];
  const voiceKind = 'voice-chat';
  const voicePane = 'aside[data-pane="voice-chat"]';
  const voiceToggle = 'button[aria-label="Voice text chat"]';
  const selectedNav = 'a[aria-current="page"], a[aria-current="true"][aria-label="Selected server"]';
  const historyList = 'ol[aria-label="Message history"]';
  const replyList = 'ol[aria-label="Post replies"]';
  const voiceHistory = 'ol[aria-label="Voice text history"]';
  const actionsLayer = '[aria-label="Message actions layer"]';
  const resultsArea = 'section[aria-label="Action results"]';
  const rowEvidence = 'a[aria-label="Author"], a[aria-label="Message link"], time[aria-label="Sent"]';

  function visible(el) {
    return Boolean(el?.isConnected && el.getClientRects().length &&
      !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  }

  function one(scope, selector) {
    const matches = scope.querySelectorAll(selector);
    return matches.length === 1 && visible(matches[0]) ? matches[0] : null;
  }

  function enabled(button) {
    return button instanceof HTMLButtonElement && visible(button) &&
      !button.matches(':disabled') && !button.closest('[aria-disabled="true"]');
  }

  function profile(link) {
    if (link?.dataset.kind !== 'user') return null;
    return link.getAttribute('href')?.match(/^\/users\/(\d{15,25})$/)?.[1];
  }

  function inConversation(element, { channel, server, parent }) {
    return element.dataset.channel === channel && (element.dataset.server ?? null) === server &&
      (element.dataset.parent ?? null) === (parent ?? null);
  }

  function onTarget(element, target) {
    return inConversation(element, target) && element.dataset.message === target.message &&
      element.dataset.account === target.operatorId &&
      (target.conversationKind !== 'server-text' || element.dataset.author === target.author) &&
      (target.conversationKind !== 'forum-post' || element.dataset.operationScope === 'forum-reply') &&
      (!target.chatPaneId || (element.dataset.operationScope === 'voice-chat-message' &&
        element.dataset.chatPane === target.chatPaneId));
  }

  function selectedServer(server) {
    const link = one(document, 'nav a[aria-current="true"][aria-label="Selected server"]');
    return link?.dataset.kind === 'server' && link.getAttribute('href') === '/servers/' + server ? link : null;
  }

  function childEvidence(base, routeChannel) {
    const { server, nav, kind, operatorId, layer } = base;
    const forum = kind === 'forum-post';
    const channel = nav.dataset.channel;
    const parentLink = one(document, forum ? 'nav a[aria-label="Forum parent"]' : 'nav a[aria-label="Thread parent"]');
    const parent = parentLink?.dataset.channel;
    const parentKind = parentLink?.dataset.kind;
    const serverLink = selectedServer(server);
    const pane = one(document, forum ? forumPane : threadPanes);
    if (!serverLink || !pane || !id.test(channel) || !id.test(parent) || channel === parent ||
        !(forum ? parentKind === 'forum' : serverKinds.includes(parentKind))) return null;

    const layout = (forum ? pane.parentElement : pane).dataset.pane;
    const parentScope = { channel: parent, server };
    const parentPane = forum || layout === 'thread-side' ? pane.parentElement : null;
    const parentLayout = forum ? forumLayouts.includes(layout) : parentPane?.dataset.pane === 'conversation';
    const channelPath = '/channels/' + server + '/' + channel;
    if (nav.getAttribute('href') !== channelPath || !inConversation(parentLink, parentScope) ||
        parentLink.getAttribute('href') !== '/channels/' + server + '/' + parent ||
        !(routeChannel === (parentPane ? parent : channel) || (forum && routeChannel === channel)) ||
        (parentPane && (!parentLayout || parentPane.dataset.kind !== parentKind || !inConversation(parentPane, parentScope)))) return null;

    const ctx = { ...base, channel, channelPath, parent, parentKind, layout, parentLink, pane, parentPane, serverLink };
    const header = one(pane, ':scope > header[data-kind]');
    const root = one(pane, ':scope > ' + (forum ? replyList : historyList));
    const feedback = one(pane, ':scope > ' + resultsArea);
    if (![nav, pane, header, root, layer, feedback].every(el =>
      el && el.dataset.kind === kind && inConversation(el, ctx))) return null;

    const access = one(header, forum ? ':scope > [aria-label="Post access"]' : ':scope > [aria-label="Thread access"]');
    const titleElement = one(header, forum ? ':scope > [aria-label="Post name"]' : ':scope > [aria-label="Thread name"]');
    const title = titleElement?.textContent.trim();
    const membership = access?.dataset.membership;
    if (!title || !access || !inConversation(access, ctx) || access.dataset.account !== operatorId ||
        access.dataset.access !== 'granted' || access.dataset.permission !== 'granted' ||
        access.dataset.open !== 'true' || access.dataset.archived !== 'false' || access.dataset.locked !== 'false' ||
        (!forum && !(membership === 'member' || (kind === 'public-thread' && membership === 'nonmember')))) return null;

    const bound = { ...ctx, header, root, feedback, access, titleElement, title };
    if (!forum) return { ...bound, membership };

    const starter = one(header, ':scope > a[aria-label="Post starter"]');
    const starterId = starter?.dataset.message;
    if (!starter || !id.test(starterId) || !inConversation(starter, ctx) ||
        starter.getAttribute('href') !== channelPath + '/' + starterId) return null;
    return { ...bound, starter, starterId };
  }

  function voiceEvidence(base, channel, channelPath) {
    const { server, nav, kind, operatorId, layer } = base;
    const serverLink = selectedServer(server);
    const toggle = one(document, 'nav ' + voiceToggle);
    const pane = one(document, voicePane);
    const chatPaneId = pane?.id;
    if (!serverLink || !pane?.parentElement.matches('main') ||
        !chatPaneId || document.querySelectorAll('#' + CSS.escape(chatPaneId)).length !== 1 ||
        nav.getAttribute('href') !== channelPath || toggle?.getAttribute('aria-expanded') !== 'true' ||
        toggle.getAttribute('aria-controls') !== chatPaneId || layer.parentElement !== pane) return null;

    const header = one(pane, ':scope > header[data-kind]');
    const root = one(pane, ':scope > ' + voiceHistory);
    const feedback = one(pane, ':scope > ' + resultsArea);
    const scope = { server, channel };
    if (![nav, toggle, pane, header, root, layer, feedback].every(el =>
      el && el.dataset.kind === kind && inConversation(el, scope))) return null;

    const access = one(header, ':scope > [aria-label="Voice chat access"]');
    const titleElement = one(header, ':scope > [aria-label="Voice channel name"]');
    const title = titleElement?.textContent.trim();
    if (!title || !access || !inConversation(access, scope) || access.dataset.account !== operatorId ||
        access.dataset.access !== 'granted' || access.dataset.permission !== 'granted' ||
        access.dataset.open !== 'true') return null;
    return { ...base, channel, channelPath, chatPaneId, serverLink, toggle, pane, header, root,
      feedback, access, titleElement, title };
  }

  function paneContextChanged(ctx, record) {
    const { target, type, attributeName, oldValue } = record;
    const forum = ctx.kind === 'forum-post';
    const voice = ctx.kind === voiceKind;
    const panes = voice ? voicePane : forum ? forumPane : threadPanes;
    const parentLabel = forum ? 'Forum parent' : 'Thread parent';
    const navigation = selectedNav + ', ' + (voice ? voiceToggle : 'a[aria-label="' + parentLabel + '"]');
    const list = voice ? voiceHistory : forum ? replyList : historyList;
    const listLabel = voice ? 'Voice text history' : forum ? 'Post replies' : 'Message history';
    const headerLabels = voice ? ['Voice chat access', 'Voice channel name']
      : forum ? ['Post access', 'Post name', 'Post starter'] : ['Thread access', 'Thread name'];
    if (ctx.titleElement.contains(target)) return true;
    if (type === 'attributes') {
      // The previous value can reveal a competing selection that already reverted.
      if (attributeName === 'aria-current' && target.matches('nav a')) {
        return oldValue === 'page' || target.matches(navigation) ||
          (oldValue === 'true' && target.getAttribute('aria-label') === 'Selected server');
      }
      if (attributeName === 'data-pane') {
        if (target.matches(panes)) return true;
        if (voice || forum) return oldValue === ctx.kind && target.matches('aside');
        return (oldValue === 'thread-full' && target.matches('main')) ||
          (oldValue === 'thread-side' && target.matches('main > aside'));
      }
      if (attributeName === 'data-kind') {
        return target.parentElement === ctx.pane && target.matches('header') &&
          (oldValue !== null || target.hasAttribute('data-kind'));
      }
      if (voice && attributeName === 'id') return oldValue === ctx.chatPaneId || target.id === ctx.chatPaneId;
      if (attributeName === 'aria-label') {
        const labels = [oldValue, target.getAttribute('aria-label')];
        return labels.includes('Message actions layer') ||
          (target.matches('a') && labels.includes('Current account')) ||
          (target.matches('nav a') && (labels.includes('Selected server') || (!voice && labels.includes(parentLabel)))) ||
          (voice && target.matches('nav button') && labels.includes('Voice text chat')) ||
          (target.parentElement === ctx.pane && ((target.matches('ol') && labels.includes(listLabel)) ||
            (target.matches('section') && labels.includes('Action results')))) ||
          (target.parentElement === ctx.header && headerLabels.some(label => labels.includes(label)));
      }
      return false;
    }
    if (type !== 'childList') return false;
    const globalSlots = panes + ', a[aria-label="Current account"], ' + actionsLayer +
      (voice ? ', #' + CSS.escape(ctx.chatPaneId) : '');
    const headerParts = headerLabels.map(label => '[aria-label="' + label + '"]').join(', ');
    return [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE && (
      node.matches(globalSlots) || node.querySelector(globalSlots) ||
      (!voice && target.matches?.('main') && node.matches(forum ? 'aside[data-pane="forum-post"]' : 'aside[data-pane="thread-side"]')) ||
      (target.closest?.('nav') && node.matches(navigation)) || node.querySelector('nav :is(' + navigation + ')') ||
      (target === ctx.pane && node.matches('header[data-kind], ' + list + ', ' + resultsArea)) ||
      (target === ctx.header && node.matches(headerParts))
    ));
  }

  function groupEvidence(ctx) {
    const { nav, header, root, layer, feedback, operatorId } = ctx;
    if (!inConversation(nav, ctx) || root.dataset.kind !== ctx.kind ||
        root.parentElement.dataset.pane !== 'conversation' || nav.hasAttribute('data-peer') ||
        header.querySelector(':scope > [aria-label="DM peer"]') ||
        !inConversation(layer, ctx) || !inConversation(feedback, ctx)) return null;

    const roster = one(header, ':scope > [aria-label="Group members"]');
    const groupName = one(header, ':scope > [aria-label="Group name"]');
    const title = groupName?.textContent.trim();
    if (!title || !roster || !inConversation(roster, ctx) || roster.dataset.complete !== 'true') return null;
    const members = Array.from(roster.children, link => link.matches('a') && visible(link) && profile(link));
    if (members.length < 2 || members.some(member => !member) ||
        new Set(members).size !== members.length || !members.includes(operatorId)) return null;
    return { ...ctx, roster, groupName, title, membership: members.sort().join(' ') };
  }

  function context(panel) {
    const offline = location.protocol === 'file:' || location.origin === 'https://dm-fixture.invalid';
    if (!offline || !visible(panel)) return null;
    const path = location.hash.match(route);
    if (!path) return null;
    const [, channelPath, area, channel] = path;
    const server = area === '@me' ? null : area;
    const scope = { channel, server };
    const nav = one(document, 'nav a[aria-current="page"]');
    const kind = nav?.dataset.kind;
    const account = one(document, 'a[aria-label="Current account"]');
    const layer = one(document, actionsLayer);
    const operatorId = profile(account);
    if (!layer || !operatorId) return null;
    const base = { server, kind, href: location.href, operatorId, nav, account, panel, layer };
    if (server && (kind === 'forum-post' || threadKinds.includes(kind))) return childEvidence(base, channel);
    if (server && kind === voiceKind) return voiceEvidence(base, channel, channelPath);

    const supportedKinds = server ? serverKinds : ['one-to-one', 'group-dm'];
    const header = one(document, 'main > header[data-kind]');
    const root = one(document, 'main > ol[aria-label="Message history"]');
    const feedback = one(document, 'main > section[aria-label="Action results"]');
    if (!supportedKinds.includes(kind) || !header || !root || !feedback ||
        header.dataset.kind !== kind ||
        nav.getAttribute('href') !== channelPath || !inConversation(header, scope) || !inConversation(root, scope) ||
        feedback.parentElement !== root.parentElement || root.parentElement !== header.parentElement) return null;

    const ctx = { ...base, channel, channelPath, root, header, feedback };
    if (server) {
      const serverLink = selectedServer(server);
      if (!serverLink ||
          !inConversation(nav, scope) || root.dataset.kind !== kind || root.parentElement.dataset.pane !== 'conversation' ||
          nav.hasAttribute('data-peer') || header.querySelector(':scope > [aria-label="DM peer"]') ||
          !inConversation(layer, scope) || !inConversation(feedback, scope)) return null;
      return { ...ctx, serverLink };
    }

    if (kind === 'group-dm') return groupEvidence(ctx);
    if ((root.hasAttribute('data-kind') && root.dataset.kind !== kind) ||
        header.querySelector(':scope > [aria-label="Group members"], :scope > [aria-label="Group name"]')) return null;

    const peer = one(header, ':scope > a[aria-label="DM peer"]');
    const peerId = profile(peer);
    if (!peerId || peerId === operatorId || nav.dataset.peer !== peerId) return null;
    return { ...ctx, peer, peerId };
  }

  function moderatorPermission(ctx) {
    if (ctx?.kind !== 'server-text') return null;
    const marker = one(ctx.header, ':scope > [aria-label="Effective Manage Messages"]');
    return marker && inConversation(marker, ctx) && marker.dataset.account === ctx.operatorId &&
      marker.dataset.effective === 'granted' &&
      marker.textContent === 'Manage Messages granted for ' + ctx.operatorId + ' in channel ' + ctx.channel
      ? marker : null;
  }

  function moderatorContextChanged(ctx, record) {
    const { target, type, attributeName, oldValue } = record;
    if (ctx.header.contains(target) || ctx.nav.closest('nav').contains(target)) return true;
    const globalSlots = 'a[aria-label="Current account"], ' + actionsLayer;
    const mainSlots = 'header[data-kind], ' + historyList + ', ' + resultsArea;
    if (type === 'attributes') {
      if (attributeName === 'aria-current' && target.closest('nav')) return true;
      if (attributeName === 'data-kind' && target.matches('main > header')) return true;
      if (attributeName !== 'aria-label') return false;
      return [oldValue, target.getAttribute(attributeName)].some(label =>
        ['Current account', 'Message actions layer', 'Message history', 'Action results'].includes(label));
    }
    if (type !== 'childList') return false;
    const selectors = globalSlots + ', nav :is(' + selectedNav + '), main > :is(' + mainSlots + ')';
    return [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
      (node.matches(globalSlots) || node.querySelector(selectors) ||
        (target.closest?.('nav') && node.matches(selectedNav)) ||
        (target.matches?.('main') && node.matches(mainSlots))));
  }

  function boundary(value, end) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date.getTime() : NaN;
  }

  function dateBounds({ rangeMode, fromDate, toDate }) {
    return rangeMode === 'date'
      ? { from: boundary(fromDate, false), to: boundary(toDate, true) }
      : { from: -Infinity, to: Infinity };
  }

  function filterError(settings) {
    if (!settings.displayName?.trim()) return { field: 'name', message: 'Enter the exact display name.' };
    if (!settings.deleteMessages && !settings.undoReactions) return { field: 'messages', message: 'Select at least one action.' };
    if (settings.rangeMode !== 'date') return null;
    const { from, to } = dateBounds(settings);
    if (!Number.isFinite(from)) return { field: 'from', message: 'Enter a valid start date.' };
    if (!Number.isFinite(to)) return { field: 'to', message: 'Enter a valid end date.' };
    if (from > to) return { field: 'to', message: 'The end date must be on or after the start date.' };
    return null;
  }

  function filters(settings, kind) {
    if (!settings) return null;
    const { displayName, deleteMessages, undoReactions, rangeMode } = settings;
    if (typeof displayName !== 'string' || !displayName.trim() ||
        typeof deleteMessages !== 'boolean' || typeof undoReactions !== 'boolean' ||
        !(deleteMessages || undoReactions) || !['date', 'everything'].includes(rangeMode)) return null;
    const { from, to } = dateBounds(settings);
    if (!(from <= to)) return null;
    const { moderator = false, selectedAuthors = [] } = settings;
    if (typeof moderator !== 'boolean' || (moderator && (kind !== 'server-text' ||
        !Array.isArray(selectedAuthors) || !selectedAuthors.every(author => typeof author === 'string' && id.test(author)) ||
        new Set(selectedAuthors).size !== selectedAuthors.length))) return null;
    return Object.freeze({ displayName, moderator, selectedAuthors: Object.freeze(moderator ? [...selectedAuthors] : []),
      deleteMessages, undoReactions, from, to });
  }

  function rowExclusion(ctx, row) {
    const message = row?.dataset.message;
    if (!row || !visible(row) || row.parentElement !== ctx.root) return 'Row is outside the visible loaded history.';
    if (ctx.parent && (message === ctx.channel || message === ctx.starterId)) return 'Conversation starters are excluded.';
    if (row.tagName !== 'LI' || row.dataset.kind !== 'ordinary') return 'Row is not an ordinary message.';
    if (ctx.parent && (!inConversation(row, ctx) ||
        (ctx.kind === 'forum-post' ? row.dataset.postRole : row.dataset.threadRole) !== 'reply')) {
      return 'Row is not a verified reply in the selected conversation.';
    }
    if (ctx.chatPaneId && (!inConversation(row, ctx) || row.dataset.chatRole !== 'message')) {
      return 'Row is not a verified message in the open text chat.';
    }
    if (ctx.server && (row.dataset.provenance !== 'local-source' || row.dataset.publication !== 'unpublished')) {
      return 'Unpublished local source could not be verified.';
    }
    return '';
  }

  function rowEnvelope(ctx, row, filter, exclusion = rowExclusion(ctx, row)) {
    if (exclusion) return null;
    const timestamp = one(row, ':scope > time[aria-label="Sent"]')?.dateTime;
    const time = timestamp && instant.test(timestamp) && Number.isFinite(boundary(timestamp.slice(0, 10), false))
      ? Date.parse(timestamp) : NaN;
    if (time < filter.from || time > filter.to) return null;
    return { message: row.dataset.message, time };
  }

  function readRow(ctx, row, filter, envelope = rowEnvelope(ctx, row, filter)) {
    if (!envelope || !id.test(envelope.message) || !Number.isFinite(envelope.time)) return null;
    const permalink = one(row, ':scope > a[aria-label="Message link"]');
    if (permalink?.getAttribute('href') !== ctx.channelPath + '/' + envelope.message) return null;
    const sender = one(row, ':scope > a[aria-label="Author"]');
    const author = profile(sender);
    const name = sender?.textContent;
    if (!author || !name?.trim() || (ctx.kind === 'server-text' && (row.dataset.author !== author || !inConversation(row, ctx))) ||
        (ctx.kind === 'one-to-one' && author !== ctx.operatorId && author !== ctx.peerId) ||
        (ctx.kind === 'group-dm' && !ctx.membership.split(' ').includes(author))) return null;
    return { ...envelope, author, name };
  }

  function rowsFor(ctx, message) {
    return ctx.root.querySelectorAll(':scope > [data-message="' + message + '"]');
  }

  function reactionButtons(row) {
    const group = one(row, ':scope > [role="group"][aria-label="Reactions"]');
    if (!group) return [];
    const buttons = Array.from(group.querySelectorAll(':scope > button[data-action="toggle-own-reaction"]'));
    return buttons.every(b => b.dataset.emoji?.trim() && ['normal', 'super'].includes(b.dataset.variant)) ? buttons : [];
  }

  function reaction(row, target, pressed) {
    const matches = reactionButtons(row).filter(b =>
      b.dataset.emoji === target.emoji && b.dataset.variant === target.variant);
    const button = matches[0];
    if (matches.length !== 1 || button !== target.control || !enabled(button) || !target.emoji.trim() ||
        button.getAttribute('aria-label') !== target.emoji ||
        button.dataset.account !== target.operatorId ||
        (target.conversationKind && !onTarget(button, target)) ||
        button.getAttribute('aria-pressed') !== String(pressed)) return null;
    return button;
  }

  function matchingAuthors(ctx, filter) {
    const counts = new Map();
    const rows = new Set();
    let unresolved = false;
    for (const row of ctx.root.children) {
      const envelope = rowEnvelope(ctx, row, filter);
      if (!envelope) continue;
      const labels = [...row.querySelectorAll(':scope > [aria-label="Author"]')];
      if (labels.length && labels.every(el => el.textContent.trim() && el.textContent !== filter.displayName)) continue;
      rows.add(row);
      const info = readRow(ctx, row, filter, envelope);
      if (labels.length !== 1 || !info || rowsFor(ctx, info.message).length !== 1) unresolved = true;
      else counts.set(info.author, (counts.get(info.author) ?? 0) + 1);
    }
    const authors = Array.from(counts, ([id, count]) => Object.freeze({ id, count }));
    return { authors: Object.freeze(authors), unresolved, rows };
  }

  function mayDelete(ctx, filter, info) {
    return filter.deleteMessages && info.name === filter.displayName &&
      (filter.moderator ? filter.selectedAuthors.includes(info.author) : info.author === ctx.operatorId);
  }

  function plan(ctx, filter) {
    const targets = [];
    const exclusions = [];
    for (const [index, row] of Array.from(ctx.root.children).entries()) {
      const rowLabel = id.test(row.dataset.message) ? 'Message ' + row.dataset.message : 'Loaded row ' + (index + 1);
      const exclude = (reason, action = 'Row') => exclusions.push(Object.freeze({ row: rowLabel, action, reason }));
      const scopeReason = rowExclusion(ctx, row);
      if (scopeReason) { exclude(scopeReason); continue; }
      const envelope = rowEnvelope(ctx, row, filter, scopeReason);
      if (!envelope) { exclude('Original sent time is outside the selected date range.'); continue; }
      if (!Number.isFinite(envelope.time)) { exclude('Original sent time could not be verified.'); continue; }
      const info = readRow(ctx, row, filter, envelope);
      if (!info) { exclude('Message link or author identity could not be verified.'); continue; }
      if (rowsFor(ctx, info.message).length !== 1) { exclude('Message identity is ambiguous in the loaded history.'); continue; }
      const base = { ...info, row, channel: ctx.channel, server: ctx.server, operatorId: ctx.operatorId,
        ...((ctx.parent || ctx.chatPaneId || ctx.kind === 'server-text') && { conversationKind: ctx.kind }),
        ...(ctx.parent && { parent: ctx.parent }),
        ...(ctx.chatPaneId && { chatPaneId: ctx.chatPaneId }) };
      if (mayDelete(ctx, filter, info)) {
        targets.push(Object.freeze({ ...base, kind: 'message' }));
        if (filter.undoReactions && reactionButtons(row).length) {
          exclude('Message is already included for deletion.', 'Standalone reactions');
        }
        continue;
      }
      if (filter.deleteMessages) {
        const reason = info.name !== filter.displayName ? 'Display name does not match exactly.'
          : filter.moderator ? 'Author is outside the selected scope.' : 'Message belongs to another account.';
        exclude(reason, 'Message deletion');
      }
      if (filter.undoReactions) {
        const buttons = reactionButtons(row);
        if (!buttons.length && !filter.deleteMessages) exclude('No verified own reaction is available.', 'Standalone reactions');
        for (const button of buttons) {
          const target = { ...base, kind: 'reaction', control: button, emoji: button.dataset.emoji, variant: button.dataset.variant };
          if (reaction(row, target, true)) targets.push(Object.freeze(target));
          else exclude('Selected reaction ownership or identity could not be verified.', 'Reaction ' + target.emoji + ' (' + target.variant + ')');
        }
      }
    }
    return { targets, exclusions: Object.freeze(exclusions) };
  }

  function resolve(ctx, target, filter) {
    const rows = rowsFor(ctx, target.message);
    const row = rows.length === 1 && rows[0] === target.row && rows[0];
    const info = row && readRow(ctx, row, filter);
    if (!info || ctx.channel !== target.channel || ctx.server !== target.server || ctx.parent !== target.parent ||
        ctx.chatPaneId !== target.chatPaneId ||
        (target.conversationKind && ctx.kind !== target.conversationKind) || ctx.operatorId !== target.operatorId ||
        (target.kind === 'message' && !mayDelete(ctx, filter, info)) ||
        info.author !== target.author || info.name !== target.name || info.time !== target.time) return null;
    return row;
  }

  function sourceChanged(record) {
    return record.type === 'attributes' &&
      ['data-provenance', 'data-publication'].includes(record.attributeName) &&
      record.oldValue !== record.target.getAttribute(record.attributeName);
  }

  function scopedRowChanged(record, row, kind) {
    if (record.target === row) {
      if (record.type === 'attributes') {
        return ['data-message', 'data-author', 'data-kind', 'data-channel', 'data-parent', 'data-server',
          kind === voiceKind ? 'data-chat-role' : kind === 'forum-post' ? 'data-post-role' : 'data-thread-role']
          .includes(record.attributeName);
      }
      return [...record.addedNodes, ...record.removedNodes].some(node => node.matches?.(rowEvidence));
    }
    return [...row.children].some(el => el.matches(rowEvidence) && el.contains(record.target)) ||
      (record.type === 'attributes' && record.target.parentElement === row &&
        record.attributeName === 'aria-label' && ['Author', 'Message link', 'Sent'].includes(record.oldValue));
  }

  function scopedReactionChanged(record, { row, control }) {
    if (record.type === 'attributes') {
      if (record.target === control) return record.attributeName !== 'aria-pressed';
      return row.contains(record.target) && record.target.contains(control) && record.target !== row;
    }
    return record.type === 'childList' && [...record.removedNodes, ...record.addedNodes].some(node =>
      node !== row && row.contains(record.target) && node.contains(control));
  }

  function messageControl(ctx, scope, selector, action, target) {
    const button = one(scope, selector);
    const scoped = Boolean(target.conversationKind);
    if ((ctx.kind === 'server-announcement' || scoped) && button?.dataset.action !== action) return null;
    return scoped && !onTarget(button, target) ? null : button;
  }

  function openSurfaces() {
    return Array.from(document.querySelectorAll(surfaces)).filter(visible);
  }

  // Capture the exact enabled opener and require a previously nonexistent,
  // uniquely ID-linked surface, with its own operation and target binding.
  function link(button, attribute) {
    const value = button.getAttribute(attribute);
    return value && /^[\w-]+$/.test(value) && !document.getElementById(value) ? value : null;
  }

  function popup(ctx, role, expected, target, open) {
    const element = open[0];
    const title = role === 'menu' ? 'Message actions' : 'Delete message';
    if (open.length !== 1 || element.parentElement !== ctx.layer || !element.matches('[role="' + role + '"]') ||
        element.id !== expected || document.querySelectorAll('#' + CSS.escape(expected)).length !== 1 ||
        element.getAttribute('aria-label') !== title ||
        (target.conversationKind &&
          element.dataset.action !== (role === 'menu' ? 'message-actions' : 'confirm-delete')) ||
        !onTarget(element, target)) return null;
    return element;
  }

  function receipt(ctx, expected, target, priorReceipts) {
    const el = one(ctx.feedback, ':scope > [role="status"][id="' + expected + '"]');
    if (!el || priorReceipts.has(el) || document.querySelectorAll('#' + CSS.escape(expected)).length !== 1 ||
        el.dataset.action !== target.kind || !onTarget(el, target) || el.dataset.author !== target.author ||
        (target.kind === 'reaction' &&
        (el.dataset.emoji !== target.emoji || el.dataset.variant !== target.variant))) return null;
    return el.dataset.result;
  }

  return { visible, enabled, context, moderatorPermission, moderatorContextChanged, matchingAuthors, dateBounds, filterError, filters, plan, resolve, sourceChanged,
    paneContextChanged, scopedRowChanged, scopedReactionChanged, messageControl, reaction, openSurfaces, popup, link, receipt };
})();
