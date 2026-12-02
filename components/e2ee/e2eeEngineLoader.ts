import type { ComponentType } from "react";
import type { E2eeApiAccount, E2eeApiClient } from "@/lib/e2ee/api";
import type { E2eeBackupManager } from "@/lib/e2ee/backup";
import type {
  E2eeEngine,
  E2eeEngineDeps,
  E2eeEngineOptions,
} from "@/lib/e2ee/types";
import type { E2eeEngineEffectsProps } from "./E2eeEngineEffects";

/**
 * What the provider hands the engine: its deps, the conflict hook and
 * whether read-state sync sends (D175).
 */
export type E2eeEngineHostDeps = E2eeEngineDeps &
  Pick<E2eeEngineOptions, "onStateConflict" | "readSync">;

export interface E2eeEngineModules {
  readonly EngineEffects: ComponentType<E2eeEngineEffectsProps>;
  readonly createE2eeEngine: (deps: E2eeEngineHostDeps) => Promise<E2eeEngine>;
  /** Requests go out only while the browser's session is `account`'s own. */
  readonly createE2eeApiClient: (account: E2eeApiAccount) => E2eeApiClient;
  /** Starts encrypted history backups for a loaded engine (optional). */
  readonly startE2eeBackup?: (
    engine: E2eeEngine,
    account: E2eeApiAccount
  ) => E2eeBackupManager | null;
}

export type LoadE2eeEngineModules = () => Promise<E2eeEngineModules>;

/**
 * Load the engine, client, backups and effects together on demand. The effects
 * are available when the engine is published, so recovery and read flushing
 * can start without another chunk request.
 */
export const loadE2eeEngineModules: LoadE2eeEngineModules = async () => {
  const [engineModule, apiModule, backupModule, EngineEffects] =
    await Promise.all([
      import("@/lib/e2ee/engine"),
      import("@/lib/e2ee/api"),
      import("@/lib/e2ee/backup"),
      import("./E2eeEngineEffects").then(
        ({ E2eeEngineEffects }) => E2eeEngineEffects
      ),
    ]);
  return {
    EngineEffects,
    createE2eeEngine: engineModule.createE2eeEngine,
    createE2eeApiClient: apiModule.createE2eeApiClient,
    startE2eeBackup: backupModule.startE2eeBackup,
  };
};
