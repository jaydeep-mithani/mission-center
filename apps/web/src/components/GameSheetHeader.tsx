import type { ReactNode } from "react";
import { GameCover } from "./GameCover";
import { finishFor, HoloCard } from "./HoloCard";
import { IconClose } from "./icons";

/**
 * The top of a game's sheet: its cover as a card, over the game's art when the catalog has some,
 * or a blur of the cover when it doesn't.
 */
export function GameSheetHeader({
  eyebrow,
  name,
  coverUrl,
  heroUrl,
  status,
  onClose,
  children,
}: {
  eyebrow: string;
  name: string;
  coverUrl: string | null;
  heroUrl?: string | null;
  /** The mission's status, for the card's finish. */
  status?: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="relative overflow-hidden border-b border-line">
      <div aria-hidden="true" className="absolute inset-0">
        {heroUrl ? (
          <img src={heroUrl} alt="" className="h-full w-full object-cover opacity-50" />
        ) : (
          coverUrl && (
            <img
              src={coverUrl}
              alt=""
              className="h-full w-full scale-125 object-cover opacity-40 blur-2xl"
            />
          )
        )}
        <div className="absolute inset-0 bg-linear-to-t from-panel via-panel/85 to-panel/35" />
      </div>
      <div className="relative flex gap-4 p-5 sm:gap-5">
        <HoloCard finish={finishFor(status ?? "")} className="w-24 shrink-0 sm:w-28">
          <GameCover name={name} coverUrl={coverUrl} bare className="w-full" />
        </HoloCard>
        <div className="flex min-w-0 flex-1 flex-col justify-end">
          <p className="hud-label text-signal">{eyebrow}</p>
          <h2 className="font-display text-2xl leading-tight font-bold [text-wrap:balance]">
            {name}
          </h2>
          {children}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="self-start rounded-full bg-night/60 p-1.5 text-mute ring-1 ring-white/10 backdrop-blur-sm hover:text-ink"
        >
          <IconClose />
        </button>
      </div>
    </header>
  );
}

/** For games whose servers have shut down: they can still be tracked. */
export function ShutDownNotice() {
  return (
    <p className="rounded-lg border border-alert/30 bg-alert/5 px-4 py-3 text-sm">
      <span className="font-semibold text-alert">Shut down.</span> Its servers are offline for good,
      so nobody can play it any more. You can still keep it here as a record of your time with it.
    </p>
  );
}

/** For games that aren't out: what's allowed until they are. */
export function ReleaseNotice({ due }: { due: string | null }) {
  return (
    <p className="rounded-lg border border-medal/30 bg-medal/5 px-4 py-3 text-sm">
      <span className="font-semibold text-medal">Not out yet.</span>{" "}
      {due && due !== "TBA" ? `It's due ${due}.` : "It has no release date yet."} Until then, track
      it as a target, or as a pre-order if you've ordered it.
    </p>
  );
}
