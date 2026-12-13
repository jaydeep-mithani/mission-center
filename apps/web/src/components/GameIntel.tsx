import {
  gameTidbits,
  isReleased,
  type GameIntelDto,
  type ReleaseInfo,
} from "@mission-complete/core";
import { useEffect, useId, useRef, useState } from "react";
import { CarouselButtons, CarouselTrack, useCarousel } from "./Carousel";
import { GameCover } from "./GameCover";
import { Skeleton } from "./ui";

const whole = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const plural = (count: number, word: string) =>
  `${whole.format(count)} ${word}${count === 1 ? "" : "s"}`;

/** Facts the panel shows in its own rows, so the list of tidbits doesn't repeat them. */
const SHOWN_ELSEWHERE = new Set(["critics", "players", "makers", "engine", "series"]);
const UNNAMED_ENGINES = new Set(["In-house engine", "Proprietary engine"]);

/** The catalog's summary, cut to four lines with a button to read the rest when it's longer. */
function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const paragraph = ref.current;
    if (!paragraph || open) return;
    // Checked again when the width changes, since that changes where the lines break.
    const observer = new ResizeObserver(() =>
      setClamped(paragraph.scrollHeight > paragraph.clientHeight + 1),
    );
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [open, text]);
  return (
    <div>
      <p ref={ref} className={`text-sm leading-relaxed text-ink/85 ${open ? "" : "line-clamp-4"}`}>
        {text}
      </p>
      {(clamped || open) && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1 text-xs text-signal hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

/**
 * What the catalog knows about a game beyond the basics: scores, the story so far, trivia, who
 * made it, and games like it. Shows nothing when the catalog has none, as with the sample.
 */
export function GameIntel({
  game,
  intel,
  loading,
  onPick,
}: {
  game: ReleaseInfo;
  intel: GameIntelDto | null;
  loading: boolean;
  /** Opens a similar game. Without it, similar games are just shown. */
  onPick?: (gameId: string) => void;
}) {
  const titleId = useId();
  if (loading) return <Skeleton className="h-28" />;
  if (!intel) return null;

  const now = new Date();
  const tidbits = gameTidbits(game, intel, now).filter((tidbit) => !SHOWN_ELSEWHERE.has(tidbit.id));
  const scores = [
    intel.criticScore !== null && intel.criticReviews > 0
      ? {
          label: "Critics",
          value: String(intel.criticScore),
          note: plural(intel.criticReviews, "review"),
        }
      : null,
    intel.playerScore !== null && intel.playerRatings > 0
      ? {
          label: "Players",
          value: String(intel.playerScore),
          note: plural(intel.playerRatings, "rating"),
        }
      : null,
    !isReleased(game, now) && intel.followers > 0
      ? { label: "Following", value: compact.format(intel.followers), note: "players waiting" }
      : null,
  ].filter((score) => score !== null);
  const publishers = intel.publishers.filter((name) => !intel.developers.includes(name));
  const facts: [string, string][] = [
    ["Developer", intel.developers.join(", ")],
    ["Publisher", publishers.join(", ")],
    ["Engine", intel.engines.filter((name) => !UNNAMED_ENGINES.has(name)).join(", ")],
    [
      "Series",
      intel.series && intel.series.games > 1
        ? `${intel.series.name} (${plural(intel.series.games, "game")})`
        : "",
    ],
    ["Played in", intel.perspectives.join(", ")],
    ["Themes", intel.themes.slice(0, 4).join(", ")],
  ];
  const shownFacts = facts.filter(([, value]) => value !== "");

  return (
    <section aria-labelledby={titleId} className="space-y-4 border-t border-line pt-5">
      <h3 id={titleId} className="hud-label flex items-center gap-2">
        <span aria-hidden="true" className="h-px w-4 bg-signal" />
        Intel
      </h3>

      {scores.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {scores.map((score) => (
            <div key={score.label} className="rounded-lg border border-line bg-night/40 px-3 py-2">
              <p className="hud-label">{score.label}</p>
              <p className="text-xl font-semibold">
                {score.value}
                {score.label !== "Following" && (
                  <span className="text-xs font-normal text-mute">/100</span>
                )}
              </p>
              <p className="text-xs text-mute">{score.note}</p>
            </div>
          ))}
        </div>
      )}

      {intel.summary && <Summary text={intel.summary} />}

      {tidbits.length > 0 && (
        <ul className="space-y-1.5">
          {tidbits.map((tidbit) => (
            <li key={tidbit.id} className="flex gap-2.5 text-sm">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rotate-45 bg-signal" />
              {tidbit.text}
            </li>
          ))}
        </ul>
      )}

      {shownFacts.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {shownFacts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-mute">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {intel.similar.length > 0 && <SimilarGames games={intel.similar} onPick={onPick} />}

      <p className="text-xs text-mute/70">Intel from IGDB.com</p>
    </section>
  );
}

/** Games like this one, as a carousel. Picking one opens it, where that's possible. */
function SimilarGames({
  games,
  onPick,
}: {
  games: GameIntelDto["similar"];
  onPick?: (gameId: string) => void;
}) {
  const carousel = useCarousel();
  const label = "Players also like";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <p className="hud-label">{label}</p>
        <CarouselButtons carousel={carousel} label={label} />
      </div>
      <CarouselTrack carousel={carousel} label={label} gap="gap-3" bleed={false}>
        {games.map((similar) => {
          const card = (
            <>
              <GameCover name={similar.name} coverUrl={similar.coverUrl} className="w-full" />
              <span className="mt-1 line-clamp-2 block text-left text-xs">{similar.name}</span>
            </>
          );
          return (
            <li key={similar.id} className="w-20 shrink-0 snap-start">
              {onPick ? (
                <button
                  type="button"
                  onClick={() => onPick(similar.id)}
                  className="block w-full rounded-md transition-opacity hover:opacity-80"
                >
                  {card}
                </button>
              ) : (
                card
              )}
            </li>
          );
        })}
      </CarouselTrack>
    </div>
  );
}
