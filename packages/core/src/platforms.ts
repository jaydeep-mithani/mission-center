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

// Checked in order: mobile comes before PC so "Windows Phone" isn't filed under PC. NEC's
// PC Engine and PC-FX are consoles, and its PC-8800 and PC-9800 aren't what players mean by PC.
const FAMILY_PATTERNS: readonly (readonly [PlatformFamily, RegExp])[] = [
  ["playstation", /playstation|pocketstation|\bps(?:\s?\d|p|vita|one)?\b/i],
  ["xbox", /xbox/i],
  [
    "nintendo",
    /nintendo|\bwii\b|game ?boy|gamecube|virtual boy|\bswitch\b|\b(?:2|3)?ds\b|\bs?nes\b|famicom|family computer|satellaview|\b64dd\b|game & watch|pok[eé]mon mini|virtual console|e-reader/i,
  ],
  [
    "mobile",
    /android|\bios\b|iphone|ipad|windows (?:phone|mobile)|blackberry|palm os|legacy mobile/i,
  ],
  [
    "pc",
    /\bpc\b(?!-| engine)|windows|\bmac(?:os|intosh)?\b|linux|\bdos\b|steamvr|oculus (?:rift|vr)/i,
  ],
];

/** Groups a catalog platform name ("PlayStation 5", "PC (Microsoft Windows)") into a family. */
export function platformFamily(platformName: string): PlatformFamily {
  for (const [family, pattern] of FAMILY_PATTERNS) {
    if (pattern.test(platformName)) return family;
  }
  return "other";
}
