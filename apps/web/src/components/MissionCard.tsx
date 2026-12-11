import type { MissionDto, MissionStatus } from "@mission-complete/core";
import { formatHours } from "../lib/format";
import { PlatformChip, ProgressBar, StatusPill } from "./badges";
import { GameCover } from "./GameCover";
import { IconClock, IconStar } from "./icons";
import { Button } from "./ui";

/** The one-tap next step for a mission, which opens the debrief ready to go. */
function nextStep(mission: MissionDto): {
  label: string;
  preset?: MissionStatus;
  tone: "xp" | "ghost";
} {
  switch (mission.status) {
    case "wishlist":
      return { label: "Got it", preset: "backlog", tone: "ghost" };
    case "backlog":
      return { label: "Start mission", preset: "active", tone: "xp" };
    case "shelved":
      return { label: "Resume", preset: "active", tone: "ghost" };
    case "accomplished":
      return { label: "Debrief", tone: "ghost" };
    case "active":
      return { label: "Debrief", tone: "xp" };
  }
}

export function MissionCard({
  mission,
  onDebrief,
}: {
  mission: MissionDto;
  onDebrief: (mission: MissionDto, preset?: MissionStatus) => void;
}) {
  const step = nextStep(mission);
  return (
    <article className="hud-panel flex gap-4 p-4">
      <GameCover
        name={mission.game.name}
        coverUrl={mission.game.coverUrl}
        className="w-16 shrink-0 self-start"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-display leading-tight font-semibold">
            {mission.game.name}
          </h3>
          {mission.favourite && (
            <IconStar
              filled
              className="shrink-0 text-xp"
              aria-label="In your Hall of Fame"
              aria-hidden="false"
              role="img"
            />
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <PlatformChip platform={mission.platform} />
          <StatusPill status={mission.status} />
          {mission.hoursPlayed !== null && (
            <span className="inline-flex items-center gap-1 text-xs text-mute">
              <IconClock width={14} height={14} />
              {formatHours(mission.hoursPlayed)}
            </span>
          )}
        </div>
        {mission.status !== "wishlist" && (
          <div className="mt-3 flex items-center gap-3">
            <ProgressBar value={mission.progress} label={`${mission.game.name} progress`} />
            <span className="font-display text-sm font-semibold tabular-nums">
              {mission.progress}%
            </span>
          </div>
        )}
        <div className="mt-3">
          <Button
            tone={step.tone}
            onClick={() => onDebrief(mission, step.preset)}
            className="min-h-9 px-3 py-1.5"
          >
            {step.label}
          </Button>
        </div>
      </div>
    </article>
  );
}
