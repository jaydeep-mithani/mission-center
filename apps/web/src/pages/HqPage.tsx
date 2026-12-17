import type { MissionDto, MissionStatus } from "@mission-complete/core";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CollapsiblePanel } from "../components/Collapsible";
import { DebriefSheet, type DebriefTarget } from "../components/DebriefSheet";
import { GameCover } from "../components/GameCover";
import { HoloCard } from "../components/HoloCard";
import { RankInsignia } from "../components/insignia";
import { IntelDrop } from "../components/IntelDrop";
import { MissionCard } from "../components/MissionCard";
import { NextAchievements } from "../components/NextAchievements";
import { GuestNotice } from "../components/SignIn";
import { Button, ErrorNotice, Panel, SectionTitle, Skeleton, buttonClass } from "../components/ui";
import { XpBar } from "../components/XpBar";
import { firstName, formatXp, timeAgo } from "../lib/format";
import { useMissions, useProfile, useSession } from "../lib/queries";
import { suggestNextMission } from "../lib/suggest";
import { nextSummary, xpSummary } from "../lib/summaries";
import type { HangarTab } from "./HangarPage";

export function HqPage() {
  const session = useSession();
  const profile = useProfile();
  const missions = useMissions();
  const [debrief, setDebrief] = useState<DebriefTarget | null>(null);

  if (profile.isPending || missions.isPending) return <HqSkeleton />;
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

  const { level, callsign, next, recentXp } = profile.data;
  const list = missions.data.missions;
  const active = list.filter((mission) => mission.status === "active");
  const asOf = new Date(missions.dataUpdatedAt);
  const suggestion = suggestNextMission(list, asOf);
  const openDebrief = (mission: MissionDto, preset?: MissionStatus) =>
    setDebrief({ mission, preset, openedAt: new Date() });

  return (
    <div className="space-y-6">
      <h1 className="sr-only">HQ</h1>
      <Panel className="border-signal/20">
        <div className="flex flex-wrap items-center gap-5">
          <RankInsignia rankId={level.rank.id} className="h-20 w-20 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="hud-label">
              {level.rank.title} · Level {level.level}
            </p>
            <p className="font-display text-3xl font-bold">
              {list.length === 0 ? "Welcome" : "Welcome back"}, {firstName(callsign)}
            </p>
            <p className="text-sm text-mute">
              {formatXp(level.xp)} XP
              {level.nextRank && ` · ${level.nextRank.title} at level ${level.nextRank.minLevel}`}
            </p>
          </div>
        </div>
        <div className="mt-5">
          <XpBar level={level} />
        </div>
      </Panel>

      {session.data?.user.isAnonymous && list.length > 0 && <GuestNotice />}

      {list.length === 0 ? (
        <Briefing />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <section>
              <SectionTitle
                aside={
                  active.length > 0 && (
                    <Link
                      to="/hangar"
                      search={{ tab: "active" }}
                      className="text-sm text-signal hover:underline"
                    >
                      All missions
                    </Link>
                  )
                }
              >
                In the field
              </SectionTitle>
              {active.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">
                  {active.slice(0, 6).map((mission) => (
                    <MissionCard key={mission.id} mission={mission} onDebrief={openDebrief} />
                  ))}
                </div>
              ) : (
                <EmptyField missions={list} />
              )}
            </section>

            {suggestion && (
              <section>
                <SectionTitle>Recommended next mission</SectionTitle>
                <div className="hud-panel flex gap-5 p-4">
                  <HoloCard className="w-24 shrink-0 self-start sm:w-28">
                    <GameCover
                      name={suggestion.mission.game.name}
                      coverUrl={suggestion.mission.game.coverUrl}
                      bare
                      className="w-full"
                    />
                  </HoloCard>
                  <div className="flex min-w-0 flex-1 flex-col justify-center">
                    <p className="font-display text-lg font-semibold">
                      {suggestion.mission.game.name}
                    </p>
                    <p className="text-sm text-mute">{suggestion.reason}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Button tone="xp" onClick={() => openDebrief(suggestion.mission, "active")}>
                        Start mission
                      </Button>
                      <span className="text-sm text-xp">
                        +{suggestion.bonus} XP · {suggestion.bonusLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>

          <div className="space-y-6">
            <CollapsiblePanel
              title="Next achievements"
              summary={nextSummary(next)}
              aside={
                <Link
                  to="/record"
                  search={{ view: "achievements" }}
                  className="text-sm text-signal hover:underline"
                >
                  All
                </Link>
              }
            >
              <NextAchievements achievements={next} />
            </CollapsiblePanel>
            <IntelDrop missions={list} asOf={asOf} onOpen={(mission) => openDebrief(mission)} />
            <CollapsiblePanel
              title="Recent XP"
              summary={xpSummary(recentXp, asOf)}
              aside={
                recentXp.length > 0 && (
                  <Link
                    to="/record"
                    search={{ view: "log" }}
                    className="text-sm text-signal hover:underline"
                  >
                    All
                  </Link>
                )
              }
            >
              {recentXp.length === 0 && (
                <p className="text-sm text-mute">No XP yet. Your first mission is waiting.</p>
              )}
              <ul className="space-y-2 text-sm">
                {recentXp.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3">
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
            </CollapsiblePanel>
          </div>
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

/** Where to go when nothing is being played: the games waiting in the hangar, or a new one. */
function EmptyField({ missions }: { missions: MissionDto[] }) {
  const has = (test: (mission: MissionDto) => boolean) => missions.some(test);
  const options: { tab: HangarTab; when: boolean; text: string }[] = [
    {
      tab: "backlog",
      when: has((mission) => mission.status === "backlog"),
      text: "Start one of your briefed games, or acquire a new mission.",
    },
    {
      tab: "shelved",
      when: has((mission) => mission.status === "shelved"),
      text: "Pick a shelved game back up, or acquire a new mission.",
    },
    {
      tab: "wishlist",
      when: has((mission) => mission.status === "wishlist"),
      text: "Got one of your targets? Mark it in your hangar, or acquire a new mission.",
    },
  ];
  const { tab, text } = options.find((option) => option.when) ?? {
    tab: "accomplished",
    text: "Everything you own is finished. Time to acquire a new mission.",
  };
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center">
      <p className="font-display font-semibold">Nothing in the field</p>
      <p className="mt-1 text-sm text-mute">{text}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link to="/hangar" search={{ tab }} className={buttonClass("ghost")}>
          Open hangar
        </Link>
        <Link to="/acquire" className={buttonClass("xp")}>
          Acquire
        </Link>
      </div>
    </div>
  );
}

/** The first thing a new player sees: how the loop works, and where to start. */
function Briefing() {
  const steps = [
    ["Acquire", "Add the games you own, and the ones you're after, on any platform."],
    ["Play", "Go play. That's the mission."],
    ["Debrief", "Come back and log your progress in seconds. Earn XP, ranks and achievements."],
  ];
  return (
    <Panel>
      <SectionTitle>Mission briefing</SectionTitle>
      <ol className="grid gap-4 sm:grid-cols-3">
        {steps.map(([title, text], index) => (
          <li key={title} className="rounded-lg border border-line bg-raised/50 p-4">
            <p className="font-display text-sm text-signal">0{index + 1}</p>
            <p className="font-display text-lg font-bold uppercase">{title}</p>
            <p className="mt-1 text-sm text-mute">{text}</p>
          </li>
        ))}
      </ol>
      <Link to="/acquire" className={buttonClass("xp", "mt-6 px-5 py-3")}>
        Acquire your first mission
      </Link>
    </Panel>
  );
}

function HqSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-40" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
