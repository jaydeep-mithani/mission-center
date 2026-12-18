/**
 * Rules for accounts: the names players choose, a display name shown in greetings and on the
 * service record and a unique @handle, and the codes they sign in with. The API enforces them, and
 * the web app checks them as people type.
 */

/** How long an emailed sign-in code works. */
export const CODE_MINUTES = 10;

export const DISPLAY_NAME_MAX = 40;
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;

/**
 * Handles nobody can take: they'd look official, like one of the app's own pages, or like the name
 * shown for accounts that have none ("Player").
 */
const RESERVED_HANDLES = new Set([
  "about",
  "abuse",
  "account",
  "accounts",
  "admin",
  "administrator",
  "api",
  "app",
  "contact",
  "everyone",
  "guest",
  "help",
  "here",
  "hostmaster",
  "info",
  "mail",
  "me",
  "mission",
  "missioncomplete",
  "mission_complete",
  "mod",
  "moderator",
  "noreply",
  "no_reply",
  "null",
  "official",
  "player",
  "postmaster",
  "privacy",
  "root",
  "security",
  "settings",
  "signin",
  "signup",
  "staff",
  "support",
  "system",
  "team",
  "terms",
  "undefined",
  "webmaster",
]);

/** What's wrong with a handle, or null when it's fine. Whether it's free is the API's to say. */
export function handleProblem(handle: string): string | null {
  if (handle.length < HANDLE_MIN) return `Use at least ${HANDLE_MIN} characters.`;
  if (handle.length > HANDLE_MAX) return `Use ${HANDLE_MAX} characters or fewer.`;
  if (!/^[A-Za-z0-9_]+$/.test(handle)) return "Use only letters, numbers and underscores.";
  if (RESERVED_HANDLES.has(handle.toLowerCase())) return "That handle is reserved.";
  return null;
}

/**
 * A handle made from a name, at most `length` characters: its letters and numbers, accents dropped
 * and words joined with underscores. Empty when that leaves no usable handle, as from a name written
 * in another alphabet.
 */
export function handleFromName(name: string, length = HANDLE_MAX): string {
  const handle = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+/, "")
    .slice(0, length)
    .replace(/_+$/, "");
  return handleProblem(handle) === null ? handle : "";
}

/** A display name as it's saved: without spaces at the ends, or runs of them in between. */
export function tidyDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * What's wrong with a display name, or null when it's fine. Anything readable goes, but not
 * control characters, or the ones that flip the direction of text around them to disguise a name.
 */
export function displayNameProblem(name: string): string | null {
  const tidy = tidyDisplayName(name);
  if (!tidy) return "Enter a name.";
  if (tidy.length > DISPLAY_NAME_MAX) return `Use ${DISPLAY_NAME_MAX} characters or fewer.`;
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(tidy))
    return "That name has a character it can't use.";
  return null;
}
