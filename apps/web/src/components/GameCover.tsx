/** IGDB serves each cover at double size too, for sharp covers on high-density screens. */
function retinaSource(coverUrl: string): string | undefined {
  return coverUrl.includes("/t_cover_big/")
    ? `${coverUrl} 1x, ${coverUrl.replace("/t_cover_big/", "/t_cover_big_2x/")} 2x`
    : undefined;
}

/**
 * A game's cover, or a generated one when the catalog has none. Inside a HoloCard it goes
 * `bare`, since the card draws the edge.
 */
export function GameCover({
  name,
  coverUrl,
  size = "sm",
  bare = false,
  className = "",
}: {
  name: string;
  coverUrl: string | null;
  /** How big it shows: the generated cover's lettering follows. */
  size?: "sm" | "lg";
  bare?: boolean;
  className?: string;
}) {
  const shape = `block aspect-[3/4] overflow-hidden ${bare ? "" : "rounded-md border border-line"} ${className}`;
  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        srcSet={retinaSource(coverUrl)}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className={`${shape} bg-raised object-cover`}
      />
    );
  }
  const hue = hashHue(name);
  // Spans rather than divs, so the cover can sit inside buttons.
  return (
    <span
      aria-hidden="true"
      className={`${shape} relative flex items-end ${size === "lg" ? "p-3" : "p-1.5"}`}
      style={{
        background: `linear-gradient(155deg, hsl(${hue} 55% 30%), hsl(${(hue + 55) % 360} 65% 11%))`,
      }}
    >
      <span
        className={`line-clamp-4 font-display leading-tight font-semibold tracking-wide text-white/90 uppercase ${
          size === "lg" ? "text-base sm:text-lg" : "text-[0.6rem]"
        }`}
      >
        {name}
      </span>
    </span>
  );
}

function hashHue(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}
