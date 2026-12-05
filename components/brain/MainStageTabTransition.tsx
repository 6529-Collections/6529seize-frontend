"use client";

import {
  createContext,
  useContext,
  useOptimistic,
  type ReactNode,
} from "react";
import type { MyStreamWaveTab } from "@/types/waves.types";

type PendingTab = {
  readonly sourceRoute: string;
  readonly tab: MyStreamWaveTab;
};

type MainStageTabTransition = [
  PendingTab | null,
  (tab: PendingTab | null) => void,
];

const MainStageTabTransitionContext = createContext<MainStageTabTransition>([
  null,
  () => {},
]);

export function MainStageTabTransitionProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const transition = useOptimistic<PendingTab | null>(null);
  return (
    <MainStageTabTransitionContext.Provider value={transition}>
      {children}
    </MainStageTabTransitionContext.Provider>
  );
}

export function useMainStageTabTransition() {
  return useContext(MainStageTabTransitionContext);
}
