import {
  MISSION_STATUS_HINTS,
  MISSION_STATUS_LABELS,
  awardsForNewMission,
  reconcileMission,
  type CatalogGame,
  type GameFormat,
} from "@mission-complete/core";
import { useState } from "react";
import { shortPlatformName } from "../lib/format";
import { useAddMission } from "../lib/queries";
import { FormatField, ProgressField } from "./fields";
import { GameCover } from "./GameCover";
import { IconClose } from "./icons";
import { Sheet } from "./Sheet";
import { Button, Choice, ErrorNotice } from "./ui";
import { XpPreview } from "./XpPreview";

type Ownership = "owned" | "wishlist";
type OwnedStatus = "backlog" | "active" | "accomplished" | "shelved";

const OWNED_STATUSES: OwnedStatus[] = ["backlog", "active", "accomplished", "shelved"];

export function AcquireSheet({
  game,
  trackedPlatformIds,
  platformUsage,
  onClose,
}: {
  game: CatalogGame;
  /** Platforms this game is already tracked on. */
  trackedPlatformIds: ReadonlySet<number>;
  /** How many of the player's missions are on each platform, to pick a sensible default. */
  platformUsage: ReadonlyMap<number, number>;
  onClose: () => void;
}) {
  const add = useAddMission();
  // The free platform the player uses most. Ties keep the catalog's order.
  const preferred = game.platforms
    .filter((platform) => !trackedPlatformIds.has(platform.id))
    .sort((a, b) => (platformUsage.get(b.id) ?? 0) - (platformUsage.get(a.id) ?? 0))[0];
  const [platformId, setPlatformId] = useState(preferred?.id ?? null);
  const [ownership, setOwnership] = useState<Ownership>("owned");
  const [status, setStatus] = useState<OwnedStatus>("backlog");
  const [progress, setProgress] = useState(0);
  const [format, setFormat] = useState<GameFormat | null>(null);

  const owned = ownership === "owned";
  const showProgress = owned && status !== "backlog";
  const state = reconcileMission({
    status: owned ? status : "wishlist",
    progress: showProgress ? progress : 0,
  });
  const awards = awardsForNewMission(state);

  const chooseStatus = (value: OwnedStatus) => {
    setStatus(value);
    if (value === "accomplished") setProgress(100);
    else if (value === "backlog") setProgress(0);
    else if (progress === 100) setProgress(90);
  };

  const submit = () => {
    if (platformId === null) return;
    add.mutate(
      {
        gameId: game.id,
        platformId,
        status: state.status,
        progress: state.progress,
        format: owned ? format : null,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet label={`Acquire ${game.name}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <header className="flex gap-4 border-b border-line p-5">
          <GameCover name={game.name} coverUrl={game.coverUrl} className="w-16 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="hud-label text-signal">New mission</p>
            <h2 className="font-display text-xl leading-tight font-bold">{game.name}</h2>
            <p className="mt-1 text-sm text-mute">
              {[game.releaseYear, ...game.genres.slice(0, 2)].filter(Boolean).join(" · ")}
            </p>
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
          <fieldset>
            <legend className="hud-label mb-2">Platform</legend>
            {preferred ? (
              <div className="flex flex-wrap gap-2">
                {game.platforms.map((platform) => {
                  const tracked = trackedPlatformIds.has(platform.id);
                  const selected = platform.id === platformId;
                  return (
                    <button
                      key={platform.id}
                      type="button"
                      disabled={tracked}
                      aria-pressed={selected}
                      title={tracked ? "Already in your hangar" : platform.name}
                      onClick={() => setPlatformId(platform.id)}
                      className={`rounded-md border px-3 py-1.5 font-display text-sm font-semibold tracking-wide uppercase ${
                        selected
                          ? "border-signal bg-signal/10 text-ink"
                          : "border-line text-mute hover:text-ink"
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      {shortPlatformName(platform.name)}
                      {tracked && <span className="ml-1 normal-case">✓</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-mute">
                {game.platforms.length === 0
                  ? "The catalog doesn't list any platforms for this game yet."
                  : "Already in your hangar on every platform."}
              </p>
            )}
          </fieldset>

          <Choice
            label="Where is it?"
            value={ownership}
            columns="grid-cols-2"
            options={[
              { value: "owned", label: "In my collection", hint: "I own it" },
              { value: "wishlist", label: "On my radar", hint: "Wishlist target" },
            ]}
            onChange={setOwnership}
          />

          {owned && (
            <Choice
              label="Mission status"
              value={status}
              options={OWNED_STATUSES.map((value) => ({
                value,
                label: MISSION_STATUS_LABELS[value],
                hint: MISSION_STATUS_HINTS[value],
              }))}
              onChange={chooseStatus}
            />
          )}

          {showProgress && <ProgressField value={state.progress} onChange={setProgress} />}
          {owned && <FormatField value={format} onChange={setFormat} />}

          <XpPreview awards={awards} empty="Pick where it is to see what it pays." />
          {state.status === "accomplished" && (
            <p className="-mt-3 text-xs text-mute">
              Games added as finished earn a smaller reward. The big payouts are for games you
              finish while Mission Complete is tracking them.
            </p>
          )}
          {add.error && <ErrorNotice error={add.error} />}
        </div>

        <footer className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-panel px-5 py-4">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" tone="xp" disabled={platformId === null || add.isPending}>
            {add.isPending ? "Adding…" : owned ? "Add to hangar" : "Mark target"}
          </Button>
        </footer>
      </form>
    </Sheet>
  );
}
