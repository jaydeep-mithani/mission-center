import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/** How a card is finished: plain, a gold edge for finished games, or holographic foil for 100%. */
export type CardFinish = "plain" | "gold" | "foil";

/**
 * A collectible-card frame. Under a mouse it tilts toward the pointer and a reflection slides
 * across it. Touch screens get the gloss without the tilt, and reduced motion keeps it flat
 * (see .holo in styles.css).
 */
export function HoloCard({
  finish = "plain",
  className = "",
  children,
}: {
  finish?: CardFinish;
  className?: string;
  children: ReactNode;
}) {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const track = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const card = event.currentTarget;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      card.style.setProperty("--px", x.toFixed(3));
      card.style.setProperty("--py", y.toFixed(3));
      card.dataset.active = "";
    });
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(frame.current);
    const card = event.currentTarget;
    card.style.removeProperty("--px");
    card.style.removeProperty("--py");
    delete card.dataset.active;
  };

  return (
    <div
      className={`holo ${className}`}
      data-finish={finish}
      onPointerMove={track}
      onPointerLeave={release}
    >
      <div className="holo-card">
        {children}
        <span aria-hidden="true" className="holo-shine" />
        <span aria-hidden="true" className="holo-glare" />
      </div>
    </div>
  );
}

/** The finish a mission's card gets. */
export function finishFor(status: string): CardFinish {
  if (status === "platinum") return "foil";
  return status === "accomplished" ? "gold" : "plain";
}
