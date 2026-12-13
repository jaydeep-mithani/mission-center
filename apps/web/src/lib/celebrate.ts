import type {
  AchievementDto,
  LevelInfo,
  RewardsDto,
  XpAward,
  XpEventKind,
} from "@mission-complete/core";

/** Rewards worth stopping the player for. Everything else gets a quick toast. */
const BIG_KINDS: ReadonlySet<XpEventKind> = new Set([
  "accomplished",
  "platinum",
  "cold_case",
  "target_acquired",
  "ribbon",
]);

export function isBigMoment(rewards: RewardsDto): boolean {
  return (
    rewards.achievements.length > 0 ||
    rewards.after.level > rewards.before.level ||
    rewards.awards.some((award) => BIG_KINDS.has(award.kind))
  );
}

const TITLES: readonly (readonly [XpEventKind, string])[] = [
  ["platinum", "Platinum"],
  ["accomplished", "Mission complete"],
  ["service_history", "Service history logged"],
  ["target_acquired", "Target acquired"],
  ["mission_acquired", "Mission acquired"],
  ["target_marked", "Target marked"],
  ["tactical_retreat", "Tactical retreat"],
  ["ribbon", "Service ribbon"],
  ["mission_started", "Mission started"],
];

export function celebrationTitle(rewards: RewardsDto): string {
  const kinds = new Set(rewards.awards.map((award) => award.kind));
  return TITLES.find(([kind]) => kinds.has(kind))?.[1] ?? "Debrief filed";
}

export interface BarKeyframes {
  /** Fill of the XP bar, from 0 to 1, at each keyframe. */
  scales: number[];
  /** When each keyframe happens, from 0 to 1. */
  times: number[];
  /** When the bar tops out for each level gained, from 0 to 1. */
  levelUps: number[];
}

/** The XP bar fills to the top for every level gained, empties, then fills to the new progress. */
export function xpBarKeyframes(before: LevelInfo, after: LevelInfo): BarKeyframes {
  const levels = Math.max(0, after.level - before.level);
  if (levels === 0)
    return { scales: [before.progress, after.progress], times: [0, 1], levelUps: [] };

  const scales = [before.progress];
  const times = [0];
  const levelUps: number[] = [];
  const segment = 1 / (levels + 1);
  for (let level = 1; level <= levels; level += 1) {
    const top = segment * level;
    scales.push(1, 0);
    times.push(top, top + 0.001);
    levelUps.push(top);
  }
  scales.push(after.progress);
  times.push(1);
  return { scales, times, levelUps };
}

export interface RewardTimeline {
  lines: { award: XpAward; delay: number }[];
  bar: { delay: number; duration: number; keyframes: BarKeyframes };
  /** When the bar tops out for each level gained, in seconds. */
  levelUps: number[];
  /** When the final level lands, in seconds, or null without a level-up. */
  levelUp: number | null;
  achievements: { achievement: AchievementDto; delay: number }[];
  /** When everything has been shown, in seconds. */
  end: number;
}

/** The reward reveal, in seconds: award lines one by one, then the XP bar, then achievements. */
export function rewardTimeline(rewards: RewardsDto): RewardTimeline {
  const lines = rewards.awards.map((award, index) => ({ award, delay: 0.35 + index * 0.22 }));
  const barDelay = 0.45 + rewards.awards.length * 0.22;
  const levels = Math.max(0, rewards.after.level - rewards.before.level);
  const duration = Math.min(2.4, 0.9 + levels * 0.5);
  const keyframes = xpBarKeyframes(rewards.before, rewards.after);
  const levelUps = keyframes.levelUps.map((at) => barDelay + duration * at);
  const levelUp = levelUps.at(-1) ?? null;
  const start = barDelay + duration + (levelUp === null ? 0.3 : 0.9);
  const achievements = rewards.achievements.map((achievement, index) => ({
    achievement,
    delay: start + index * 0.4,
  }));
  return {
    lines,
    bar: { delay: barDelay, duration, keyframes },
    levelUps,
    levelUp,
    achievements,
    end:
      achievements.length > 0 ? start + achievements.length * 0.4 + 0.2 : barDelay + duration + 0.2,
  };
}
