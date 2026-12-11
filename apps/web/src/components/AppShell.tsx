import { Link, Outlet } from "@tanstack/react-router";
import { useState, type ComponentType, type SVGProps } from "react";
import { isSignedOut } from "../lib/api";
import { useHealth, useProfile } from "../lib/queries";
import { isSoundOn, setSoundOn } from "../lib/sound";
import { RewardsProvider } from "../rewards/RewardsProvider";
import { ProgressBar } from "./badges";
import {
  IconCrosshair,
  IconHangar,
  IconMedal,
  IconRadar,
  IconSoundOff,
  IconSoundOn,
} from "./icons";
import { RankInsignia } from "./insignia";

type Destination = "/" | "/hangar" | "/acquire" | "/record";

const NAV: { to: Destination; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { to: "/", label: "HQ", icon: IconRadar },
  { to: "/hangar", label: "Hangar", icon: IconHangar },
  { to: "/acquire", label: "Acquire", icon: IconCrosshair },
  { to: "/record", label: "Record", icon: IconMedal },
];

export function AppShell() {
  const profile = useProfile();

  return (
    <RewardsProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-night"
      >
        Skip to content
      </a>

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
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-10 md:px-6 md:pb-12">
        {isSignedOut(profile.error) ? <SignedOut /> : <Outlet />}
      </main>

      <Footer />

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

function Footer() {
  const health = useHealth();
  return (
    <footer className="mx-auto max-w-6xl px-4 pb-28 text-xs text-mute md:px-6 md:pb-8">
      {health.data?.catalog === "igdb" ? (
        <p>
          Game data from{" "}
          <a
            href="https://www.igdb.com"
            className="underline hover:text-ink"
            rel="noreferrer"
            target="_blank"
          >
            IGDB.com
          </a>
          .
        </p>
      ) : (
        <p>Running on the built-in sample catalog. Add IGDB keys to search every game.</p>
      )}
    </footer>
  );
}

function SignedOut() {
  return (
    <div className="hud-panel mx-auto mt-10 max-w-lg p-8 text-center">
      <p className="hud-label text-signal">Access restricted</p>
      <h1 className="mt-2 font-display text-2xl font-bold">Sign-in is on its way</h1>
      <p className="mt-3 text-mute">
        Accounts arrive in the next release. Until then you can run Mission Complete on your own
        machine: see the README on GitHub.
      </p>
      <a
        href="https://github.com/jaydeep-mithani/mission-complete"
        className="mt-6 inline-block rounded-md bg-signal px-4 py-2 font-display font-semibold tracking-wider text-night uppercase"
      >
        View on GitHub
      </a>
    </div>
  );
}
