// Shared value-only rules for loaded history and inclusive local dates.
globalThis.ReviewFilters ??= (() => {
  'use strict';

  const id = /^\d{15,25}$/;

  function dayNumber(date) {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  }

  function boundary(value, end) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const [year, month, day] = value.split('-').map(Number);
    const expected = year * 10000 + month * 100 + day;
    const date = new Date(0);
    date.setHours(0, 0, 0, 0);
    date.setFullYear(year, month - 1, day);
    if (dayNumber(date) !== expected) return NaN;
    if (!end) return date.getTime();

    let lastInDay = date.getTime();
    date.setHours(23, 59, 59, 999);
    if (dayNumber(date) !== expected) {
      // A forward clock change skipped the end of this day.
      let nextDay = date.getTime();
      while (nextDay - lastInDay > 1) {
        const middle = Math.floor((lastInDay + nextDay) / 2);
        if (dayNumber(new Date(middle)) === expected) lastInDay = middle;
        else nextDay = middle;
      }
      return new Date(lastInDay).getTimezoneOffset() !== new Date(nextDay).getTimezoneOffset() ? lastInDay : NaN;
    }
    // Local setters choose the first occurrence when the last hour repeats.
    const tomorrow = new Date(date);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const overlap = (tomorrow.getTimezoneOffset() - date.getTimezoneOffset()) * 60000;
    const later = new Date(date.getTime() + overlap);
    return overlap > 0 && dayNumber(later) === expected ? later.getTime() : date.getTime();
  }

  function inDateRange(time, filter) {
    if (time < filter.from || time > filter.to) return false;
    if (filter.from === -Infinity) return true;
    // A rollback across midnight can put a neighboring date between the endpoints.
    const day = dayNumber(new Date(time));
    return day >= dayNumber(new Date(filter.from)) && day <= dayNumber(new Date(filter.to));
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

  return Object.freeze({ boundary, dateBounds, inDateRange, filterError, filters });
})();
