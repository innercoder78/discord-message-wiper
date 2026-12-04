// The only evidence producer in the package creates these invented values.
const PreviewEvidence = (() => {
  'use strict';

  const examples = new WeakSet();
  const kinds = ['one-to-one', 'group-dm', 'server-text', 'server-announcement',
    'public-thread', 'private-thread', 'forum-post', 'voice-chat'];
  const operator = '100000000000001';
  const peer = '100000000000002';
  const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  function example(kind) {
    if (!kinds.includes(kind)) {
      return freeze({ unavailable: kind === 'ambiguous'
        ? 'Two invented histories are visible. A unique conversation cannot be bound.'
        : 'This conversation type has no supported preview.' });
    }
    const child = ['public-thread', 'private-thread', 'forum-post'].includes(kind);
    const binding = freeze({
      conversation: {
        kind, operator, channel: 'sample-' + kind, title: 'Garden notes',
        ...(child ? { parent: 'sample-parent', parentKind: kind === 'forum-post' ? 'forum' : 'server-text' } : {}),
        ...(kind === 'one-to-one' ? { peer } : {}),
        ...(kind === 'group-dm' ? { members: [operator, peer] } : {}),
        ...(!['one-to-one', 'group-dm'].includes(kind) ? { server: 'sample-server' } : {})
      },
      canModerate: kind === 'server-text',
      rows: [
        { message: 'sample-1', author: operator, name: 'River', time: Date.UTC(2026, 2, 7, 12) },
        { message: 'sample-2', author: peer, name: 'River', time: Date.UTC(2026, 2, 8, 12),
          reaction: { owner: operator, emoji: 'wave', variant: 'normal' } },
        { message: 'sample-3', author: operator, name: 'River', time: Date.UTC(2026, 2, 9, 12) }
      ]
    });
    examples.add(binding);
    return binding;
  }

  function inspect(binding) {
    if (!examples.has(binding)) {
      return Object.freeze({ unavailable: binding?.unavailable || 'Live or unknown evidence is unavailable.', timeZone: timeZone() });
    }
    return Object.freeze({ conversation: binding.conversation, canModerate: binding.canModerate, timeZone: timeZone() });
  }

  function review(binding, settings) {
    if (!examples.has(binding)) return null;
    const { conversation, rows } = binding;
    const filter = ReviewFilters.filters(settings, conversation.kind);
    if (!filter || (filter.moderator && !binding.canModerate)) return null;
    const selection = freeze({ ...filter, rangeMode: settings.rangeMode,
      fromDate: settings.fromDate || '', toDate: settings.toDate || '', timeZone: timeZone() });
    const targets = [];
    const exclusions = [];
    const accounts = new Map();
    for (const { reaction, ...row } of rows) {
      const exclude = (action, reason) => exclusions.push({ row: row.message, action, reason });
      if (row.time < selection.from || row.time > selection.to) {
        exclude('Date filter', 'Original sent time is outside the selected date range.');
        continue;
      }
      const matches = row.name === selection.displayName;
      if (matches) accounts.set(row.author, (accounts.get(row.author) || 0) + 1);
      const authorized = selection.moderator ? selection.selectedAuthors.includes(row.author) : row.author === conversation.operator;
      if (selection.deleteMessages && matches && authorized) {
        targets.push({ ...row, kind: 'message' });
        if (selection.undoReactions && reaction) exclude('Reaction', 'Its host message is already selected.');
        continue;
      }
      if (selection.deleteMessages) exclude('Message', matches ? 'Author is outside the selected scope.' : 'Display name differs.');
      if (selection.undoReactions && reaction?.owner === conversation.operator) {
        targets.push({ ...row, kind: 'reaction', ...reaction });
      }
    }
    if (selection.selectedAuthors.some(id => !accounts.has(id))) return null;
    const moderator = selection.moderator && {
      selectedAuthors: selection.selectedAuthors,
      authors: Array.from(accounts, ([id, count]) => ({ id, count }))
    };
    return freeze({ conversation, moderator, targets, exclusions, selection, loaded: rows.length });
  }

  return Object.freeze({ example, inspect, review, timeZone });
})();
