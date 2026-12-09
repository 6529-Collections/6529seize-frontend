"use client";

import {
  getCapacitorStorefront,
  getServerCapacitorStorefront,
  subscribeCapacitorStorefront,
} from "@/services/capacitor/capacitor-shell-state";
import { useSyncExternalStore } from "react";

export function useAppStorefront() {
  return useSyncExternalStore(
    subscribeCapacitorStorefront,
    getCapacitorStorefront,
    getServerCapacitorStorefront
  );
}
