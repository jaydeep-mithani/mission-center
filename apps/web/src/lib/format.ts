const numbers = new Intl.NumberFormat("en");

export const formatXp = (xp: number) => numbers.format(xp);

/** "PC (Microsoft Windows)" → "PC", "PlayStation 5" → "PS5", "Nintendo Switch" → "Switch". */
export function shortPlatformName(name: string): string {
  return name
    .replace(/^PC \(Microsoft Windows\)$/, "PC")
    .replace(/^PlayStation (\d)$/, "PS$1")
    .replace(/^PlayStation Vita$/, "PS Vita")
    .replace(/^Xbox Series X\|S$/, "Xbox Series")
    .replace(/^Nintendo (?=Switch|3DS|DS|64|GameCube|Entertainment System)/, "");
}

export function formatHours(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "5 minutes ago", "yesterday", "3 days ago", then a date. */
export function timeAgo(iso: string, now: Date): string {
  const seconds = (Date.parse(iso) - now.getTime()) / 1000;
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400) return relative.format(Math.round(seconds / 86_400), "day");
  return new Date(iso).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
