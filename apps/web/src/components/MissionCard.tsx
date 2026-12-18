import {
  formatRelease,
  isOwned,
  isReleased,
  ribbonProgress,
  type MissionDto,
  type MissionStatus,
} from "@mission-complete/core";
import { formatHours } from "../lib/format";
import { useToggleFavourite } from "../lib/queries";
import { CardBadge, PlatformChip, ProgressBar, ShutDownBadge, StatusPill } from "./badges";
import { GameCover } from "./GameCover";
import { finishFor, HoloCard } from "./HoloCard";
import { IconClock, IconStar } from "./icons";
import { Button } from "./ui";

/** The one-tap next step for a mission, which opens the debrief ready to go. */
function nextStep(
  mission: MissionDto,
  released: boolean,
): { label: string; preset?: MissionStatus; tone: "xp" | "ghost" } {
  switch (mission.status) {
    case "wishlist":
      return { label: released ? "Got it" : "Pre-ordered", preset: "backlog", tone: "ghost" };
    case "backlog":
      return released
        ? { label: "Start mission", preset: "active", tone: "xp" }
        : { label: "Debrief", tone: "ghost" };
    case "shelved":
      return { label: "Resume", preset: "active", tone: "ghost" };
    case "accomplished":
    case "platinum":
      return { label: "Debrief", tone: "ghost" };
    case "active":
      return { label: mission.endless ? "Log hours" : "Debrief", tone: "xp" };
  }
}

/** Hours toward the next service ribbon, for games with no finish. */
function RibbonMeter({ mission }: { mission: MissionDto }) {
  // Ribbons pay above the most hours ever logged, so that's what counts toward the next one.
  const best = Math.max(mission.hoursPlayed ?? 0, mission.maxHoursPlayed);
  const { from, next } = ribbonProgress(best);
  const value = next ? ((best - from) / (next.hours - from)) * 100 : 100;
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex justify-between gap-2 text-xs text-mute">
        <span>{next ? `Next ribbon at ${formatHours(next.hours)}` : "Every ribbon earned"}</span>
        <span className="font-display font-semibold text-ink tabular-nums">
          {formatHours(mission.hoursPlayed ?? 0)}
        </span>
      </div>
      <ProgressBar
        value={value}
        tone="xp"
        label={`${mission.game.name}: hours to the next ribbon`}
      />
    </div>
  );
}

export function MissionCard({
  mission,
  onDebrief,
}: {
  mission: MissionDto;
  onDebrief: (mission: MissionDto, preset?: MissionStatus) => void;
}) {
  const released = isReleased(mission.game, new Date());
  const due = released ? null : formatRelease(mission.game);
  const step = nextStep(mission, released);
  const toggleFavourite = useToggleFavourite();
  const name = mission.game.name;

  return (
    <article className="flex flex-col">
      <HoloCard finish={finishFor(mission.status)}>
        <button
          type="button"
          aria-label={`Open ${name}`}
          onClick={() => onDebrief(mission)}
          className="block w-full cursor-pointer"
        >
          <GameCover
            name={name}
            coverUrl={mission.game.coverUrl}
            size="lg"
            bare
            className="w-full"
          />
        </button>
        <span className="pointer-events-none absolute top-2 right-11 left-2 z-[3] flex flex-wrap gap-1">
          <StatusPill status={mission.status} overlay />
          {mission.endless && (
            <CardBadge tone="text-xp" title="Endless: no finish line, just hours and ribbons">
              <span aria-hidden="true">∞</span> Endless
            </CardBadge>
          )}
        </span>
        {due && (
          <span className="pointer-events-none absolute bottom-2 left-2 z-[3]">
            <CardBadge tone="text-medal">{due === "TBA" ? "Date TBA" : `Due ${due}`}</CardBadge>
          </span>
        )}
        {mission.game.shutDown && (
          <span className="pointer-events-none absolute right-2 bottom-2 z-[3]">
            <ShutDownBadge />
          </span>
        )}
        {isOwned(mission.status) && (
          <button
            type="button"
            aria-pressed={mission.favourite}
            aria-label={`Hall of Fame: ${name}`}
            title={mission.favourite ? "In your Hall of Fame" : "Add to your Hall of Fame"}
            onClick={() => {
              if (!toggleFavourite.isPending) {
                toggleFavourite.mutate({ mission, favourite: !mission.favourite });
              }
            }}
            className={`absolute top-1.5 right-1.5 z-[3] rounded-full bg-night/75 p-1.5 ring-1 ring-white/10 backdrop-blur-sm transition-colors ${
              mission.favourite ? "text-xp" : "text-ink/70 hover:text-xp"
            }`}
          >
            <IconStar filled={mission.favourite} width={18} height={18} />
          </button>
        )}
      </HoloCard>

      <div className="mt-3 flex flex-1 flex-col">
        <h3 className="line-clamp-2 font-display leading-tight font-semibold">{name}</h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <PlatformChip platform={mission.platform} />
          {!mission.endless && mission.hoursPlayed !== null && (
            <span className="inline-flex items-center gap-1 text-xs text-mute">
              <IconClock width={14} height={14} />
              {formatHours(mission.hoursPlayed)}
            </span>
          )}
        </div>
        {mission.endless && isOwned(mission.status) ? (
          <RibbonMeter mission={mission} />
        ) : (
          mission.status !== "wishlist" && (
            <div className="mt-3 flex items-center gap-3">
              <ProgressBar value={mission.progress} label={`${name} progress`} />
              <span className="font-display text-sm font-semibold tabular-nums">
                {mission.progress}%
              </span>
            </div>
          )
        )}
        <div className="mt-auto pt-3">
          <Button
            tone={step.tone}
            onClick={() => onDebrief(mission, step.preset)}
            className="min-h-9 w-full px-3 py-1.5"
          >
            {step.label}
          </Button>
        </div>
      </div>
    </article>
  );
}
