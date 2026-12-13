import { motion } from "motion/react";
import { useEffect } from "react";
import { ProgressBar } from "../components/badges";
import { IconClose } from "../components/icons";
import { formatXp } from "../lib/format";
import { sfx } from "../lib/sound";
import type { Celebration } from "./RewardsProvider";

const SHOW_FOR_MS = 3800;

/** A quick reward for everyday debriefs: the XP and the bar, without stopping play. */
export function RewardToast({
  celebration,
  onDismiss,
}: {
  celebration: Celebration & { id: number };
  onDismiss: (id: number) => void;
}) {
  const { rewards, id } = celebration;

  useEffect(() => {
    const sound = window.setTimeout(rewards.xpGained > 0 ? sfx.award : sfx.tick, 0);
    const hide = window.setTimeout(() => onDismiss(id), SHOW_FOR_MS);
    return () => {
      window.clearTimeout(sound);
      window.clearTimeout(hide);
    };
  }, [id, onDismiss, rewards.xpGained]);

  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="hud-panel fixed inset-x-0 bottom-24 z-40 mx-auto w-[min(92vw,26rem)] border-signal/30 px-4 py-3 shadow-2xl md:bottom-8"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="hud-label truncate text-signal">{celebration.gameName}</p>
          <p className="font-display text-lg font-bold uppercase">{celebration.title}</p>
        </div>
        <div className="flex items-center gap-2">
          {rewards.xpGained > 0 && (
            <span className="font-display text-2xl font-bold text-xp tabular-nums">
              +{formatXp(rewards.xpGained)}
            </span>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => onDismiss(id)}
            className="rounded p-1 text-mute hover:text-ink"
          >
            <IconClose width={16} height={16} />
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm text-mute">
        {rewards.awards.length > 0
          ? rewards.awards.map((award) => award.label).join(" · ")
          : "Saved. XP pays for new progress, and one debrief a day per game."}
      </p>
      <div className="mt-2">
        <ProgressBar
          value={rewards.after.progress * 100}
          tone="xp"
          label={`Level ${rewards.after.level} progress`}
        />
      </div>
    </motion.div>
  );
}
