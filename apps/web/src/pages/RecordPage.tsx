import { MEDALS, RANKS, medalProgress } from "@mission-complete/core";
import { ProgressBar } from "../components/badges";
import { MedalBadge, RankInsignia } from "../components/insignia";
import { ErrorNotice, Panel, SectionTitle, Skeleton } from "../components/ui";
import { XpBar } from "../components/XpBar";
import { formatXp, timeAgo } from "../lib/format";
import { useProfile } from "../lib/queries";

export function RecordPage() {
  const profile = useProfile();

  if (profile.isPending) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-48" />
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (profile.isError) {
    return <ErrorNotice error={profile.error} onRetry={() => void profile.refetch()} />;
  }

  const { callsign, level, stats, medals, recentXp } = profile.data;
  const asOf = new Date(profile.dataUpdatedAt);
  const unlocked = new Map(medals.map((medal) => [medal.id, medal.unlockedAt]));
  const statTiles = [
    ["Missions", stats.missions],
    ["Owned", stats.owned],
    ["Targets", stats.targets],
    ["Started", stats.started],
    ["Accomplished", stats.accomplished],
    ["Mastered", stats.mastered],
    ["Platforms", stats.platformFamilies],
    ["Debriefs", stats.debriefs],
  ] as const;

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

      <section aria-label="Stats" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statTiles.map(([label, value]) => (
          <div key={label} className="hud-panel px-4 py-3">
            <p className="hud-label">{label}</p>
            <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </section>

      <Panel>
        <SectionTitle
          aside={
            <span className="text-sm text-mute">
              {medals.length} of {MEDALS.length}
            </span>
          }
        >
          Medals
        </SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MEDALS.map((medal) => {
            const unlockedAt = unlocked.get(medal.id);
            const progress = medalProgress(medal, stats);
            return (
              <li
                key={medal.id}
                className={`flex gap-3 rounded-lg border p-3 ${unlockedAt ? "border-medal/40 bg-medal/5" : "border-line"}`}
              >
                <MedalBadge
                  tier={medal.tier}
                  earned={Boolean(unlockedAt)}
                  className="h-14 w-12 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`font-display font-semibold ${unlockedAt ? "" : "text-mute"}`}>
                      {medal.name}
                    </p>
                    <span className="text-xs text-xp">+{medal.xp} XP</span>
                  </div>
                  <p className="text-sm text-mute">{medal.description}</p>
                  {unlockedAt ? (
                    <p className="mt-1 text-xs text-medal">Earned {timeAgo(unlockedAt, asOf)}</p>
                  ) : (
                    <div className="mt-1.5 flex items-center gap-2">
                      <ProgressBar
                        value={(progress.current / progress.target) * 100}
                        tone="medal"
                        label={`${medal.name}: ${progress.current} of ${progress.target}`}
                      />
                      <span className="text-xs text-mute tabular-nums">
                        {progress.current}/{progress.target}
                      </span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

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
    </div>
  );
}
