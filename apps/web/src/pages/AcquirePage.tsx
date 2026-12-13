import type { CatalogGame } from "@mission-complete/core";
import { useMemo, useState } from "react";
import { AcquireSheet } from "../components/AcquireSheet";
import { PlatformChip } from "../components/badges";
import { GameCover } from "../components/GameCover";
import { IconSearch } from "../components/icons";
import { EmptyState, ErrorNotice, Skeleton } from "../components/ui";
import { useCatalogSearch, useMissions } from "../lib/queries";
import { useDebouncedValue } from "../lib/use-debounced-value";

const EXAMPLES = ["Zelda", "Elden Ring", "Hades", "Halo"];

export function AcquirePage() {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const search = useCatalogSearch(debounced);
  const missions = useMissions();
  const [selected, setSelected] = useState<CatalogGame | null>(null);

  // Which platforms each game is already tracked on, and how often each platform is used.
  const { tracked, platformUsage } = useMemo(() => {
    const byGame = new Map<string, Set<number>>();
    const usage = new Map<number, number>();
    for (const mission of missions.data?.missions ?? []) {
      const platforms = byGame.get(mission.game.id) ?? new Set<number>();
      platforms.add(mission.platform.id);
      byGame.set(mission.game.id, platforms);
      usage.set(mission.platform.id, (usage.get(mission.platform.id) ?? 0) + 1);
    }
    return { tracked: byGame, platformUsage: usage };
  }, [missions.data]);

  const searching = debounced.trim().length >= 2;
  const results = search.data?.results ?? [];

  return (
    <div className="space-y-5">
      <div>
        <p className="hud-label">New missions</p>
        <h1 className="font-display text-3xl font-bold">Acquire</h1>
        <p className="mt-1 text-sm text-mute">
          Find a game, pick the platform you own it on, or mark it as a target.
        </p>
      </div>

      <label className="relative block">
        <span className="sr-only">Search games</span>
        <IconSearch className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-signal" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search for a game"
          className="hud-panel w-full py-4 pr-4 pl-12 font-display text-lg placeholder:text-mute/70"
        />
      </label>

      {!searching ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-mute">
          <span>Try</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setQuery(example)}
              className="rounded-md border border-line px-2.5 py-1 hover:border-signal/50 hover:text-ink"
            >
              {example}
            </button>
          ))}
        </div>
      ) : search.isError ? (
        <ErrorNotice error={search.error} onRetry={() => void search.refetch()} />
      ) : search.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState title="No games found">
          Nothing matches &ldquo;{debounced.trim()}&rdquo;.{" "}
          {search.data?.source === "sample"
            ? "This server runs on a sample catalog of 40 games, so many games are missing."
            : "Check the spelling, or try fewer words."}
        </EmptyState>
      ) : (
        <ul className={`grid gap-3 sm:grid-cols-2 ${search.isPlaceholderData ? "opacity-60" : ""}`}>
          {results.map((game) => {
            const owned = tracked.get(game.id);
            return (
              <li key={game.id}>
                <button
                  type="button"
                  onClick={() => setSelected(game)}
                  className="hud-panel flex w-full gap-4 p-3 text-left transition-colors hover:border-signal/50"
                >
                  <GameCover name={game.name} coverUrl={game.coverUrl} className="w-14 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-display leading-tight font-semibold">{game.name}</span>
                      {owned && (
                        <span className="shrink-0 rounded bg-signal/15 px-1.5 py-0.5 text-[0.65rem] font-semibold tracking-wider text-signal uppercase">
                          In hangar
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-mute">
                      {[game.releaseYear, ...game.genres.slice(0, 2)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-1">
                      {game.platforms.slice(0, 6).map((platform) => (
                        <PlatformChip key={platform.id} platform={platform} />
                      ))}
                      {game.platforms.length > 6 && (
                        <span className="text-xs text-mute">+{game.platforms.length - 6}</span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <AcquireSheet
          key={selected.id}
          game={selected}
          trackedPlatformIds={tracked.get(selected.id) ?? new Set()}
          platformUsage={platformUsage}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
