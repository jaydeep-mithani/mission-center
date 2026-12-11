import {
  MISSION_STATUS_HINTS,
  MISSION_STATUS_LABELS,
  isOwned,
  projectDebriefAwards,
  reconcileMission,
  type DebriefInput,
  type GameFormat,
  type MissionDto,
  type MissionStatus,
} from "@mission-complete/core";
import { useState } from "react";
import { timeZone } from "../lib/api";
import { useDebrief, useRemoveMission } from "../lib/queries";
import { PlatformChip, StatusPill } from "./badges";
import { FormatField, ProgressField, RatingField } from "./fields";
import { GameCover } from "./GameCover";
import { IconClose, IconStar } from "./icons";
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

const OWNED_STATUSES = ["backlog", "active", "accomplished", "shelved"] as const;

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

  const [status, setStatus] = useState<MissionStatus>(target.preset ?? mission.status);
  const [progress, setProgress] = useState(mission.progress);
  const [hours, setHours] = useState(mission.hoursPlayed?.toString() ?? "");
  const [rating, setRating] = useState(mission.rating);
  const [favourite, setFavourite] = useState(mission.favourite);
  const [format, setFormat] = useState<GameFormat | null>(mission.format);
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const after = reconcileMission({ status, progress });
  const owned = isOwned(after.status);
  const hoursPlayed = parseHours(hours);

  const changes: DebriefInput = {};
  if (after.status !== mission.status) changes.status = after.status;
  if (after.progress !== mission.progress) changes.progress = after.progress;
  if (hoursPlayed !== "invalid" && hoursPlayed !== mission.hoursPlayed)
    changes.hoursPlayed = hoursPlayed;
  if (rating !== mission.rating) changes.rating = rating;
  if (favourite !== mission.favourite) changes.favourite = favourite;
  if (owned && format !== mission.format) changes.format = format;
  if (note.trim()) changes.note = note.trim();
  const hasChanges = Object.keys(changes).length > 0;

  const projected = projectDebriefAwards(
    mission,
    {
      status: after.status,
      progress: after.progress,
      hoursPlayed: hoursPlayed === "invalid" ? mission.hoursPlayed : hoursPlayed,
    },
    openedAt,
    timeZone,
  );

  // Keeps status and progress in step as the player moves either one.
  const changeProgress = (value: number) => {
    setProgress(value);
    if (value === 100) setStatus("accomplished");
    else if (value > 0 && (status === "backlog" || status === "wishlist")) setStatus("active");
  };

  const statusOptions = (
    mission.status === "wishlist" ? (["wishlist", ...OWNED_STATUSES] as const) : OWNED_STATUSES
  ).map((value) => ({
    value,
    label: value === "wishlist" ? "Target" : MISSION_STATUS_LABELS[value],
    hint: MISSION_STATUS_HINTS[value],
  }));

  const submit = () => {
    if (!hasChanges || hoursPlayed === "invalid") return;
    debrief.mutate({ missionId: mission.id, debrief: changes }, { onSuccess: onClose });
  };

  return (
    <Sheet label={`Debrief: ${mission.game.name}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <header className="flex gap-4 border-b border-line p-5">
          <GameCover
            name={mission.game.name}
            coverUrl={mission.game.coverUrl}
            className="w-16 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="hud-label text-signal">Debrief</p>
            <h2 className="font-display text-xl leading-tight font-bold">{mission.game.name}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <PlatformChip platform={mission.platform} />
              <StatusPill status={mission.status} />
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="self-start rounded p-1 text-mute hover:text-ink"
          >
            <IconClose />
          </button>
        </header>

        <div className="space-y-6 p-5">
          <Choice
            label={mission.status === "wishlist" ? "Did you get it?" : "Status"}
            value={after.status}
            options={statusOptions}
            onChange={setStatus}
            columns={statusOptions.length > 4 ? "grid-cols-2 sm:grid-cols-5" : undefined}
          />

          {owned && <ProgressField value={after.progress} onChange={changeProgress} />}

          {owned && (
            <div className="grid gap-6 sm:grid-cols-2">
              <label className="block">
                <span className="hud-label">Hours played</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={hours}
                  placeholder="Optional"
                  onChange={(event) => setHours(event.target.value)}
                  aria-invalid={hoursPlayed === "invalid"}
                  className="mt-2 w-full rounded-md border border-line bg-night px-3 py-2 tabular-nums aria-[invalid=true]:border-alert"
                />
              </label>
              <FormatField value={format} onChange={setFormat} />
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-4">
            <RatingField value={rating} onChange={setRating} />
            <button
              type="button"
              aria-pressed={favourite}
              onClick={() => setFavourite(!favourite)}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                favourite ? "border-xp/60 bg-xp/10 text-xp" : "border-line text-mute hover:text-ink"
              }`}
            >
              <IconStar filled={favourite} />
              Hall of Fame
            </button>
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
                ? `XP pays for new ground: past your best of ${mission.maxProgress}%, a new status, or your first debrief today.`
                : "Move the slider or pick a status to see what this pays."
            }
          />

          {debrief.error && <ErrorNotice error={debrief.error} />}
          {remove.error && <ErrorNotice error={remove.error} />}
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
