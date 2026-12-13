import { DISCOVER_SHELVES, type CatalogGame, type DiscoverDto } from "@mission-complete/core";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAcquireFlow } from "../components/AcquireFlow";
import { CarouselButtons, CarouselTrack, useCarousel } from "../components/Carousel";
import { CatalogCard } from "../components/CatalogCard";
import { IconSearch } from "../components/icons";
import { EmptyState, ErrorNotice, Skeleton } from "../components/ui";
import { searchIdeas } from "../lib/discover";
import { useCatalogSearch, useDiscover } from "../lib/queries";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { CARD_GRID } from "./HangarPage";

/** A list as a carousel, with a way to its own page. */
function Shelf({
  shelf,
  tracked,
  onSelect,
}: {
  shelf: DiscoverDto["shelves"][number];
  tracked: ReadonlyMap<string, ReadonlySet<number>>;
  onSelect: (game: CatalogGame) => void;
}) {
  const carousel = useCarousel();
  const meta = DISCOVER_SHELVES.find((entry) => entry.id === shelf.id);
  const title = meta?.title ?? shelf.id;
  const headingId = `shelf-${shelf.id}`;
  return (
    <section aria-labelledby={headingId}>
      <div className="mb-1 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="font-display text-lg font-semibold tracking-wide uppercase">
            {title}
          </h2>
          <p className="text-sm text-mute">{meta?.hint}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <CarouselButtons carousel={carousel} label={title} className="hidden sm:flex" />
          <Link
            to="/acquire/$shelf"
            params={{ shelf: shelf.id }}
            className="rounded-md border border-signal/40 px-3 py-1.5 font-display text-xs font-semibold tracking-wider text-signal uppercase hover:bg-signal/10"
          >
            Explore<span className="sr-only">: {title}</span>
          </Link>
        </div>
      </div>
      <CarouselTrack carousel={carousel} label={title}>
        {shelf.games.map((game) => (
          <li key={game.id} className="w-36 shrink-0 snap-start sm:w-40">
            <CatalogCard game={game} tracked={tracked.has(game.id)} onSelect={onSelect} />
          </li>
        ))}
        <li className="w-36 shrink-0 snap-start sm:w-40">
          <Link
            to="/acquire/$shelf"
            params={{ shelf: shelf.id }}
            className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-signal/40 p-4 text-center text-signal transition-colors hover:bg-signal/5"
          >
            <span aria-hidden="true" className="text-3xl leading-none">
              →
            </span>
            <span className="font-display text-sm font-semibold tracking-wider uppercase">
              Explore more
            </span>
            <span className="sr-only">: {title}</span>
          </Link>
        </li>
      </CarouselTrack>
    </section>
  );
}

export function AcquirePage() {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const search = useCatalogSearch(debounced);
  const discover = useDiscover();
  const { tracked, select, sheet } = useAcquireFlow();

  const searching = debounced.trim().length >= 2;
  const results = search.data?.results ?? [];
  // What players are looking up on IGDB now, or examples when the catalog can't say.
  const { heading, ideas } = searchIdeas(discover.data?.trending, discover.isPending);

  return (
    <div className="space-y-6">
      <div>
        <p className="hud-label">New missions</p>
        <h1 className="font-display text-3xl font-bold">Acquire</h1>
        <p className="mt-1 text-sm text-mute">
          Find a game, pick the platform you own it on, or mark it as a target.
        </p>
      </div>

      <div className="space-y-3">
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
        {!searching && ideas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-mute">
            <span>{heading}</span>
            {ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                title={idea}
                onClick={() => setQuery(idea)}
                className="max-w-[13rem] truncate rounded-md border border-line px-2.5 py-1 hover:border-signal/50 hover:text-ink"
              >
                {idea}
              </button>
            ))}
          </div>
        )}
      </div>

      {!searching ? (
        discover.isPending ? (
          <div className="space-y-8" aria-busy="true">
            {[0, 1].map((row) => (
              <div key={row} className="flex gap-4 overflow-hidden">
                {[0, 1, 2, 3, 4, 5].map((key) => (
                  <Skeleton key={key} className="aspect-[3/4] w-36 shrink-0 sm:w-40" />
                ))}
              </div>
            ))}
          </div>
        ) : discover.isError ? (
          <ErrorNotice error={discover.error} onRetry={() => void discover.refetch()} />
        ) : (
          <div className="space-y-8">
            {discover.data.shelves.map((shelf) => (
              <Shelf key={shelf.id} shelf={shelf} tracked={tracked} onSelect={select} />
            ))}
          </div>
        )
      ) : search.isError ? (
        <ErrorNotice error={search.error} onRetry={() => void search.refetch()} />
      ) : search.isPending ? (
        <div className={CARD_GRID}>
          {[0, 1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="aspect-[3/4]" />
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
        <ul className={`${CARD_GRID} ${search.isPlaceholderData ? "opacity-60" : ""}`}>
          {results.map((game) => (
            <li key={game.id}>
              <CatalogCard game={game} tracked={tracked.has(game.id)} onSelect={select} />
            </li>
          ))}
        </ul>
      )}

      {sheet}
    </div>
  );
}
