// Shared value-only rules for loaded history and inclusive local dates.
const ReviewFilters = (() => {
  'use strict';

  const id = /^\d{15,25}$/;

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

  return Object.freeze({ boundary, dateBounds, filterError, filters });
})();
