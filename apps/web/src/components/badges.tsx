import {
  MISSION_STATUS_LABELS,
  type CatalogPlatform,
  type MissionStatus,
  type PlatformFamily,
} from "@mission-complete/core";
import type { ReactNode } from "react";
import { shortPlatformName } from "../lib/format";
import { IconSkull } from "./icons";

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

const STATUS_TEXT: Record<MissionStatus, string> = {
  wishlist: "text-medal",
  backlog: "text-mute",
  active: "text-signal",
  accomplished: "text-xp",
  platinum: "text-platinum",
  shelved: "text-alert/90",
};

const STATUS_BACKGROUNDS: Record<MissionStatus, string> = {
  wishlist: "bg-medal/15",
  backlog: "bg-white/5",
  active: "bg-signal/15",
  accomplished: "bg-xp/15",
  platinum: "bg-platinum/15",
  shelved: "bg-alert/10",
};

/** Pills over cover art get a dark backing, so they read on any cover. */
const OVERLAY = "bg-night/80 shadow-sm ring-1 ring-current/25 ring-inset backdrop-blur-sm";

export function StatusPill({
  status,
  overlay = false,
}: {
  status: MissionStatus;
  /** Sitting on a cover. */
  overlay?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 font-display text-[0.68rem] font-semibold tracking-wider uppercase ${STATUS_TEXT[status]} ${overlay ? OVERLAY : STATUS_BACKGROUNDS[status]}`}
    >
      {MISSION_STATUS_LABELS[status]}
    </span>
  );
}

/** A small label on a cover: an endless game, or when an upcoming one is due. */
export function CardBadge({
  children,
  title,
  tone = "text-ink",
}: {
  children: ReactNode;
  title?: string;
  tone?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-display text-[0.68rem] font-semibold tracking-wider uppercase ${tone} ${OVERLAY}`}
    >
      {children}
    </span>
  );
}

/** A skull on a cover, for a game whose servers have shut down. */
export function ShutDownBadge() {
  return (
    <CardBadge tone="text-alert" title="Shut down: its servers are offline for good">
      <IconSkull width={16} height={16} />
      <span className="sr-only">Shut down</span>
    </CardBadge>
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
