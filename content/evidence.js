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
  const selectedNav = 'a[aria-current="page"], a[aria-current="true"][aria-label="Selected server"], a[aria-label="Thread parent"]';
  const threadHeaderParts = '[aria-label="Thread access"], [aria-label="Thread name"]';
  const historyList = 'ol[aria-label="Message history"]';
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
      element.dataset.account === target.operatorId;
  }

  function selectedServer(server) {
    const link = one(document, 'nav a[aria-current="true"][aria-label="Selected server"]');
    return link?.dataset.kind === 'server' && link.getAttribute('href') === '/servers/' + server ? link : null;
  }

  function threadEvidence(base, routeChannel) {
    const { server, nav, kind, operatorId, layer } = base;
    const channel = nav.dataset.channel;
    const parentLink = one(document, 'nav a[aria-label="Thread parent"]');
    const parent = parentLink?.dataset.channel;
    const parentKind = parentLink?.dataset.kind;
    const serverLink = selectedServer(server);
    const pane = one(document, threadPanes);
    if (!serverLink || !pane || !id.test(channel) || !id.test(parent) || channel === parent ||
        !serverKinds.includes(parentKind)) return null;

    const layout = pane.dataset.pane;
    const parentScope = { channel: parent, server };
    const parentPane = layout === 'thread-side' ? pane.parentElement : null;
    const channelPath = '/channels/' + server + '/' + channel;
    if (nav.getAttribute('href') !== channelPath || !inConversation(parentLink, parentScope) ||
        parentLink.getAttribute('href') !== '/channels/' + server + '/' + parent ||
        routeChannel !== (parentPane ? parent : channel) ||
        (parentPane && (parentPane.dataset.pane !== 'conversation' || parentPane.dataset.kind !== parentKind ||
          !inConversation(parentPane, parentScope)))) return null;

    const ctx = { ...base, channel, channelPath, parent, parentKind, layout, parentLink, pane, parentPane, serverLink };
    const header = one(pane, ':scope > header[data-kind]');
    const root = one(pane, ':scope > ' + historyList);
    const feedback = one(pane, ':scope > ' + resultsArea);
    if (![nav, pane, header, root, layer, feedback].every(el =>
      el && el.dataset.kind === kind && inConversation(el, ctx))) return null;

    const access = one(header, ':scope > [aria-label="Thread access"]');
    const titleElement = one(header, ':scope > [aria-label="Thread name"]');
    const title = titleElement?.textContent.trim();
    const membership = access?.dataset.membership;
    if (!title || !access || !inConversation(access, ctx) || access.dataset.account !== operatorId ||
        access.dataset.access !== 'granted' || access.dataset.permission !== 'granted' ||
        access.dataset.open !== 'true' || access.dataset.archived !== 'false' || access.dataset.locked !== 'false' ||
        !(membership === 'member' || (kind === 'public-thread' && membership === 'nonmember'))) return null;

    return { ...ctx, header, root, feedback, access, titleElement, title, membership };
  }

  function threadContextChanged(ctx, record) {
    const { target, type, attributeName, oldValue } = record;
    if (ctx.titleElement.contains(target)) return true;
    if (type === 'attributes') {
      // The previous value can reveal a competing selection that already reverted.
      if (attributeName === 'aria-current' && target.matches('nav a')) {
        return oldValue === 'page' || target.matches(selectedNav) ||
          (oldValue === 'true' && target.getAttribute('aria-label') === 'Selected server');
      }
      if (attributeName === 'data-pane') {
        return target.matches(threadPanes) || (oldValue === 'thread-full' && target.matches('main')) ||
          (oldValue === 'thread-side' && target.matches('main > aside'));
      }
      if (attributeName === 'data-kind') {
        return target.parentElement === ctx.pane && target.matches('header') &&
          (oldValue !== null || target.hasAttribute('data-kind'));
      }
      if (attributeName === 'aria-label') {
        const labels = [oldValue, target.getAttribute('aria-label')];
        return labels.includes('Message actions layer') ||
          (target.matches('a') && labels.includes('Current account')) ||
          (target.matches('nav a') && (labels.includes('Thread parent') || labels.includes('Selected server'))) ||
          (target.parentElement === ctx.pane && ((target.matches('ol') && labels.includes('Message history')) ||
            (target.matches('section') && labels.includes('Action results')))) ||
          (target.parentElement === ctx.header && (labels.includes('Thread access') || labels.includes('Thread name')));
      }
      return false;
    }
    if (type !== 'childList') return false;
    const globalSlots = threadPanes + ', a[aria-label="Current account"], [aria-label="Message actions layer"]';
    return [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE && (
      node.matches(globalSlots) || node.querySelector(globalSlots) ||
      (target.matches?.('main') && node.matches('aside[data-pane="thread-side"]')) ||
      (target.closest?.('nav') && node.matches(selectedNav)) || node.querySelector('nav :is(' + selectedNav + ')') ||
      (target === ctx.pane && node.matches('header[data-kind], ' + historyList + ', ' + resultsArea)) ||
      (target === ctx.header && node.matches(threadHeaderParts))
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
    const layer = one(document, '[aria-label="Message actions layer"]');
    const operatorId = profile(account);
    if (!layer || !operatorId) return null;
    const base = { server, kind, href: location.href, operatorId, nav, account, panel, layer };
    if (server && threadKinds.includes(kind)) return threadEvidence(base, channel);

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

  function boundary(value, end) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date.getTime() : NaN;
  }

  function filters(settings) {
    if (!settings) return null;
    const { displayName, deleteMessages, undoReactions, rangeMode } = settings;
    if (typeof displayName !== 'string' || !displayName.trim() ||
        typeof deleteMessages !== 'boolean' || typeof undoReactions !== 'boolean' ||
        !(deleteMessages || undoReactions) || !['date', 'everything'].includes(rangeMode)) return null;
    const from = rangeMode === 'date' ? boundary(settings.fromDate, false) : -Infinity;
    const to = rangeMode === 'date' ? boundary(settings.toDate, true) : Infinity;
    if (!(from <= to)) return null;
    return Object.freeze({ displayName: displayName.trim(), deleteMessages, undoReactions, from, to });
  }

  function readRow(ctx, row, filter) {
    const message = row?.dataset.message;
    if (!row || !id.test(message) || !visible(row) || row.parentElement !== ctx.root ||
        row.tagName !== 'LI' || row.dataset.kind !== 'ordinary' ||
        (ctx.parent && (message === ctx.channel || !inConversation(row, ctx) || row.dataset.threadRole !== 'reply')) ||
        (ctx.server && (row.dataset.provenance !== 'local-source' || row.dataset.publication !== 'unpublished'))) return null;
    const permalink = one(row, ':scope > a[aria-label="Message link"]');
    const sender = one(row, ':scope > a[aria-label="Author"]');
    const sent = one(row, ':scope > time[aria-label="Sent"]');
    const author = profile(sender);
    const name = sender?.textContent.trim();
    const timestamp = sent?.dateTime;
    if (permalink?.getAttribute('href') !== ctx.channelPath + '/' + message ||
        !author || (ctx.kind === 'one-to-one' && author !== ctx.operatorId && author !== ctx.peerId) || !name ||
        (ctx.kind === 'group-dm' && !ctx.membership.split(' ').includes(author)) ||
        !timestamp || !instant.test(timestamp) ||
        !Number.isFinite(boundary(timestamp.slice(0, 10), false))) return null;
    const time = Date.parse(timestamp);
    if (!(time >= filter.from && time <= filter.to)) return null;
    return { message, author, name, time };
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
        (target.parent && !onTarget(button, target)) ||
        button.getAttribute('aria-pressed') !== String(pressed)) return null;
    return button;
  }

  function plan(ctx, filter) {
    const targets = [];
    for (const row of ctx.root.children) {
      const info = readRow(ctx, row, filter);
      if (!info || rowsFor(ctx, info.message).length !== 1) continue;
      const base = { ...info, row, channel: ctx.channel, server: ctx.server, operatorId: ctx.operatorId,
        ...(ctx.parent && { parent: ctx.parent, conversationKind: ctx.kind }) };
      if (filter.deleteMessages && info.author === ctx.operatorId && info.name === filter.displayName) {
        targets.push(Object.freeze({ ...base, kind: 'message' }));
      } else if (filter.undoReactions) {
        for (const button of reactionButtons(row)) {
          const target = { ...base, kind: 'reaction', control: button, emoji: button.dataset.emoji, variant: button.dataset.variant };
          if (reaction(row, target, true)) targets.push(Object.freeze(target));
        }
      }
    }
    return Object.freeze(targets);
  }

  function resolve(ctx, target, filter) {
    const rows = rowsFor(ctx, target.message);
    const row = rows.length === 1 && rows[0] === target.row && rows[0];
    const info = row && readRow(ctx, row, filter);
    if (!info || ctx.channel !== target.channel || ctx.server !== target.server || ctx.parent !== target.parent ||
        (target.parent && ctx.kind !== target.conversationKind) || ctx.operatorId !== target.operatorId ||
        info.author !== target.author || info.name !== target.name || info.time !== target.time) return null;
    return row;
  }

  function sourceChanged(record) {
    return record.type === 'attributes' &&
      ['data-provenance', 'data-publication'].includes(record.attributeName) &&
      record.oldValue !== record.target.getAttribute(record.attributeName);
  }

  function threadRowChanged(record, row) {
    if (record.target === row) {
      if (record.type === 'attributes') {
        return ['data-message', 'data-kind', 'data-channel', 'data-parent', 'data-server', 'data-thread-role']
          .includes(record.attributeName);
      }
      return [...record.addedNodes, ...record.removedNodes].some(node => node.matches?.(rowEvidence));
    }
    return [...row.children].some(el => el.matches(rowEvidence) && el.contains(record.target)) ||
      (record.type === 'attributes' && record.target.parentElement === row &&
        record.attributeName === 'aria-label' && ['Author', 'Message link', 'Sent'].includes(record.oldValue));
  }

  function messageControl(ctx, scope, selector, action, target) {
    const button = one(scope, selector);
    if ((ctx.kind === 'server-announcement' || ctx.parent) && button?.dataset.action !== action) return null;
    return ctx.parent && !onTarget(button, target) ? null : button;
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
        (target.parent && element.dataset.action !== (role === 'menu' ? 'message-actions' : 'confirm-delete')) ||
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

  return { visible, enabled, context, filters, plan, resolve, sourceChanged, threadContextChanged, threadRowChanged,
    messageControl, reaction, openSurfaces, popup, link, receipt };
})();
