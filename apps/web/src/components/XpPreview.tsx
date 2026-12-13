import { totalXp, type XpAward } from "@mission-complete/core";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { formatXp } from "../lib/format";

/** What an action will pay, worked out live with the same rules the API uses. */
export function XpPreview({ awards, empty }: { awards: XpAward[]; empty: ReactNode }) {
  const total = totalXp(awards);
  return (
    <div className="rounded-lg border border-xp/25 bg-xp/5 px-4 py-3" aria-live="polite">
      <div className="flex items-center justify-between">
        <span className="hud-label text-xp/80">This pays</span>
        <span className="font-display text-2xl font-bold text-xp tabular-nums">
          +{formatXp(total)} XP
        </span>
      </div>
      {awards.length === 0 ? (
        <p className="mt-1 text-sm text-mute">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          <AnimatePresence initial={false}>
            {awards.map((award) => (
              <motion.li
                key={`${award.kind}:${award.label}`}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex justify-between gap-3"
              >
                <span className="text-mute">{award.label}</span>
                <span className="font-display text-xp tabular-nums">+{award.amount}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <p className="mt-2 text-xs text-mute">Achievements are checked when you file.</p>
    </div>
  );
}
