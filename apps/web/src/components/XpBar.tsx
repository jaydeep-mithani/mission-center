import type { LevelInfo } from "@mission-complete/core";
import { formatXp } from "../lib/format";
import { ProgressBar } from "./badges";

/** Progress through the current level. */
export function XpBar({ level, detailed = true }: { level: LevelInfo; detailed?: boolean }) {
  const earned = level.xp - level.levelStartXp;
  const needed = level.nextLevelXp - level.levelStartXp;
  return (
    <div>
      <ProgressBar
        value={level.progress * 100}
        tone="xp"
        label={`Level ${level.level}: ${formatXp(earned)} of ${formatXp(needed)} XP`}
        className={detailed ? "h-2.5" : "h-1.5"}
      />
      {detailed && (
        <p className="mt-1.5 flex justify-between gap-3 text-xs text-mute">
          <span className="tabular-nums">
            {formatXp(earned)} / {formatXp(needed)} XP
          </span>
          <span>
            {formatXp(level.nextLevelXp - level.xp)} XP to level {level.level + 1}
          </span>
        </p>
      )}
    </div>
  );
}
