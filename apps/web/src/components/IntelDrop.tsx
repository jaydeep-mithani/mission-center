import { gameTidbits, localDateKey, type MissionDto } from "@mission-complete/core";
import { timeZone } from "../lib/api";
import { intelDropMission, intelDropTidbit } from "../lib/intel-drop";
import { useGameIntel } from "../lib/queries";
import { GameCover } from "./GameCover";
import { Panel, SectionTitle, Skeleton } from "./ui";

/**
 * A fact a day about a game in the hangar: an award it won, what it was called before release,
 * whether you can pet the dog. Hidden when the catalog has no intel, as with the sample.
 */
export function IntelDrop({
  missions,
  asOf,
  onOpen,
}: {
  missions: MissionDto[];
  asOf: Date;
  /** Opens the game's sheet, where the full intel is. */
  onOpen: (mission: MissionDto) => void;
}) {
  const today = localDateKey(asOf, timeZone);
  const mission = intelDropMission(missions, today);
  const intel = useGameIntel(mission?.game.id ?? null);

  if (!mission) return null;
  if (intel.isPending) return <Skeleton className="h-36" />;
  if (!intel.data) return null;
  const tidbit = intelDropTidbit(
    gameTidbits(mission.game, intel.data, asOf),
    today,
    mission.game.id,
  );
  if (!tidbit) return null;

  return (
    <Panel>
      <SectionTitle>Intel drop</SectionTitle>
      <div className="flex gap-4">
        <GameCover
          name={mission.game.name}
          coverUrl={mission.game.coverUrl}
          className="w-14 shrink-0 self-start"
        />
        <div className="min-w-0">
          <p className="font-display font-semibold">{mission.game.name}</p>
          <p className="mt-1 text-sm">{tidbit.text}</p>
          <button
            type="button"
            onClick={() => onOpen(mission)}
            className="mt-2 text-sm text-signal hover:underline"
          >
            Full intel
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-mute">New intel every day.</p>
    </Panel>
  );
}
