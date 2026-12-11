import type { Objective } from "@mission-complete/core";
import { ProgressBar } from "./badges";
import { MedalBadge } from "./insignia";

/** The medals the player is closest to: always an answer to "what's next?". */
export function ObjectiveList({ objectives }: { objectives: Objective[] }) {
  if (objectives.length === 0) {
    return <p className="text-sm text-mute">Every medal earned. Legendary.</p>;
  }
  return (
    <ul className="space-y-4">
      {objectives.map((objective) => (
        <li key={objective.medalId} className="flex gap-3">
          <MedalBadge tier={objective.tier} earned={false} className="h-11 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display font-semibold">{objective.name}</span>
              <span className="font-display text-sm text-xp">+{objective.xp} XP</span>
            </div>
            <p className="text-sm text-mute">{objective.description}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <ProgressBar
                value={(objective.current / objective.target) * 100}
                tone="medal"
                label={`${objective.name}: ${objective.current} of ${objective.target}`}
              />
              <span className="text-xs text-mute tabular-nums">
                {objective.current}/{objective.target}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
