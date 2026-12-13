import { ACHIEVEMENT_CATEGORIES, type NextAchievement } from "@mission-complete/core";
import { ProgressBar } from "./badges";
import { AchievementBadge } from "./insignia";

const CATEGORY_NAMES = new Map(
  ACHIEVEMENT_CATEGORIES.map((category) => [category.id, category.name]),
);

/** The achievements the player is closest to, one per category: always an answer to "what's next?". */
export function NextAchievements({ achievements }: { achievements: NextAchievement[] }) {
  if (achievements.length === 0) {
    return <p className="text-sm text-mute">Every achievement earned. Legendary.</p>;
  }
  return (
    <ul className="space-y-4">
      {achievements.map((achievement) => (
        <li key={achievement.id} className="flex gap-3">
          <AchievementBadge tier={achievement.tier} earned={false} className="h-11 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[0.68rem] font-semibold tracking-wider text-medal uppercase">
              {CATEGORY_NAMES.get(achievement.category)}
            </p>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display font-semibold">{achievement.name}</span>
              <span className="shrink-0 font-display text-sm text-xp">+{achievement.xp} XP</span>
            </div>
            <p className="text-sm text-mute">{achievement.description}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <ProgressBar
                value={(achievement.current / achievement.target) * 100}
                tone="medal"
                label={`${achievement.name}: ${achievement.current} of ${achievement.target}`}
              />
              <span className="text-xs text-mute tabular-nums">
                {achievement.current}/{achievement.target}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
