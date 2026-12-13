const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    dateFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The calendar date ("2026-12-12") an instant falls on in a time zone. Unknown zones fall back to UTC. */
export function localDateKey(instant: Date, timeZone = "UTC"): string {
  const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const parts = dateFormatter(zone).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function parseDateKey(dateKey: string): Date {
  const [year = 0, month = 1, day = 1] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** 0 is Sunday, 6 is Saturday. */
export function dayOfWeek(dateKey: string): number {
  return parseDateKey(dateKey).getUTCDay();
}

export function addDays(dateKey: string, days: number): string {
  const date = parseDateKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The Monday of the week a date falls in. */
export function startOfWeek(dateKey: string): string {
  return addDays(dateKey, -((dayOfWeek(dateKey) + 6) % 7));
}

/** Whole days from one date to another: 1 from Monday to Tuesday. */
export function daysFrom(fromKey: string, toKey: string): number {
  return Math.round((parseDateKey(toKey).getTime() - parseDateKey(fromKey).getTime()) / 86_400_000);
}

/** True when the dates include a Saturday and the Sunday right after it. */
export function hasWeekendPair(dateKeys: Iterable<string>): boolean {
  const days = new Set(dateKeys);
  for (const key of days) {
    if (dayOfWeek(key) === 6 && days.has(addDays(key, 1))) return true;
  }
  return false;
}

/** The most days in a row among the dates: Friday, Saturday and Sunday make 3. */
export function longestStreak(dateKeys: Iterable<string>): number {
  // Date keys sort in calendar order.
  const days = [...new Set(dateKeys)].sort();
  let longest = 0;
  let current = 0;
  days.forEach((day, index) => {
    const previous = days[index - 1];
    current = previous !== undefined && addDays(previous, 1) === day ? current + 1 : 1;
    longest = Math.max(longest, current);
  });
  return longest;
}

export function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / 86_400_000;
}
