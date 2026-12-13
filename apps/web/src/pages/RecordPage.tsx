import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS,
  RANKS,
  achievementProgress,
  type Achievement,
  type PlayerStats,
} from "@mission-complete/core";
import { Link, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ProgressBar } from "../components/badges";
import { Chevron, openWhenWide, Reveal } from "../components/Collapsible";
import { AchievementBadge, RankInsignia } from "../components/insignia";
import { RecordDashboard } from "../components/RecordDashboard";
import { ErrorNotice, Panel, SectionTitle, Skeleton } from "../components/ui";
import { XpBar } from "../components/XpBar";
import { formatXp, timeAgo } from "../lib/format";
import { useMissions, useProfile } from "../lib/queries";

/** The record's sections, one at a time below the service record, so none is far away. */
const RECORD_VIEWS = [
  { id: "stats", label: "Stats" },
  { id: "achievements", label: "Achievements" },
  { id: "log", label: "XP log" },
] as const;

export type RecordView = (typeof RECORD_VIEWS)[number]["id"];

/** The section in the address, or nothing for the first one, so plain /record stays plain. */
export function parseRecordView(value: unknown): Exclude<RecordView, "stats"> | undefined {
  if (value === "achievements" || value === "log") return value;
  return undefined;
}

export function RecordPage() {
  const profile = useProfile();
  const missions = useMissions();
  const { view = "stats" } = useSearch({ from: "/record" });
  const sectionsRef = useRef<HTMLDivElement>(null);

  if (profile.isPending || missions.isPending) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-48" />
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (profile.isError || missions.isError) {
    return (
      <ErrorNotice
        error={profile.error ?? missions.error}
        onRetry={() => {
          void profile.refetch();
          void missions.refetch();
        }}
      />
    );
  }

  const { callsign, level, stats, achievements, recentXp, activity } = profile.data;
  const asOf = new Date(profile.dataUpdatedAt);
  const unlocked = new Map(
    achievements.map((achievement) => [achievement.id, achievement.unlockedAt]),
  );

  return (
    <div className="space-y-6">
      <Panel className="border-signal/20">
        <div className="flex flex-wrap items-center gap-6">
          <RankInsignia rankId={level.rank.id} className="h-24 w-24 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="hud-label">Service record</p>
            <h1 className="font-display text-3xl font-bold">{callsign}</h1>
            <p className="text-mute">
              {level.rank.title} · Level {level.level} · {formatXp(level.xp)} XP
            </p>
          </div>
        </div>
        <div className="mt-5">
          <XpBar level={level} />
        </div>
        <ol
          className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9"
          aria-label="Ranks"
        >
          {RANKS.map((rank) => {
            const reached = level.level >= rank.minLevel;
            return (
              <li
                key={rank.id}
                aria-current={rank.id === level.rank.id ? "step" : undefined}
                className={`flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-center ${
                  rank.id === level.rank.id ? "border-signal bg-signal/10" : "border-line"
                } ${reached ? "" : "opacity-40"}`}
              >
                <RankInsignia rankId={rank.id} className="h-8 w-8" />
                <span className="font-display text-[0.7rem] font-semibold tracking-wider uppercase">
                  {rank.title}
                </span>
                <span className="text-[0.65rem] text-mute">Lv {rank.minLevel}</span>
              </li>
            );
          })}
        </ol>
      </Panel>

      <div ref={sectionsRef}>
        <nav
          aria-label="Record sections"
          className="sticky top-16 z-20 -mx-4 mb-6 border-b border-line bg-night/90 px-4 backdrop-blur md:-mx-6 md:px-6"
        >
          <ul className="flex gap-1">
            {RECORD_VIEWS.map((entry) => {
              const current = entry.id === view;
              return (
                <li key={entry.id}>
                  <Link
                    to="/record"
                    search={entry.id === "stats" ? {} : { view: entry.id }}
                    resetScroll={false}
                    // Exact, or Stats, with no section in the address, would match them all.
                    activeOptions={{ exact: true }}
                    onClick={() => keepPlace(sectionsRef.current)}
                    aria-current={current ? "page" : undefined}
                    className={`-mb-px flex items-baseline gap-1.5 border-b-2 px-3 py-3 font-display text-sm tracking-wider whitespace-nowrap uppercase ${
                      current
                        ? "border-signal text-signal"
                        : "border-transparent text-mute hover:text-ink"
                    }`}
                  >
                    {entry.label}
                    {entry.id === "achievements" && (
                      <span className="text-xs tracking-normal text-mute normal-case tabular-nums">
                        {unlocked.size}/{ACHIEVEMENTS.length}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {view === "stats" && (
          <RecordDashboard
            missions={missions.data.missions}
            stats={stats}
            activity={activity}
            asOf={asOf}
          />
        )}
        {view === "achievements" && <Achievements stats={stats} unlocked={unlocked} asOf={asOf} />}
        {view === "log" && (
          <Panel>
            <SectionTitle>XP log</SectionTitle>
            {recentXp.length === 0 ? (
              <p className="text-sm text-mute">No XP yet. Your first mission is waiting.</p>
            ) : (
              <ul className="divide-y divide-line/60 text-sm">
                {recentXp.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">{entry.label}</span>
                      <span className="text-xs text-mute">
                        {entry.gameName ? `${entry.gameName} · ` : ""}
                        {timeAgo(entry.createdAt, asOf)}
                      </span>
                    </span>
                    <span className="font-display text-xp tabular-nums">+{entry.amount}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

/**
 * Switching sections while scrolled down keeps the tabs where they are and starts the new
 * section just below them, instead of somewhere in its middle.
 */
function keepPlace(sections: HTMLElement | null) {
  if (!sections) return;
  const header = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
  const top = sections.getBoundingClientRect().top + window.scrollY - header;
  if (window.scrollY > top) window.scrollTo({ top });
}

/**
 * Achievements by category. Each category folds to its name and count, folded on phones so
 * all of them fit on a screen or two.
 */
function Achievements({
  stats,
  unlocked,
  asOf,
}: {
  stats: PlayerStats;
  unlocked: ReadonlyMap<string, string>;
  asOf: Date;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(openWhenWide() ? ACHIEVEMENT_CATEGORIES.map((category) => category.id) : []),
  );
  const allOpen = open.size === ACHIEVEMENT_CATEGORIES.length;
  const toggle = (id: string) =>
    setOpen((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Panel>
      <SectionTitle
        aside={
          <button
            type="button"
            onClick={() =>
              setOpen(new Set(allOpen ? [] : ACHIEVEMENT_CATEGORIES.map((category) => category.id)))
            }
            className="text-sm text-signal hover:underline"
          >
            {allOpen ? "Fold all" : "Show all"}
          </button>
        }
      >
        Achievements
      </SectionTitle>
      <div className="divide-y divide-line/60">
        {ACHIEVEMENT_CATEGORIES.map((category) => {
          const inCategory = ACHIEVEMENTS.filter(
            (achievement) => achievement.category === category.id,
          );
          const earned = inCategory.filter((achievement) => unlocked.has(achievement.id)).length;
          const isOpen = open.has(category.id);
          const regionId = `category-${category.id}`;
          return (
            <section key={category.id} aria-label={category.name}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={regionId}
                  onClick={() => toggle(category.id)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-display text-lg font-semibold tracking-wide uppercase">
                        {category.name}
                      </span>
                      <span className="shrink-0 text-sm text-mute tabular-nums">
                        {earned}/{inCategory.length}
                      </span>
                    </span>
                    <span className="block text-sm text-mute">{category.description}</span>
                    <span aria-hidden="true" className="mt-2 block h-1 rounded-full bg-white/5">
                      <span
                        className="block h-full rounded-full bg-medal"
                        style={{ width: `${(earned / inCategory.length) * 100}%` }}
                      />
                    </span>
                  </span>
                  <Chevron open={isOpen} />
                </button>
              </h3>
              <Reveal id={regionId} open={isOpen} className="pt-1 pb-4">
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {inCategory.map((achievement) => (
                    <AchievementItem
                      key={achievement.id}
                      achievement={achievement}
                      stats={stats}
                      unlockedAt={unlocked.get(achievement.id)}
                      asOf={asOf}
                    />
                  ))}
                </ul>
              </Reveal>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}

function AchievementItem({
  achievement,
  stats,
  unlockedAt,
  asOf,
}: {
  achievement: Achievement;
  stats: PlayerStats;
  unlockedAt: string | undefined;
  asOf: Date;
}) {
  const progress = achievementProgress(achievement, stats);
  return (
    <li
      className={`flex gap-3 rounded-lg border p-3 ${unlockedAt ? "border-medal/40 bg-medal/5" : "border-line"}`}
    >
      <AchievementBadge
        tier={achievement.tier}
        earned={Boolean(unlockedAt)}
        className="h-14 w-12 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`font-display font-semibold ${unlockedAt ? "" : "text-mute"}`}>
            {achievement.name}
          </p>
          <span className="shrink-0 text-xs text-xp">+{achievement.xp} XP</span>
        </div>
        <p className="text-sm text-mute">{achievement.description}</p>
        {unlockedAt ? (
          <p className="mt-1 text-xs text-medal">Earned {timeAgo(unlockedAt, asOf)}</p>
        ) : (
          <div className="mt-1.5 flex items-center gap-2">
            <ProgressBar
              value={(progress.current / progress.target) * 100}
              tone="medal"
              label={`${achievement.name}: ${progress.current} of ${progress.target}`}
            />
            <span className="text-xs text-mute tabular-nums">
              {progress.current}/{progress.target}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}
