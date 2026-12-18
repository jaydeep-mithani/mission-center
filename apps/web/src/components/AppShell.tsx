import { Link, Outlet, useMatches } from "@tanstack/react-router";
import { useState, type ComponentType, type SVGProps } from "react";
import { isSignedOut } from "../lib/api";
import { useHealth, useProfile, useSession } from "../lib/queries";
import { isSoundOn, setSoundOn } from "../lib/sound";
import { RewardsProvider } from "../rewards/RewardsProvider";
import { AccountButton } from "./AccountMenu";
import { ProgressBar } from "./badges";
import { NamePrompt } from "./EmailSignIn";
import {
  IconCrosshair,
  IconHangar,
  IconMedal,
  IconRadar,
  IconSoundOff,
  IconSoundOn,
} from "./icons";
import { RankInsignia } from "./insignia";
import { SignInError, Welcome } from "./SignIn";
import { ErrorNotice } from "./ui";

type Destination = "/" | "/hangar" | "/acquire" | "/record";

const NAV: { to: Destination; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { to: "/", label: "HQ", icon: IconRadar },
  { to: "/hangar", label: "Hangar", icon: IconHangar },
  { to: "/acquire", label: "Acquire", icon: IconCrosshair },
  { to: "/record", label: "Record", icon: IconMedal },
];

export function AppShell() {
  const session = useSession();
  const profile = useProfile();
  // HQ, the hangar and the record show a player's own data. Acquire works for anyone.
  const needsPlayer = useMatches({
    select: (matches) => matches.some((match) => match.staticData.needsPlayer),
  });

  return (
    <RewardsProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-night"
      >
        Skip to content
      </a>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-night/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:gap-6 md:px-6">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2 font-display font-bold whitespace-nowrap uppercase"
            >
              <IconRadar className="text-signal" width={22} height={22} />
              {/* Stacked where space is tight: narrow phones, and tablets, which also show the nav. */}
              <span className="text-[0.7rem] leading-[1.15] tracking-[0.18em] min-[400px]:text-sm min-[400px]:tracking-[0.14em] md:text-[0.7rem] md:tracking-[0.18em] lg:text-base lg:tracking-[0.2em]">
                <span className="block min-[400px]:inline md:block lg:inline">Mission</span>{" "}
                <span className="block min-[400px]:inline md:block lg:inline">Complete</span>
              </span>
            </Link>
            <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
              {NAV.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: item.to === "/" }}
                  className="rounded-md px-3 py-2 font-display text-sm tracking-wider text-mute uppercase hover:text-ink"
                  activeProps={{ className: "bg-signal/10 !text-signal" }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              {profile.data && (
                <Link
                  to="/record"
                  aria-label={`Level ${profile.data.level.level}, ${profile.data.level.rank.title}. Open your service record.`}
                  className="flex items-center gap-2 rounded-md border border-line px-2 py-1 hover:border-signal/50"
                >
                  <RankInsignia rankId={profile.data.level.rank.id} className="h-7 w-7" />
                  <span className="w-14 sm:w-20">
                    <span className="block font-display text-xs font-semibold tracking-wider uppercase">
                      Lv {profile.data.level.level}
                    </span>
                    <ProgressBar
                      value={profile.data.level.progress * 100}
                      tone="xp"
                      label="Level progress"
                      className="h-1"
                    />
                  </span>
                </Link>
              )}
              <SoundToggle />
              <AccountButton />
            </div>
          </div>
        </header>

        <main
          id="main"
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-10 md:px-6 md:pb-12"
        >
          <SignInError />
          {session.data && !session.data.user.isAnonymous && !session.data.user.name && (
            <NamePrompt user={session.data.user} />
          )}
          {!needsPlayer ? (
            <Outlet />
          ) : session.isError ? (
            <ErrorNotice error={session.error} onRetry={() => void session.refetch()} />
          ) : session.data === null || isSignedOut(profile.error) ? (
            <Welcome />
          ) : (
            <Outlet />
          )}
        </main>

        <Footer />
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              className="flex flex-col items-center gap-1 py-2.5 font-display text-[0.7rem] tracking-wider text-mute uppercase"
              activeProps={{ className: "!text-signal" }}
            >
              <Icon width={22} height={22} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </RewardsProvider>
  );
}

function SoundToggle() {
  const [on, setOn] = useState(isSoundOn);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label="Sound effects"
      title={on ? "Sound on" : "Sound off"}
      onClick={() => {
        setSoundOn(!on);
        setOn(!on);
      }}
      className="rounded-md border border-line p-2 text-mute hover:text-ink"
    >
      {on ? <IconSoundOn /> : <IconSoundOff />}
    </button>
  );
}

/**
 * IGDB asks for a credit players can see, always in the same place, so it's on every page. It's
 * kept quiet: small, dim and at the very bottom, where people look for credits.
 */
function Footer() {
  const health = useHealth();
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-28 text-center text-[0.6875rem] text-mute/80 md:px-6 md:pb-6">
      {health.data?.catalog === "igdb" ? (
        <p>
          <Link
            to="/privacy"
            className="underline decoration-mute/30 underline-offset-2 hover:text-ink hover:decoration-current"
          >
            Privacy
          </Link>
          {" · "}
          Game data from{" "}
          <a
            href="https://www.igdb.com"
            className="underline decoration-mute/30 underline-offset-2 hover:text-ink hover:decoration-current"
            rel="noreferrer"
            target="_blank"
          >
            IGDB.com
          </a>
          .
        </p>
      ) : (
        <p>
          <Link
            to="/privacy"
            className="underline decoration-mute/30 underline-offset-2 hover:text-ink hover:decoration-current"
          >
            Privacy
          </Link>
          {" · "}
          Running on the built-in sample catalog. Add IGDB keys to search every game.
        </p>
      )}
    </footer>
  );
}
