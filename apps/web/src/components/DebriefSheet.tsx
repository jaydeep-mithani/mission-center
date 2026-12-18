import {
  ENDLESS_ACTIVE_HINT,
  MISSION_STATUS_HINTS,
  MISSION_STATUS_LABELS,
  PRE_ORDER_HINT,
  allowedStatuses,
  finishThreshold,
  formatRelease,
  isFinished,
  isOwned,
  isReleased,
  projectDebriefAwards,
  reconcileMission,
  ribbonProgress,
  type DebriefInput,
  type GameFormat,
  type MissionDto,
  type MissionStatus,
} from "@mission-complete/core";
import { useId, useState } from "react";
import { timeZone } from "../lib/api";
import { formatHours } from "../lib/format";
import { progressHint } from "../lib/progress";
import { useDebrief, useGameIntel, useRemoveMission } from "../lib/queries";
import { PlatformChip, StatusPill } from "./badges";
import { EndlessToggle, FavouriteField, FormatField, ProgressField, RatingField } from "./fields";
import { GameIntel } from "./GameIntel";
import { GameSheetHeader, ReleaseNotice, ShutDownNotice } from "./GameSheetHeader";
import { Sheet } from "./Sheet";
import { Button, Choice, ErrorNotice } from "./ui";
import { XpPreview } from "./XpPreview";

export interface DebriefTarget {
  mission: MissionDto;
  /** A status to start from, for one-tap actions like "Start mission". */
  preset?: MissionStatus;
  /** When the sheet opened. "Once a day" rewards are previewed against this. */
  openedAt: Date;
}

const OWNED_STATUSES = ["backlog", "active", "accomplished", "platinum", "shelved"] as const;

/** Hours as typed: empty means "not set", anything else must be a number from 0 up. */
function parseHours(text: string): number | null | "invalid" {
  if (text.trim() === "") return null;
  const hours = Number(text);
  return Number.isFinite(hours) && hours >= 0 && hours <= 100_000
    ? Math.round(hours * 10) / 10
    : "invalid";
}

export function DebriefSheet({ target, onClose }: { target: DebriefTarget; onClose: () => void }) {
  const { mission, openedAt } = target;
  const debrief = useDebrief();
  const remove = useRemoveMission();
  const intel = useGameIntel(mission.game.id);
  const ribbonHintId = useId();

  const released = isReleased(mission.game, openedAt);
  // A preset the game can't take yet, like "Start mission" on a pre-order, is ignored.
  const presetAllowed =
    target.preset !== undefined &&
    allowedStatuses({ released, endless: mission.endless }).includes(target.preset);
  const [status, setStatus] = useState<MissionStatus>(
    presetAllowed && target.preset ? target.preset : mission.status,
  );
  const [progress, setProgress] = useState(mission.progress);
  const [hours, setHours] = useState(mission.hoursPlayed?.toString() ?? "");
  const [rating, setRating] = useState(mission.rating);
  const [favourite, setFavourite] = useState(mission.favourite);
  const [format, setFormat] = useState<GameFormat | null>(mission.format);
  const [endless, setEndless] = useState(mission.endless);
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const threshold = finishThreshold(mission.game);
  const after = reconcileMission({ status, progress }, { threshold, endless });
  // Platinum picked as the status holds progress at 100%. Dragging to 100% can still be undone.
  const locked = status === "platinum";
  const owned = isOwned(after.status);
  const hoursPlayed = parseHours(hours);
  const allowed = allowedStatuses({ released, endless });

  const changes: DebriefInput = {};
  if (after.status !== mission.status) changes.status = after.status;
  if (after.progress !== mission.progress) changes.progress = after.progress;
  if (hoursPlayed !== "invalid" && hoursPlayed !== mission.hoursPlayed)
    changes.hoursPlayed = hoursPlayed;
  if (rating !== mission.rating) changes.rating = rating;
  if (favourite !== mission.favourite) changes.favourite = favourite;
  if (owned && format !== mission.format) changes.format = format;
  if (endless !== mission.endless) changes.endless = endless;
  if (note.trim()) changes.note = note.trim();
  const hasChanges = Object.keys(changes).length > 0;

  const projected = projectDebriefAwards(
    mission,
    {
      status: after.status,
      progress: after.progress,
      hoursPlayed: hoursPlayed === "invalid" ? mission.hoursPlayed : hoursPlayed,
      endless,
    },
    openedAt,
    timeZone,
  );

  // Keeps status and progress in step as the player moves either one. 100% is platinum.
  const changeProgress = (value: number) => {
    setProgress(value);
    if (value > 0 && (status === "backlog" || status === "wishlist")) setStatus("active");
  };
  const changeStatus = (value: MissionStatus) => {
    setStatus(value);
    // A game that isn't out has no progress, or a pre-order would read as started.
    if (!released && !isFinished(value)) setProgress(0);
    else if (value !== "platinum" && progress === 100) setProgress(90);
  };

  const choices = (
    mission.status === "wishlist" ? (["wishlist", ...OWNED_STATUSES] as const) : OWNED_STATUSES
  ).filter(
    // A status the game can't take is hidden, unless the mission already has it.
    (value) => allowed.includes(value) || value === mission.status,
  );
  const statusOptions = choices.map((value) => ({
    value,
    label: value === "wishlist" ? "Target" : MISSION_STATUS_LABELS[value],
    hint:
      value === "backlog" && !released
        ? PRE_ORDER_HINT
        : value === "active" && endless
          ? ENDLESS_ACTIVE_HINT
          : MISSION_STATUS_HINTS[value],
  }));

  // Ribbons pay above the most hours ever logged.
  const best = Math.max(mission.maxHoursPlayed, hoursPlayed === "invalid" ? 0 : (hoursPlayed ?? 0));
  const { next: nextRibbon } = ribbonProgress(best);

  const submit = () => {
    if (!hasChanges || hoursPlayed === "invalid") return;
    debrief.mutate({ missionId: mission.id, debrief: changes }, { onSuccess: onClose });
  };

  const hoursField = (
    <label className="block">
      <span className="hud-label">Hours played</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={0.5}
        value={hours}
        placeholder={endless ? "How many so far?" : "Optional"}
        onChange={(event) => setHours(event.target.value)}
        aria-invalid={hoursPlayed === "invalid"}
        aria-describedby={endless ? ribbonHintId : undefined}
        className="mt-2 w-full rounded-md border border-line bg-night px-3 py-2 tabular-nums aria-[invalid=true]:border-alert"
      />
      {endless && (
        <span id={ribbonHintId} className="mt-2 block text-xs text-mute">
          {nextRibbon
            ? `Next service ribbon at ${formatHours(nextRibbon.hours)}: +${nextRibbon.xp} XP.`
            : "Every service ribbon earned. Respect."}
        </span>
      )}
    </label>
  );

  return (
    <Sheet label={`Debrief: ${mission.game.name}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <GameSheetHeader
          eyebrow="Debrief"
          name={mission.game.name}
          coverUrl={mission.game.coverUrl}
          heroUrl={intel.data?.heroUrl}
          status={mission.status}
          onClose={onClose}
        >
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PlatformChip platform={mission.platform} />
            <StatusPill status={mission.status} />
          </div>
        </GameSheetHeader>

        <div className="space-y-6 p-5">
          {!released && <ReleaseNotice due={formatRelease(mission.game)} />}
          {mission.game.shutDown && <ShutDownNotice />}

          <Choice
            label={mission.status === "wishlist" ? "Did you get it?" : "Status"}
            value={after.status}
            options={statusOptions}
            onChange={changeStatus}
            columns="grid-cols-2 sm:grid-cols-3"
            aside={owned && released && <EndlessToggle value={endless} onChange={setEndless} />}
          />

          {/* Endless games have no progress, and games that aren't out have none yet. */}
          {owned && !endless && released && (
            <ProgressField
              value={after.progress}
              onChange={changeProgress}
              min={after.status === "accomplished" ? threshold : 0}
              locked={locked}
              hint={progressHint(after, { locked, threshold, times: mission.game })}
            />
          )}

          {owned && (
            <div className="grid gap-6 sm:grid-cols-2">
              {released && hoursField}
              <FormatField value={format} onChange={setFormat} />
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-4">
            <RatingField value={rating} onChange={setRating} />
            <FavouriteField value={favourite} onChange={setFavourite} />
          </div>

          <label className="block">
            <span className="hud-label">Field notes</span>
            <textarea
              value={note}
              maxLength={500}
              rows={2}
              placeholder="Optional. Where you got to, what's next…"
              onChange={(event) => setNote(event.target.value)}
              className="mt-2 w-full resize-y rounded-md border border-line bg-night px-3 py-2 text-sm"
            />
          </label>

          <XpPreview
            awards={projected}
            empty={
              hasChanges
                ? endless
                  ? "Endless games pay a service ribbon at each milestone of hours, and your first debrief of the day."
                  : `XP pays for new ground: past your best of ${mission.maxProgress}%, a new status, or your first debrief today.`
                : endless
                  ? "Log your hours to see what this pays."
                  : released
                    ? "Move the slider or pick a status to see what this pays."
                    : "Pick a status to see what this pays."
            }
          />

          {debrief.error && <ErrorNotice error={debrief.error} />}
          {remove.error && <ErrorNotice error={remove.error} />}

          <GameIntel game={mission.game} intel={intel.data ?? null} loading={intel.isPending} />
        </div>

        <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-panel px-5 py-4">
          <Button
            tone="danger"
            disabled={remove.isPending}
            onClick={() => {
              if (confirmRemove) remove.mutate(mission.id, { onSuccess: onClose });
              else setConfirmRemove(true);
            }}
          >
            {confirmRemove ? "Remove, and its XP?" : "Remove"}
          </Button>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              type="submit"
              tone="xp"
              disabled={!hasChanges || hoursPlayed === "invalid" || debrief.isPending}
            >
              {debrief.isPending ? "Filing…" : "File debrief"}
            </Button>
          </div>
        </footer>
      </form>
    </Sheet>
  );
}
