import {
  GENRES,
  MISSION_STATUS_LABELS,
  type ActivityWeekDto,
  type MissionDto,
  type PlayerStats,
} from "@mission-complete/core";
import {
  backlogToClear,
  collectionSplit,
  finishRate,
  genreSplit,
  lifetimePlaytime,
  platformSplit,
  type GameHours,
} from "../lib/dashboard";
import { StatusPill } from "./badges";
import { BarList, ChartCard, ColumnChart, Meter, StatTile, type BarRow } from "./charts";

const whole = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const weekDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
const plural = (count: number, word: string) =>
  `${whole.format(count)} ${word}${count === 1 ? "" : "s"}`;

/** "52 h", or "≈ 30 h" when any of it is worked out from progress. */
function gameHoursLabel(game: GameHours): string {
  return `${game.estimated > 0 ? "≈ " : ""}${whole.format(game.hours)} h`;
}

function gameHoursDetail(game: GameHours): string {
  if (game.estimated === 0) return "Logged by you";
  if (game.logged === 0) return "Worked out from progress";
  return `${whole.format(game.logged)} h logged, about ${whole.format(game.estimated)} h from progress`;
}

/** Charts of the player's collection, playtime and activity, at the top of the Records page. */
export function RecordDashboard({
  missions,
  stats,
  activity,
  asOf,
}: {
  missions: MissionDto[];
  stats: PlayerStats;
  activity: ActivityWeekDto[];
  asOf: Date;
}) {
  const playtime = lifetimePlaytime(missions);
  const split = collectionSplit(missions);
  const total = missions.length;
  const targets = split.find((part) => part.status === "wishlist")?.count ?? 0;
  const rate = finishRate(missions, asOf);
  const backlog = backlogToClear(missions, asOf);
  const platforms = platformSplit(missions);
  const ownedCount = total - targets;
  const genres = genreSplit(missions);
  const thisWeek = activity.at(-1);

  const statusRows: BarRow[] = split.map(({ status, count }) => ({
    key: status,
    label: <StatusPill status={status} />,
    name: MISSION_STATUS_LABELS[status],
    value: count,
    display: whole.format(count),
    detail: `${percent(count, total)}% of your collection`,
  }));

  return (
    <section aria-label="Dashboard" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Lifetime playtime"
          table={{
            columns: ["Game", "Logged hours", "Estimated hours", "Total hours"],
            rows: playtime.games.map((game) => [
              game.name,
              game.logged,
              game.estimated,
              game.hours,
            ]),
          }}
        >
          <p className="text-5xl font-semibold">
            {playtime.estimated > 0 && <span className="text-mute">≈ </span>}
            {whole.format(playtime.total)}
            <span className="ml-2 text-xl font-normal text-mute">hours</span>
          </p>
          <p className="mt-1 text-sm text-mute">
            {playtime.total === 0
              ? "Log hours in a debrief, or move a game's progress, and your playtime adds up here."
              : playtime.logged === 0
                ? "Worked out from your progress, since no hours are logged yet. Log them in a debrief for an exact count."
                : playtime.estimated > 0
                  ? `${whole.format(playtime.logged)} h logged, plus about ${whole.format(playtime.estimated)} h worked out from progress on games without hours.`
                  : `All logged by you, across ${plural(playtime.games.length, "game")}.`}
          </p>
          {playtime.games.length > 0 && (
            <div className="mt-5">
              <p className="hud-label mb-3">Most played</p>
              <BarList
                label="Most played games, in hours"
                rows={playtime.games.slice(0, 6).map((game) => ({
                  key: game.id,
                  label: game.name,
                  name: game.name,
                  value: game.hours,
                  display: gameHoursLabel(game),
                  detail: gameHoursDetail(game),
                }))}
              />
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Collection"
          subtitle={`${plural(total, "game")}: ${whole.format(ownedCount)} owned, ${plural(targets, "target")}`}
          table={{
            columns: ["Status", "Games", "Share"],
            rows: split.map(({ status, count }) => [
              MISSION_STATUS_LABELS[status],
              count,
              `${percent(count, total)}%`,
            ]),
          }}
        >
          <BarList label="Games by status" rows={statusRows} outOf={Math.max(1, total)} />
          <div className="mt-6 border-t border-line pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="hud-label">Finish rate</p>
              <p className="text-2xl font-semibold">{percent(rate.finished, rate.finishable)}%</p>
            </div>
            <Meter
              label="Finish rate"
              value={rate.finished}
              max={rate.finishable}
              className="mt-2"
            />
            <p className="mt-2 text-xs text-mute">
              {rate.finishable === 0
                ? "Finish a game you own and your rate shows here."
                : `${whole.format(rate.finished)} of the ${plural(rate.finishable, "game")} you own and can finish. Endless games and pre-orders don't count.`}
            </p>
          </div>
        </ChartCard>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Backlog to clear"
          value={backlog.games === 0 ? "Clear" : `≈ ${whole.format(backlog.hours)} h`}
          note={
            backlog.games === 0
              ? "No briefed games waiting"
              : `${plural(backlog.games, "briefed game")}${backlog.unknown > 0 ? `, ${whole.format(backlog.unknown)} without a play time` : ""}`
          }
        />
        <StatTile
          label="Best streak"
          value={plural(stats.longestStreak, "day")}
          note="Days in a row with a debrief"
        />
        <StatTile label="Debriefs" value={whole.format(stats.debriefs)} note="Reports filed" />
        <StatTile
          label="Genres finished"
          value={`${stats.genresCovered} of ${GENRES.length}`}
          note="Genres your finished games cover"
        />
      </div>

      <ChartCard
        title="Last 12 weeks"
        subtitle={
          thisWeek
            ? `${whole.format(thisWeek.xp)} XP this week, from ${plural(thisWeek.debriefs, "debrief")}`
            : undefined
        }
        table={{
          columns: ["Week of", "XP", "Debriefs"],
          rows: activity.map((week) => [
            weekDay.format(new Date(`${week.week}T00:00:00Z`)),
            week.xp,
            week.debriefs,
          ]),
        }}
      >
        {activity.every((week) => week.xp === 0) ? (
          <p className="text-sm text-mute">
            No XP in the last 12 weeks yet. File a debrief to start the chart.
          </p>
        ) : (
          <ColumnChart
            label="XP earned each week, for the last 12 weeks"
            columns={activity.map((week, index) => {
              const date = weekDay.format(new Date(`${week.week}T00:00:00Z`));
              const latest = index === activity.length - 1;
              return {
                key: week.week,
                short: date,
                name: latest ? `This week (from ${date})` : `Week of ${date}`,
                value: week.xp,
                display: `${whole.format(week.xp)} XP`,
                detail: plural(week.debriefs, "debrief"),
                // Every third week, counting back from this one, so labels never crowd.
                labelled: (activity.length - 1 - index) % 3 === 0,
              };
            })}
          />
        )}
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Platforms"
          subtitle="Owned games by platform"
          table={{
            columns: ["Platform", "Games", "Share"],
            rows: platforms.map((entry) => [
              entry.label,
              entry.count,
              `${percent(entry.count, ownedCount)}%`,
            ]),
          }}
        >
          {platforms.length === 0 ? (
            <p className="text-sm text-mute">Add a game you own to see your platforms.</p>
          ) : (
            <BarList
              label="Owned games by platform"
              rows={platforms.map((entry) => ({
                key: entry.key,
                label: entry.label,
                name: entry.label,
                value: entry.count,
                display: whole.format(entry.count),
                detail: `${percent(entry.count, ownedCount)}% of your owned games`,
              }))}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Genres"
          subtitle="Owned games by genre. A game can count in more than one."
          table={{
            columns: ["Genre", "Games"],
            rows: genres.map((entry) => [entry.label, entry.count]),
          }}
        >
          {genres.length === 0 ? (
            <p className="text-sm text-mute">Add a game you own to see your genres.</p>
          ) : (
            <BarList
              label="Owned games by genre"
              rows={genres.slice(0, 6).map((entry) => ({
                key: entry.key,
                label: entry.label,
                name: entry.label,
                value: entry.count,
                display: whole.format(entry.count),
              }))}
            />
          )}
        </ChartCard>
      </div>
    </section>
  );
}
