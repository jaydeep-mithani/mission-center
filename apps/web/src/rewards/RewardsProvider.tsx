import type { RewardsDto } from "@mission-complete/core";
import { AnimatePresence } from "motion/react";
import { createContext, use, useCallback, useState, type ReactNode } from "react";
import { isBigMoment } from "../lib/celebrate";
import { RewardOverlay } from "./RewardOverlay";
import { RewardToast } from "./RewardToast";

export interface Celebration {
  title: string;
  gameName: string;
  rewards: RewardsDto;
}

interface QueuedCelebration extends Celebration {
  id: number;
  big: boolean;
}

const CelebrateContext = createContext<(celebration: Celebration) => void>(() => undefined);

/** Shows the rewards for an action: a full reveal for big moments, a toast for the rest. */
export const useCelebrate = () => use(CelebrateContext);

let lastId = 0;

export function RewardsProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<QueuedCelebration[]>([]);

  const celebrate = useCallback((celebration: Celebration) => {
    lastId += 1;
    const queued = { ...celebration, id: lastId, big: isBigMoment(celebration.rewards) };
    setQueue((current) => [...current, queued]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setQueue((current) => current.filter((item) => item.id !== id));
  }, []);

  const current = queue[0];
  return (
    <CelebrateContext value={celebrate}>
      {children}
      {current?.big && <RewardOverlay key={current.id} celebration={current} onDismiss={dismiss} />}
      <AnimatePresence>
        {current && !current.big && (
          <RewardToast key={current.id} celebration={current} onDismiss={dismiss} />
        )}
      </AnimatePresence>
    </CelebrateContext>
  );
}
