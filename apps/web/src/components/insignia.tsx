import { RANKS, type AchievementTier } from "@mission-complete/core";
import type { ReactNode } from "react";

/** Points of a five-pointed star centred on (cx, cy). */
function starPoints(cx: number, cy: number, radius: number): string {
  return Array.from({ length: 10 }, (_, index) => {
    const r = index % 2 === 0 ? radius : radius * 0.45;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;
  }).join(" ");
}

const chevron = (y: number) => (
  <path key={y} d={`M12 ${y}L24 ${y - 7}L36 ${y}V${y + 5}L24 ${y - 2}L12 ${y + 5}Z`} />
);
const bar = (y: number) => <rect key={y} x="13" y={y} width="22" height="5" rx="1" />;
const star = (cx: number, r = 8) => <polygon key={cx} points={starPoints(cx, 24, r)} />;

const RANK_MARKS: ReactNode[] = [
  [chevron(27)],
  [chevron(23), chevron(32)],
  [chevron(19), chevron(28), chevron(37)],
  [bar(21.5)],
  [bar(17), bar(26)],
  [bar(12.5), bar(21.5), bar(30.5)],
  [star(24, 10)],
  [star(16, 7), star(32, 7)],
  [<circle key="ring" cx="24" cy="24" r="14" fill="none" strokeWidth="2" />, star(24, 10)],
];

const RANK_COLORS = [
  "text-signal",
  "text-signal",
  "text-signal",
  "text-silver",
  "text-silver",
  "text-silver",
  "text-gold",
  "text-gold",
  "text-xp",
];

/** A rank's insignia: chevrons for enlisted ranks, bars for officers, stars at the top. */
export function RankInsignia({ rankId, className = "" }: { rankId: string; className?: string }) {
  const index = Math.max(
    0,
    RANKS.findIndex((rank) => rank.id === rankId),
  );
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={`${RANK_COLORS[index]} ${className}`}>
      <path
        d="M24 2 44 12v24L24 46 4 36V12Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.45"
      />
      <g fill="currentColor" stroke="currentColor" strokeWidth="0">
        {RANK_MARKS[index]}
      </g>
    </svg>
  );
}

const TIER_CLASSES: Record<AchievementTier, { ring: string; fill: string }> = {
  bronze: { ring: "stroke-bronze", fill: "fill-bronze" },
  silver: { ring: "stroke-silver", fill: "fill-silver" },
  gold: { ring: "stroke-gold", fill: "fill-gold" },
};

/** An achievement's medal in its tier's colour, or greyed out while it's still to be earned. */
export function AchievementBadge({
  tier,
  earned,
  className = "",
}: {
  tier: AchievementTier;
  earned: boolean;
  className?: string;
}) {
  const colors = earned ? TIER_CLASSES[tier] : { ring: "stroke-line", fill: "fill-line" };
  return (
    <svg viewBox="0 0 48 56" aria-hidden="true" className={className}>
      <path
        d="M14 2h8l4 16h-8ZM26 2h8l-4 16h-8Z"
        className={earned ? "fill-medal/80" : "fill-line"}
      />
      <circle
        cx="24"
        cy="35"
        r="17"
        strokeWidth="2.5"
        className={`${colors.ring} ${colors.fill} [fill-opacity:0.15]`}
      />
      <circle
        cx="24"
        cy="35"
        r="11.5"
        fill="none"
        strokeWidth="1"
        className={`${colors.ring} [stroke-opacity:0.5]`}
      />
      <polygon points={starPoints(24, 35, 8)} className={colors.fill} />
    </svg>
  );
}
