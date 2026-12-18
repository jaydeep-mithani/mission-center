import { formatRelease, isReleased, type CatalogGame } from "@mission-complete/core";
import { CardBadge, ShutDownBadge } from "./badges";
import { GameCover } from "./GameCover";
import { HoloCard } from "./HoloCard";

/** A catalog game as a card, for search results and the lists on Acquire. */
export function CatalogCard({
  game,
  tracked,
  onSelect,
}: {
  game: CatalogGame;
  /** Already in the player's hangar, on some platform. */
  tracked: boolean;
  onSelect: (game: CatalogGame) => void;
}) {
  const released = isReleased(game, new Date());
  const due = released ? null : formatRelease(game);
  const facts = [released ? game.releaseYear : null, game.genres[0]].filter(Boolean).join(" · ");
  return (
    <article className="flex flex-col">
      <HoloCard>
        <button
          type="button"
          aria-label={`Acquire ${game.name}`}
          onClick={() => onSelect(game)}
          className="block w-full cursor-pointer"
        >
          <GameCover name={game.name} coverUrl={game.coverUrl} size="lg" bare className="w-full" />
        </button>
        <span className="pointer-events-none absolute inset-x-2 top-2 z-[3] flex flex-wrap gap-1">
          {tracked && <CardBadge tone="text-signal">In hangar</CardBadge>}
          {game.endless && (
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
        {game.shutDown && (
          <span className="pointer-events-none absolute right-2 bottom-2 z-[3]">
            <ShutDownBadge />
          </span>
        )}
      </HoloCard>
      <h3 className="mt-2.5 line-clamp-2 font-display text-sm leading-tight font-semibold">
        {game.name}
      </h3>
      {facts && <p className="mt-0.5 truncate text-xs text-mute">{facts}</p>}
    </article>
  );
}
