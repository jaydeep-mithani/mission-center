import { useEffect, useState, type ReactNode } from "react";

/** How far the edges fade where there's more to scroll to. */
const FADE = "2.5rem";

/**
 * A sideways row that pages with buttons instead of a scrollbar. Touch screens swipe it, and
 * its edges fade where there's more to see.
 */
export function useCarousel() {
  // Elements in state rather than refs, so the effect below runs again if they change.
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const [track, setTrack] = useState<HTMLUListElement | null>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    if (!viewport || !track) return;
    const update = () => {
      const atStart = viewport.scrollLeft <= 1;
      const atEnd = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1;
      setEdges((old) =>
        old.atStart === atStart && old.atEnd === atEnd ? old : { atStart, atEnd },
      );
    };
    // The viewport changes size with the window, and the track as its items load.
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(track);
    viewport.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", update);
    };
  }, [viewport, track]);

  const page = (direction: 1 | -1) => {
    if (!viewport) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollBy({
      left: direction * viewport.clientWidth * 0.9,
      behavior: still ? "auto" : "smooth",
    });
  };

  return { setViewport, setTrack, page, ...edges };
}

export type CarouselState = ReturnType<typeof useCarousel>;

/** Back and forward buttons, for the carousel's header. Hidden when everything fits. */
export function CarouselButtons({
  carousel,
  label,
  className = "",
}: {
  carousel: CarouselState;
  /** What the carousel holds, for the buttons' names: "Popular right now". */
  label: string;
  className?: string;
}) {
  if (carousel.atStart && carousel.atEnd) return null;
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {([-1, 1] as const).map((direction) => {
        const disabled = direction < 0 ? carousel.atStart : carousel.atEnd;
        return (
          <button
            key={direction}
            type="button"
            aria-label={`${direction < 0 ? "Back" : "More"}: ${label}`}
            disabled={disabled}
            onClick={() => carousel.page(direction)}
            className="grid size-8 place-items-center rounded-full border border-line text-mute transition-colors hover:border-signal/50 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
              <path
                d={direction < 0 ? "M10 3 5 8l5 5" : "M6 3l5 5-5 5"}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The row itself. Items go straight in as `<li>`s. It bleeds to the page edge on phones, so a
 * card cut off at the edge shows there's more.
 */
export function CarouselTrack({
  carousel: { setViewport, setTrack, atStart, atEnd },
  label,
  gap = "gap-4",
  bleed = true,
  children,
}: {
  carousel: CarouselState;
  label: string;
  gap?: string;
  /** Reach the screen edge past the page padding, on phones. */
  bleed?: boolean;
  children: ReactNode;
}) {
  const left = atStart ? "#000 0" : `transparent 0, #000 ${FADE}`;
  const right = atEnd ? "#000 100%" : `#000 calc(100% - ${FADE}), transparent 100%`;
  const mask = `linear-gradient(to right, ${left}, ${right})`;
  return (
    <div
      ref={setViewport}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className={`relative snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        bleed ? "-mx-4 scroll-px-4 px-4 md:mx-0 md:scroll-px-0 md:px-0" : ""
      }`}
    >
      {/* Room above and below for cards that lift on hover. */}
      <ul ref={setTrack} className={`flex w-max pt-2 pb-3 ${gap}`}>
        {children}
      </ul>
    </div>
  );
}
