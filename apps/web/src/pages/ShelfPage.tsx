import { DISCOVER_SHELVES, type DiscoverShelfId } from "@mission-complete/core";
import { Link, useParams } from "@tanstack/react-router";
import { useAcquireFlow } from "../components/AcquireFlow";
import { CatalogCard } from "../components/CatalogCard";
import { Button, EmptyState, ErrorNotice, Skeleton } from "../components/ui";
import { mergeShelfPages } from "../lib/discover";
import { useShelf } from "../lib/queries";
import { CARD_GRID } from "./HangarPage";
import { NotFoundPage } from "./NotFoundPage";

/** One of Acquire's lists in full: "Explore" on a list opens it here. */
export function ShelfPage() {
  const { shelf } = useParams({ from: "/acquire/$shelf" });
  const meta = DISCOVER_SHELVES.find((entry) => entry.id === shelf);
  if (!meta) return <NotFoundPage />;
  return <ShelfList id={meta.id} title={meta.title} hint={meta.hint} />;
}

function ShelfList({ id, title, hint }: { id: DiscoverShelfId; title: string; hint: string }) {
  const pages = useShelf(id);
  const { tracked, select, sheet } = useAcquireFlow();

  const games = mergeShelfPages(pages.data?.pages ?? []);

  return (
    <div className="space-y-6">
      <div>
        <Link to="/acquire" className="text-sm text-signal hover:underline">
          <span aria-hidden="true">← </span>Acquire
        </Link>
        <h1 className="mt-2 font-display text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-mute">{hint}</p>
      </div>

      <nav aria-label="Lists" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <ul className="flex w-max gap-2">
          {DISCOVER_SHELVES.map((entry) => (
            <li key={entry.id}>
              <Link
                to="/acquire/$shelf"
                params={{ shelf: entry.id }}
                className="block rounded-full border border-line px-3 py-1.5 text-sm whitespace-nowrap text-mute hover:border-signal/50 hover:text-ink"
                activeProps={{ className: "!border-signal bg-signal/10 !text-signal" }}
              >
                {entry.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {pages.isPending ? (
        <div className={CARD_GRID} aria-busy="true">
          {Array.from({ length: 10 }, (_, key) => (
            <Skeleton key={key} className="aspect-[3/4]" />
          ))}
        </div>
      ) : pages.isLoadingError ? (
        <ErrorNotice error={pages.error} onRetry={() => void pages.refetch()} />
      ) : games.length === 0 ? (
        <EmptyState title="Nothing here yet">
          The catalog has no games for this list right now.
        </EmptyState>
      ) : (
        <>
          <ul className={CARD_GRID}>
            {games.map((game) => (
              <li key={game.id}>
                <CatalogCard game={game} tracked={tracked.has(game.id)} onSelect={select} />
              </li>
            ))}
          </ul>
          {pages.hasNextPage && (
            <div className="flex justify-center">
              <Button
                disabled={pages.isFetchingNextPage}
                onClick={() => void pages.fetchNextPage()}
              >
                {pages.isFetchingNextPage ? "Loading…" : "Show more"}
              </Button>
            </div>
          )}
          {pages.isFetchNextPageError && (
            <ErrorNotice error={pages.error} onRetry={() => void pages.fetchNextPage()} />
          )}
        </>
      )}

      {sheet}
    </div>
  );
}
