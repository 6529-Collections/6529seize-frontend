import type { ApiE2eeBackup } from "./api";
import { openEnvelope } from "./crypto";
import { BackupError } from "./errors";
import { parseRecoveryCode } from "./recovery-code";

/**
 * The 32-byte secret of a recovery code, once it is checked to open the
 * active backup's envelope (D258(b): the post-quantum root key comes from
 * it). Restores nothing and imports nothing. A malformed code fails with
 * E2EE_BACKUP_CODE_FORMAT, a code that does not open the backup with
 * E2EE_BACKUP_WRONG_CODE, and no backup with E2EE_BACKUP_NONE. The caller
 * wipes the secret when done. `E2eeBackupManager.unlockRecoverySecret` runs
 * it in the manager's queue.
 */
export async function openRecoverySecret(input: {
  readonly codeInput: string;
  readonly profileId: string;
  readonly loadState: () => Promise<ApiE2eeBackup | null>;
}): Promise<{ secret: Uint8Array; backupId: string }> {
  const secret = await parseRecoveryCode(input.codeInput);
  if (!secret) {
    throw new BackupError("E2EE_BACKUP_CODE_FORMAT");
  }
  try {
    const active = await input.loadState();
    if (!active?.active) {
      throw new BackupError("E2EE_BACKUP_NONE");
    }
    const backupKey = await openEnvelope({
      envelope: active.envelope,
      recoverySecret: secret,
      backupId: active.backup_id,
      profileId: input.profileId,
    });
    backupKey.fill(0);
    return { secret, backupId: active.backup_id };
  } catch (error) {
    secret.fill(0);
    throw error;
  }
}
