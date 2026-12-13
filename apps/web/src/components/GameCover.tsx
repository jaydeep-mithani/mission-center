/** A game's cover, or a generated one when the catalog has none. */
export function GameCover({
  name,
  coverUrl,
  className = "",
}: {
  name: string;
  coverUrl: string | null;
  className?: string;
}) {
  const shape = `aspect-[3/4] overflow-hidden rounded-md border border-line ${className}`;
  if (coverUrl) {
    return (
      <img src={coverUrl} alt="" loading="lazy" className={`${shape} bg-raised object-cover`} />
    );
  }
  const hue = hashHue(name);
  // Spans rather than divs, so the cover can sit inside buttons.
  return (
    <span
      aria-hidden="true"
      className={`${shape} relative flex items-end p-1.5`}
      style={{
        background: `linear-gradient(155deg, hsl(${hue} 55% 30%), hsl(${(hue + 55) % 360} 65% 11%))`,
      }}
    >
      <span className="line-clamp-3 font-display text-[0.6rem] leading-tight font-semibold tracking-wide text-white/90 uppercase">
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
