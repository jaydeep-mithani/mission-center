import type { CatalogGame } from "@mission-complete/core";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { catalogGameQuery, useMissions } from "../lib/queries";
import { AcquireSheet } from "./AcquireSheet";

/**
 * What every page that adds games needs: which games are already tracked, and the sheet that
 * opens when a game is picked. Similar games in a sheet open their own sheet.
 */
export function useAcquireFlow() {
  const missions = useMissions();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<CatalogGame | null>(null);

  // Which platforms each game is already tracked on, and how often each platform is used.
  const { tracked, platformUsage } = useMemo(() => {
    const byGame = new Map<string, Set<number>>();
    const usage = new Map<number, number>();
    for (const mission of missions.data?.missions ?? []) {
      const platforms = byGame.get(mission.game.id) ?? new Set<number>();
      platforms.add(mission.platform.id);
      byGame.set(mission.game.id, platforms);
      usage.set(mission.platform.id, (usage.get(mission.platform.id) ?? 0) + 1);
    }
    return { tracked: byGame, platformUsage: usage };
  }, [missions.data]);

  const pickGame = (gameId: string) => {
    queryClient
      .fetchQuery(catalogGameQuery(gameId))
      .then(setSelected)
      .catch(() => undefined);
  };

  const sheet = selected && (
    <AcquireSheet
      key={selected.id}
      game={selected}
      trackedPlatformIds={tracked.get(selected.id) ?? new Set()}
      platformUsage={platformUsage}
      onClose={() => setSelected(null)}
      onPickGame={pickGame}
    />
  );

  return { tracked, select: setSelected, sheet };
}
