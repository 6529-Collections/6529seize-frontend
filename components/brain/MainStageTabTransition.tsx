"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useMemo,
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

interface TabFocus {
  readonly waveId: string;
  readonly key: string;
}

// The first navigation to a decision remounts the entire tab row. Keep
// keyboard intent with the layout that survives the route change.
interface TabFocusController {
  readonly remember: (intent: TabFocus) => void;
  readonly read: () => TabFocus | null;
}

const TabFocusContext = createContext<TabFocusController | null>(null);

export function useWaveTabFocus() {
  return useContext(TabFocusContext);
}

export function MainStageTabTransitionProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const focus = useRef<TabFocus | null>(null);
  const controller = useMemo<TabFocusController>(
    () => ({
      remember(intent) {
        focus.current = intent;
      },
      read: () => focus.current,
    }),
    []
  );
  useEffect(() => {
    const clear = () => {
      focus.current = null;
    };
    document.addEventListener("focusin", clear, true);
    document.addEventListener("keydown", clear, true);
    document.addEventListener("pointerdown", clear, true);
    return () => {
      document.removeEventListener("focusin", clear, true);
      document.removeEventListener("keydown", clear, true);
      document.removeEventListener("pointerdown", clear, true);
    };
  }, []);
  const transition = useOptimistic<PendingTab | null>(null);
  return (
    <MainStageTabTransitionContext.Provider value={transition}>
      <TabFocusContext.Provider value={controller}>
        {children}
      </TabFocusContext.Provider>
    </MainStageTabTransitionContext.Provider>
  );
}

export function useMainStageTabTransition() {
  return useContext(MainStageTabTransitionContext);
}
