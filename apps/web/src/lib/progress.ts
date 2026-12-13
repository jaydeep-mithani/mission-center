import type { MissionProgress, PlayTimes } from "@mission-complete/core";

/** Explains the progress limits for a status, for the line under the progress slider. */
export function progressHint(
  { status }: MissionProgress,
  { locked, threshold, times }: { locked: boolean; threshold: number; times: PlayTimes },
): string | null {
  if (status === "platinum") {
    return locked ? "Platinum is 100%. To lower it, pick another status." : "100% is platinum.";
  }
  if (status !== "accomplished") return null;
  const { mainStoryHours, completionistHours } = times;
  if (mainStoryHours && completionistHours) {
    const story = Math.round(mainStoryHours);
    const everything = Math.round(completionistHours);
    return `Finished starts at ${threshold}%: the story takes about ${story} of the ${everything} hours a 100% run does.`;
  }
  return `Finished starts at ${threshold}%. Take it to 100% for platinum.`;
}
