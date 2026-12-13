import {
  isFinished,
  PLATFORM_FAMILIES,
  PLATFORM_FAMILY_LABELS,
  type MissionDto,
  type MissionStatus,
  type PlatformFamily,
} from "@mission-complete/core";
import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { DebriefSheet, type DebriefTarget } from "../components/DebriefSheet";
import { IconSearch } from "../components/icons";
import { MissionCard } from "../components/MissionCard";
import { EmptyState, ErrorNotice, Skeleton } from "../components/ui";
import { useMissions } from "../lib/queries";

/**
 * Briefed and Shelved are both games you own and aren't playing. The difference is whether you
 * started: briefed games are still to start, shelved ones were started and put down.
 */
export const HANGAR_TABS = [
  {
    id: "active",
    label: "Active",
    about: "Games you're playing now, endless ones in your rotation included.",
    empty: "No missions in progress. Start one from Briefed.",
  },
  {
    id: "backlog",
    label: "Briefed",
    about: "Games you own but haven't started yet: your backlog, plus pre-orders.",
    empty: "Nothing waiting. Games you own and haven't started land here.",
  },
  {
    id: "accomplished",
    label: "Accomplished",
    about: "Games you finished. Platinum ones are 100% complete.",
    empty: "Finished games land here. Go get one.",
  },
  {
    id: "shelved",
    label: "Shelved",
    about: "Games you started, then put down. Pick one back up whenever you like.",
    empty: "Nothing shelved. Knowing when to stop counts too.",
  },
  {
    id: "wishlist",
    label: "Targets",
    about: "Games you want but don't own yet, released or not.",
    empty: "Games you want go here. Mark one from Acquire.",
  },
  {
    id: "favourites",
    label: "Hall of Fame",
    about: "Your favourites, starred from any game you own.",
    empty: "Tap the star on any game you own to add it here.",
  },
] as const;

export type HangarTab = (typeof HANGAR_TABS)[number]["id"];

/** Mission cards: two across on phones, up to five on wide screens. */
export const CARD_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

export function parseHangarTab(value: unknown): HangarTab {
  return HANGAR_TABS.find((tab) => tab.id === value)?.id ?? "active";
}

function inTab(mission: MissionDto, tab: HangarTab): boolean {
  if (tab === "favourites") return mission.favourite;
  // Platinum games are finished games too.
  if (tab === "accomplished") return isFinished(mission.status);
  return mission.status === tab;
}

export function HangarPage() {
  const { tab } = useSearch({ from: "/hangar" });
  const missions = useMissions();
  const [filter, setFilter] = useState("");
  const [family, setFamily] = useState<PlatformFamily | "all">("all");
  const [debrief, setDebrief] = useState<DebriefTarget | null>(null);
  const tabStripRef = useRef<HTMLElement>(null);

  // On narrow screens the tabs scroll sideways: keep the open one in view.
  useEffect(() => {
    const strip = tabStripRef.current;
    const open = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !open) return;
    const offset = open.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += offset - (strip.clientWidth - open.offsetWidth) / 2;
  }, [tab]);

  const list = missions.data?.missions ?? [];
  const families = PLATFORM_FAMILIES.filter((candidate) =>
    list.some((mission) => mission.platform.family === candidate),
  );
  const needle = filter.trim().toLowerCase();
  const shown = list.filter(
    (mission) =>
      inTab(mission, tab) &&
      (family === "all" || mission.platform.family === family) &&
      (!needle || mission.game.name.toLowerCase().includes(needle)),
  );
  const current = HANGAR_TABS.find((entry) => entry.id === tab) ?? HANGAR_TABS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="hud-label">Your collection</p>
          <h1 className="font-display text-3xl font-bold">Hangar</h1>
        </div>
        <Link
          to="/acquire"
          className="rounded-md bg-xp px-4 py-2 font-display text-sm font-semibold tracking-wider text-night uppercase hover:bg-xp/85"
        >
          Acquire
        </Link>
      </div>

      <nav
        ref={tabStripRef}
        aria-label="Mission status"
        className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]"
      >
        <div className="flex min-w-max gap-1 border-b border-line">
          {HANGAR_TABS.map((entry) => {
            const count = list.filter((mission) => inTab(mission, entry.id)).length;
            return (
              <Link
                key={entry.id}
                to="/hangar"
                search={{ tab: entry.id }}
                className={`-mb-px border-b-2 px-3 py-2.5 font-display text-sm tracking-wider uppercase ${
                  entry.id === tab
                    ? "border-signal text-signal"
                    : "border-transparent text-mute hover:text-ink"
                }`}
                aria-current={entry.id === tab ? "page" : undefined}
              >
                {entry.label}
                <span className="ml-1.5 text-xs tabular-nums opacity-70">{count}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <p className="-mt-2 text-sm text-mute">{current.about}</p>

      {list.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-56 flex-1 sm:max-w-xs">
            <span className="sr-only">Filter by name</span>
            <IconSearch
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute"
              width={16}
              height={16}
            />
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter by name"
              className="w-full rounded-md border border-line bg-panel py-2 pr-3 pl-9 text-sm"
            />
          </label>
          {families.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Platform">
              {(["all", ...families] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={family === value}
                  onClick={() => setFamily(value)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold tracking-wider uppercase ${
                    family === value
                      ? "border-signal bg-signal/10 text-signal"
                      : "border-line text-mute hover:text-ink"
                  }`}
                >
                  {value === "all" ? "All" : PLATFORM_FAMILY_LABELS[value]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {missions.isPending ? (
        <div className={CARD_GRID}>
          {[0, 1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="aspect-[3/5]" />
          ))}
        </div>
      ) : missions.isError ? (
        <ErrorNotice error={missions.error} onRetry={() => void missions.refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState
          title={needle || family !== "all" ? "No matches" : `${current.label}: empty`}
          action={
            list.length === 0 ? (
              <Link to="/acquire" className="text-signal hover:underline">
                Acquire your first mission
              </Link>
            ) : undefined
          }
        >
          {needle || family !== "all" ? "Nothing here matches that filter." : current.empty}
        </EmptyState>
      ) : (
        <div className={CARD_GRID}>
          {shown.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              onDebrief={(target: MissionDto, preset?: MissionStatus) =>
                setDebrief({ mission: target, preset, openedAt: new Date() })
              }
            />
          ))}
        </div>
      )}

      {debrief && (
        <DebriefSheet
          key={`${debrief.mission.id}-${debrief.openedAt.getTime()}`}
          target={debrief}
          onClose={() => setDebrief(null)}
        />
      )}
    </div>
  );
}
