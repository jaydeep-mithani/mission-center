import {
  MISSION_STATUS_LABELS,
  type CatalogPlatform,
  type MissionStatus,
  type PlatformFamily,
} from "@mission-complete/core";
import { shortPlatformName } from "../lib/format";

const FAMILY_STYLES: Record<PlatformFamily, string> = {
  pc: "border-slate-400/40 text-slate-200",
  playstation: "border-sky-400/40 text-sky-300",
  xbox: "border-emerald-400/40 text-emerald-300",
  nintendo: "border-rose-400/40 text-rose-300",
  mobile: "border-amber-400/40 text-amber-200",
  other: "border-zinc-400/40 text-zinc-300",
};

export function PlatformChip({ platform }: { platform: CatalogPlatform }) {
  return (
    <span
      title={platform.name}
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-display text-[0.68rem] font-semibold tracking-wider uppercase ${FAMILY_STYLES[platform.family]}`}
    >
      {shortPlatformName(platform.name)}
    </span>
  );
}

const STATUS_STYLES: Record<MissionStatus, string> = {
  wishlist: "bg-medal/15 text-medal",
  backlog: "bg-white/5 text-mute",
  active: "bg-signal/15 text-signal",
  accomplished: "bg-xp/15 text-xp",
  shelved: "bg-alert/10 text-alert/90",
};

export function StatusPill({ status }: { status: MissionStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 font-display text-[0.68rem] font-semibold tracking-wider uppercase ${STATUS_STYLES[status]}`}
    >
      {MISSION_STATUS_LABELS[status]}
    </span>
  );
}

const BAR_TONES = {
  signal: "bg-signal",
  xp: "bg-xp shadow-[0_0_12px_rgb(255_200_61/0.55)]",
  medal: "bg-medal",
} as const;

export function ProgressBar({
  value,
  label,
  tone = "signal",
  className = "h-1.5",
}: {
  /** 0 to 100. */
  value: number;
  label: string;
  tone?: keyof typeof BAR_TONES;
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={`w-full overflow-hidden rounded-full bg-white/5 ${className}`}
    >
      <div
        className={`h-full origin-left rounded-full transition-transform duration-700 ${BAR_TONES[tone]}`}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  );
}
