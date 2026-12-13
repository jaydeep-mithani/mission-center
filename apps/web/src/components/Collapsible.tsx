import { useId, useState, type ReactNode } from "react";
import { IconChevronDown } from "./icons";

/** Tailwind's `lg`: where the page has room to show everything at once. */
const WIDE = "(min-width: 64rem)";

/** Open on wide screens, closed on phones and tablets until tapped. */
export function openWhenWide(): boolean {
  return typeof window !== "undefined" && window.matchMedia(WIDE).matches;
}

/** Whether a section is open, and the props that tie its button to what it opens. */
export function useDisclosure(initial: boolean | (() => boolean) = openWhenWide) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return {
    open,
    setOpen,
    id,
    buttonProps: {
      type: "button" as const,
      "aria-expanded": open,
      "aria-controls": id,
      onClick: () => setOpen((value) => !value),
    },
  };
}

/** The part a disclosure shows and hides, sliding open. */
export function Reveal({
  id,
  open,
  children,
  className = "",
}: {
  id: string;
  open: boolean;
  children: ReactNode;
  /** For the content, inside the part that clips it. Put spacing here, not outside. */
  className?: string;
}) {
  return (
    <div
      id={id}
      inert={!open}
      className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

export function Chevron({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <IconChevronDown
      className={`shrink-0 text-mute transition-transform duration-200 motion-reduce:transition-none ${
        open ? "rotate-180" : ""
      } ${className}`}
    />
  );
}

/**
 * A panel that folds down to its title and a one-line summary. Open on wide screens, where
 * it sits in a side column, and closed on phones, so the page stays short.
 */
export function CollapsiblePanel({
  title,
  summary,
  aside,
  children,
}: {
  title: string;
  /** What's inside, in a line, for while it's closed. */
  summary?: ReactNode;
  /** A link beside the title, outside the button. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const { open, id, buttonProps } = useDisclosure();
  return (
    <section className="hud-panel p-5">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1">
          <button
            {...buttonProps}
            className="-my-2 flex w-full items-center gap-3 rounded-md py-2 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="hud-label flex items-center gap-2">
                <span aria-hidden="true" className="h-px w-4 bg-signal" />
                {title}
              </span>
              {summary && !open && (
                <span className="mt-1.5 block truncate text-sm text-mute">{summary}</span>
              )}
            </span>
            <Chevron open={open} />
          </button>
        </h2>
        {aside}
      </div>
      <Reveal id={id} open={open} className="pt-4">
        {children}
      </Reveal>
    </section>
  );
}
