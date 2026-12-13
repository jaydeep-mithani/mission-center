import { rankForLevel } from "@mission-complete/core";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AchievementBadge, RankInsignia } from "../components/insignia";
import { formatXp } from "../lib/format";
import { rewardTimeline } from "../lib/celebrate";
import { sfx } from "../lib/sound";
import { Confetti } from "./Confetti";
import type { Celebration } from "./RewardsProvider";

/**
 * The full reward reveal for big moments: each award ticks in, the XP counts up, the bar fills
 * (and tops out on a level-up), achievements flip in, and the next one to aim for is waiting at
 * the end.
 */
export function RewardOverlay({
  celebration,
  onDismiss,
}: {
  celebration: Celebration & { id: number };
  onDismiss: (id: number) => void;
}) {
  const { rewards } = celebration;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const levelUpRef = useRef<HTMLDivElement>(null);
  const achievementRefs = useRef<(HTMLDivElement | null)[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const reduceMotion = useReducedMotion() ?? false;
  const timeline = useMemo(() => rewardTimeline(rewards), [rewards]);
  const promoted = rewards.after.rank.id !== rewards.before.rank.id;
  const next = rewards.next[0];
  // The level shown above the bar, which steps up each time the bar tops out.
  const [shownLevel, setShownLevel] = useState(rewards.before.level);

  const xp = useMotionValue(0);
  const xpLabel = useTransform(xp, (value) => `+${formatXp(Math.round(value))}`);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const counter = animate(xp, rewards.xpGained, {
      delay: reduceMotion ? 0 : timeline.bar.delay,
      duration: reduceMotion ? 0 : timeline.bar.duration,
      ease: "easeOut",
    });
    // Sounds, a buzz on phones, and scrolling on short screens, timed to the animation.
    // Timers, so a cancelled render stays quiet.
    const at = (seconds: number, effect: () => void) =>
      window.setTimeout(effect, reduceMotion ? 0 : seconds * 1000);
    const reveal = (element: HTMLElement | null | undefined) =>
      element?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    const timers = [
      ...timeline.lines.map((line) => at(line.delay, sfx.tick)),
      ...timeline.levelUps.map((time, index) =>
        at(time, () => setShownLevel(rewards.before.level + index + 1)),
      ),
      ...(timeline.levelUp === null
        ? []
        : [
            at(timeline.levelUp, () => {
              sfx.levelUp();
              reveal(levelUpRef.current);
            }),
          ]),
      ...timeline.achievements.map((entry, index) =>
        at(entry.delay, () => {
          sfx.achievement();
          reveal(achievementRefs.current[index]);
        }),
      ),
      at(timeline.levelUp ?? timeline.bar.delay, () => {
        if ("vibrate" in navigator) navigator.vibrate([20, 40, 30]);
      }),
      at(timeline.end, () => reveal(endRef.current)),
    ];
    return () => {
      counter.stop();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [xp, rewards.xpGained, rewards.before.level, timeline, reduceMotion]);

  const close = () => onDismiss(celebration.id);
  const appear = (delay: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, duration: 0.3 },
  });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="reward-dialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="relative">
        <Confetti delay={timeline.levelUp ?? timeline.bar.delay + timeline.bar.duration * 0.8} />
        {/* Scrolls on short screens, so Continue can always be reached. */}
        <div className="max-h-[94dvh] overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="hud-panel relative overflow-hidden border-signal/30 bg-panel/95 px-6 pt-7 pb-6"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal to-transparent"
            />

            <p className="hud-label text-signal">{celebration.gameName}</p>
            {/* Focus starts at the title, so a short screen isn't scrolled straight to Continue. */}
            <h2
              id={titleId}
              tabIndex={-1}
              autoFocus
              className="mt-1 font-display text-3xl font-bold tracking-wide uppercase outline-none"
            >
              {celebration.title}
            </h2>

            <ul className="mt-5 space-y-2" aria-label="Rewards">
              {timeline.lines.map(({ award, delay }) => (
                <motion.li
                  key={`${award.kind}:${award.label}`}
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay, duration: 0.25 }}
                  className="flex items-center justify-between gap-4 border-b border-line/60 pb-2 text-sm"
                >
                  <span>{award.label}</span>
                  <span className="font-display font-semibold text-xp tabular-nums">
                    +{formatXp(award.amount)} XP
                  </span>
                </motion.li>
              ))}
            </ul>

            <motion.div {...appear(timeline.bar.delay - 0.1)} className="mt-5">
              <div className="flex items-end justify-between">
                <span className="hud-label">
                  Level {shownLevel} · {rankForLevel(shownLevel).title}
                </span>
                <motion.span className="font-display text-3xl font-bold text-xp tabular-nums">
                  {xpLabel}
                </motion.span>
              </div>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/5">
                <motion.div
                  className="h-full origin-left rounded-full bg-xp shadow-[0_0_16px_rgb(255_200_61/0.7)]"
                  initial={{ scaleX: timeline.bar.keyframes.scales[0] }}
                  animate={{ scaleX: timeline.bar.keyframes.scales }}
                  transition={{
                    delay: timeline.bar.delay,
                    duration: timeline.bar.duration,
                    times: timeline.bar.keyframes.times,
                    ease: "easeOut",
                  }}
                />
              </div>
              <motion.p
                {...appear(timeline.bar.delay + timeline.bar.duration)}
                className="mt-1.5 text-right text-xs text-mute tabular-nums"
              >
                {formatXp(rewards.after.nextLevelXp - rewards.after.xp)} XP to level{" "}
                {rewards.after.level + 1}
              </motion.p>
            </motion.div>

            {timeline.levelUp !== null && (
              <motion.div
                ref={levelUpRef}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: [0.6, 1.08, 1] }}
                transition={{ delay: timeline.levelUp, duration: 0.5 }}
                className="mt-5 flex items-center gap-4 rounded-lg border border-xp/40 bg-xp/10 px-4 py-3"
              >
                {promoted && (
                  <RankInsignia rankId={rewards.after.rank.id} className="h-12 w-12 shrink-0" />
                )}
                <div>
                  <p className="font-display text-xl font-bold tracking-wide text-xp uppercase">
                    {promoted
                      ? `Promoted: ${rewards.after.rank.title}`
                      : `Level ${rewards.after.level}`}
                  </p>
                  <p className="text-sm text-mute">
                    {promoted
                      ? `You reached level ${rewards.after.level}.`
                      : "Level up. Keep the debriefs coming."}
                  </p>
                </div>
              </motion.div>
            )}

            {timeline.achievements.length > 0 && (
              <div className="mt-5 grid gap-3" style={{ perspective: 800 }}>
                {timeline.achievements.map(({ achievement, delay }, index) => (
                  <motion.div
                    key={achievement.id}
                    ref={(element) => {
                      achievementRefs.current[index] = element;
                    }}
                    initial={{ opacity: 0, rotateY: 90 }}
                    animate={{ opacity: 1, rotateY: 0 }}
                    transition={{ delay, type: "spring", stiffness: 220, damping: 16 }}
                    className="flex items-center gap-4 rounded-lg border border-medal/40 bg-medal/10 px-4 py-3"
                  >
                    <AchievementBadge
                      tier={achievement.tier}
                      earned
                      className="h-14 w-12 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="hud-label text-medal">Achievement unlocked</p>
                      <p className="font-display text-lg font-bold">{achievement.name}</p>
                      <p className="text-sm text-mute">{achievement.description}</p>
                    </div>
                    <span className="shrink-0 font-display font-semibold text-xp">
                      +{achievement.xp} XP
                    </span>
                  </motion.div>
                ))}
              </div>
            )}

            <motion.div ref={endRef} {...appear(timeline.end)} className="mt-6 space-y-4">
              {next && (
                <div className="rounded-lg border border-line bg-raised/60 px-4 py-3 text-sm">
                  <p className="hud-label">Next achievement</p>
                  <p className="mt-1">
                    <span className="font-display font-semibold">{next.name}</span>
                    <span className="text-mute">
                      {" "}
                      · {next.current}/{next.target} · +{next.xp} XP
                    </span>
                  </p>
                  <p className="text-mute">{next.description}</p>
                </div>
              )}
              <button
                type="button"
                onClick={close}
                className="w-full rounded-md bg-signal py-3 font-display font-semibold tracking-widest text-night uppercase hover:bg-signal/85"
              >
                Continue
              </button>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </dialog>
  );
}
