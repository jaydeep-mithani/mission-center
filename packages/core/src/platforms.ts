export const PLATFORM_FAMILIES = [
  "pc",
  "playstation",
  "xbox",
  "nintendo",
  "mobile",
  "other",
] as const;
export type PlatformFamily = (typeof PLATFORM_FAMILIES)[number];

export const PLATFORM_FAMILY_LABELS: Record<PlatformFamily, string> = {
  pc: "PC",
  playstation: "PlayStation",
  xbox: "Xbox",
  nintendo: "Nintendo",
  mobile: "Mobile",
  other: "Other",
};

// Checked in order: mobile comes before PC so "Windows Phone" isn't filed under PC.
const FAMILY_PATTERNS: readonly (readonly [PlatformFamily, RegExp])[] = [
  ["playstation", /playstation|\bps(?:\s?\d|p|vita|one)?\b/i],
  ["xbox", /xbox/i],
  ["nintendo", /nintendo|\bwii\b|game ?boy|gamecube|virtual boy|\bswitch\b|\b(?:2|3)?ds\b/i],
  ["mobile", /android|\bios\b|iphone|ipad|windows phone/i],
  ["pc", /\bpc\b|windows|\bmac(?:os|intosh)?\b|linux|\bdos\b/i],
];

/** Groups a catalog platform name ("PlayStation 5", "PC (Microsoft Windows)") into a family. */
export function platformFamily(platformName: string): PlatformFamily {
  for (const [family, pattern] of FAMILY_PATTERNS) {
    if (pattern.test(platformName)) return family;
  }
  return "other";
}
