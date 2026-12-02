"use client";

import type { E2eeEngine } from "@/lib/e2ee/types";
import E2eeDesktopNotices from "./E2eeDesktopNotices";
import { useE2eeReadSyncFlush } from "./useE2eeReadSyncFlush";
import { useE2eeRecoverySync } from "./useE2eeRecoverySync";

export interface E2eeEngineEffectsProps {
  readonly engine: E2eeEngine;
  readonly onEncryptedInbox: boolean;
  readonly profileId: string | null;
  readonly wallet: string | null;
  readonly handle: string | null;
}

export function E2eeEngineEffects({
  engine,
  onEncryptedInbox,
  profileId,
  wallet,
  handle,
}: E2eeEngineEffectsProps) {
  useE2eeReadSyncFlush(engine);
  useE2eeRecoverySync(engine, onEncryptedInbox);

  return (
    <E2eeDesktopNotices
      engine={engine}
      profileId={profileId}
      wallet={wallet}
      handle={handle}
    />
  );
}
