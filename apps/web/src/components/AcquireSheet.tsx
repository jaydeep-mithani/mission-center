import {
  ENDLESS_ACTIVE_HINT,
  GAME_MODE_LABELS,
  MISSION_STATUS_HINTS,
  MISSION_STATUS_LABELS,
  PRE_ORDER_HINT,
  allowedStatuses,
  awardsForNewMission,
  finishThreshold,
  formatRelease,
  isFinished,
  isReleased,
  reconcileMission,
  type CatalogGame,
  type GameFormat,
  type MissionStatus,
} from "@mission-complete/core";
import { useState } from "react";
import { shortPlatformName } from "../lib/format";
import { progressHint } from "../lib/progress";
import { useAddMission, useCatalogGame, useGameIntel } from "../lib/queries";
import { EndlessToggle, FavouriteField, FormatField, ProgressField } from "./fields";
import { GameIntel } from "./GameIntel";
import { GameSheetHeader, ReleaseNotice, ShutDownNotice } from "./GameSheetHeader";
import { Sheet } from "./Sheet";
import { Button, Choice, ErrorNotice } from "./ui";
import { XpPreview } from "./XpPreview";

type Ownership = "owned" | "wishlist";

const OWNED_STATUSES = ["backlog", "active", "accomplished", "platinum", "shelved"] as const;
type OwnedStatus = (typeof OWNED_STATUSES)[number];

export function AcquireSheet({
  game,
  trackedPlatformIds,
  platformUsage,
  onClose,
  onPickGame,
}: {
  game: CatalogGame;
  /** Platforms this game is already tracked on. */
  trackedPlatformIds: ReadonlySet<number>;
  /** How many of the player's missions are on each platform, to pick a sensible default. */
  platformUsage: ReadonlyMap<number, number>;
  onClose: () => void;
  /** Opens another game, from the similar games in its intel. */
  onPickGame?: (gameId: string) => void;
}) {
  const add = useAddMission();
  // Search results don't carry play times, so the finish threshold uses the full entry once it's in.
  const details = useCatalogGame(game.id);
  const intel = useGameIntel(game.id);
  const full = details.data ?? game;
  const threshold = finishThreshold(full);
  const released = isReleased(full, new Date());
  const due = formatRelease(full);

  // The free platform the player uses most. Ties keep the catalog's order.
  const preferred = game.platforms
    .filter((platform) => !trackedPlatformIds.has(platform.id))
    .sort((a, b) => (platformUsage.get(b.id) ?? 0) - (platformUsage.get(a.id) ?? 0))[0];
  const [platformId, setPlatformId] = useState(preferred?.id ?? null);
  // Upcoming games are usually wanted rather than owned.
  const [ownership, setOwnership] = useState<Ownership>(released ? "owned" : "wishlist");
  const [status, setStatus] = useState<OwnedStatus>("backlog");
  const [progress, setProgress] = useState(0);
  const [format, setFormat] = useState<GameFormat | null>(null);
  const [favourite, setFavourite] = useState(false);
  // Null follows the catalog's guess.
  const [endlessChoice, setEndlessChoice] = useState<boolean | null>(null);

  const endless = endlessChoice ?? full.endless;
  const owned = ownership === "owned";
  // Until it's out, an owned game is a pre-order.
  const picked: MissionStatus = !owned ? "wishlist" : released ? status : "backlog";
  const showProgress = owned && released && !endless && picked !== "backlog";
  const locked = picked === "platinum";
  const state = reconcileMission(
    { status: picked, progress: showProgress ? progress : 0 },
    { threshold, endless },
  );
  const awards = awardsForNewMission(state);
  const allowed = allowedStatuses({ released, endless });

  // A finished game starts at its threshold, not 100%: 100% is platinum.
  const chooseStatus = (value: OwnedStatus) => {
    setStatus(value);
    if (value === "backlog") setProgress(0);
    else if (value !== "platinum" && progress === 100) setProgress(90);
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
        favourite: owned && favourite,
        // Only a change from the catalog's guess is the player's call.
        ...(endlessChoice !== null && endlessChoice !== full.endless ? { endless } : {}),
      },
      { onSuccess: onClose },
    );
  };

  const facts = [
    released ? full.releaseYear : due ? (due === "TBA" ? "Date TBA" : `Due ${due}`) : null,
    ...full.genres.slice(0, 2),
  ].filter(Boolean);

  return (
    <Sheet label={`Acquire ${game.name}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <GameSheetHeader
          eyebrow="New mission"
          name={game.name}
          coverUrl={game.coverUrl}
          heroUrl={intel.data?.heroUrl}
          onClose={onClose}
        >
          <p className="mt-1 text-sm text-mute">{facts.join(" · ")}</p>
          {full.modes.length > 0 && (
            <p className="mt-0.5 text-xs text-mute/80">
              {full.modes.map((mode) => GAME_MODE_LABELS[mode]).join(" · ")}
            </p>
          )}
        </GameSheetHeader>

        <div className="space-y-6 p-5">
          {!released && <ReleaseNotice due={due} />}
          {full.shutDown && <ShutDownNotice />}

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
              released
                ? { value: "owned", label: "In my collection", hint: "I own it" }
                : { value: "owned", label: "Pre-ordered", hint: PRE_ORDER_HINT },
              { value: "wishlist", label: "On my radar", hint: "Wishlist target" },
            ]}
            onChange={setOwnership}
          />

          {owned && released && (
            <>
              <Choice
                label="Mission status"
                aside={<EndlessToggle value={endless} onChange={setEndlessChoice} />}
                value={state.status as OwnedStatus}
                options={OWNED_STATUSES.filter((value) => allowed.includes(value)).map((value) => ({
                  value,
                  label: MISSION_STATUS_LABELS[value],
                  hint:
                    value === "active" && endless
                      ? ENDLESS_ACTIVE_HINT
                      : MISSION_STATUS_HINTS[value],
                }))}
                onChange={chooseStatus}
                columns="grid-cols-2 sm:grid-cols-3"
              />
            </>
          )}

          {showProgress && (
            <ProgressField
              value={state.progress}
              onChange={setProgress}
              min={state.status === "accomplished" ? threshold : 0}
              locked={locked}
              hint={progressHint(state, { locked, threshold, times: full })}
            />
          )}
          {owned && (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <FormatField value={format} onChange={setFormat} />
              <FavouriteField value={favourite} onChange={setFavourite} />
            </div>
          )}

          <XpPreview awards={awards} empty="Pick where it is to see what it pays." />
          {isFinished(state.status) && (
            <p className="-mt-3 text-xs text-mute">
              Games added as finished earn a smaller reward. The big payouts are for games you
              finish while Mission Complete is tracking them.
            </p>
          )}
          {add.error && <ErrorNotice error={add.error} />}

          <GameIntel
            game={full}
            intel={intel.data ?? null}
            loading={intel.isPending}
            onPick={onPickGame}
          />
        </div>

        <footer className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-panel px-5 py-4">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" tone="xp" disabled={platformId === null || add.isPending}>
            {add.isPending
              ? "Adding…"
              : !owned
                ? "Mark target"
                : released
                  ? "Add to hangar"
                  : "Add pre-order"}
          </Button>
        </footer>
      </form>
    </Sheet>
  );
}
