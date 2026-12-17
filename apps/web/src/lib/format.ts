const numbers = new Intl.NumberFormat("en");

export const formatXp = (xp: number) => numbers.format(xp);

/** "Ada Lovelace" → "Ada", for greetings. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Names players use for platforms whose catalog names are long. */
const SHORT_NAMES: Readonly<Record<string, string>> = {
  "PC (Microsoft Windows)": "PC",
  "PlayStation Portable": "PSP",
  "PlayStation Vita": "PS Vita",
  "Xbox Series X|S": "Xbox Series",
  "Nintendo 64": "N64",
  "Nintendo Entertainment System": "NES",
  "Super Nintendo Entertainment System": "SNES",
  "New Nintendo 3DS": "New 3DS",
  "Family Computer": "Famicom",
  "Family Computer Disk System": "Famicom Disk",
  "Sega Mega Drive/Genesis": "Mega Drive",
  "Sega Master System/Mark III": "Master System",
  "TurboGrafx-16/PC Engine": "PC Engine",
  "Commodore C64/128/MAX": "C64",
  "3DO Interactive Multiplayer": "3DO",
};

/** "PC (Microsoft Windows)" → "PC", "PlayStation 5" → "PS5", "Nintendo Switch" → "Switch". */
export function shortPlatformName(name: string): string {
  return (
    SHORT_NAMES[name] ??
    name.replace(/^PlayStation (\d)$/, "PS$1").replace(/^Nintendo (?=Switch|3DS|DS|GameCube)/, "")
  );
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
