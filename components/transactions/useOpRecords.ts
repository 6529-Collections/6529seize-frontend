"use client";

import { useSyncExternalStore } from "react";

import {
  opRecordsSnapshot,
  subscribeOpRecords,
  type OpRecord,
} from "@/lib/chain-transactions/opRecords";

const serverRecords = (): null => null;

/**
 * The records this browser keeps of transactions it signed on screens
 * other than Send and Claim, newest first; null on the server and while
 * the page hydrates.
 */
export const useOpRecords = (): readonly OpRecord[] | null =>
  useSyncExternalStore<readonly OpRecord[] | null>(
    subscribeOpRecords,
    opRecordsSnapshot,
    serverRecords
  );
