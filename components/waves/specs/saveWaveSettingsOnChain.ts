import { settingsRefusalWords } from "@/components/chain-waves/settingsRefusalWords";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import { waveDocumentEditOf } from "@/helpers/waves/wave-chain-settings.helpers";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";
import type { WaveSettingsRefusalCode } from "@/lib/chain-waves/settingsRefusal";
import type { WaveDocumentEdit } from "@/lib/chain-waves/waveDocument";
import type { ChainWaveSettingsReceipt } from "@/lib/chain-waves/waveSettings";

/**
 * This site's own refusal of a settings change, in the reader's words:
 * the writer's refusal codes, and a wallet with no identity. Null for any
 * other error.
 */
async function siteRefusalWords(
  locale: SupportedLocale,
  error: unknown
): Promise<string | null> {
  if (error instanceof Error && error.name === "WaveSettingsRefusal") {
    const { code, values } = error as Error & {
      readonly code: WaveSettingsRefusalCode;
      readonly values: Readonly<Record<string, string>>;
    };
    if (code === "nameLength") {
      return t(locale, "waves.chainSettings.refusal.nameLength", {
        min: formatInteger(locale, Number(values["min"])),
        max: formatInteger(locale, Number(values["max"])),
      });
    }
    return t(locale, `waves.chainSettings.refusal.${code}` as MessageKey);
  }
  const { isNoChainIdentity } = await import("@/lib/chain-waves/signing");
  return isNoChainIdentity(error)
    ? t(locale, "waves.chainSettings.refusal.noIdentity")
    : null;
}

/** The sentence for a write that was sent but isn't in a block yet. */
const pendingKey = (write: "settings" | "group", newGroup: boolean) => {
  if (write === "settings") {
    return "waves.chainSettings.pending";
  }
  return newGroup
    ? "waves.chainSettings.groupCreatePending"
    : "waves.chainSettings.groupPending";
};

/**
 * Runs one settings write for a moved wave on the 6529 Network and says how
 * it went. True once a block holds it (or it changed nothing, or it is out
 * but not in a block yet); false when it wasn't sent, so the editor stays
 * open. A declined wallet prompt says nothing. `write` picks the chain's
 * refusal sentences and the pending one: a group's own write, or the
 * wave's settings.
 */
export async function runChainSettingsWrite(
  run: () => Promise<{ readonly changed: boolean }>,
  {
    setToast,
    locale,
    write = "settings",
    newGroup = false,
    quiet = false,
    onPending,
  }: {
    readonly setToast: (toast: AppToastInput) => void;
    readonly locale: SupportedLocale;
    readonly write?: "settings" | "group";
    /**
     * The group write makes a new group. On its way, it isn't on the wave,
     * and this editor can't set it later: its pending sentence says so.
     */
    readonly newGroup?: boolean;
    /**
     * Says nothing when the write goes through, for a step that another
     * write follows and reports on (a new group, then the wave's change).
     * Failures are still said.
     */
    readonly quiet?: boolean;
    /**
     * Hears that the write was sent but no block held it yet, so a step
     * that would follow it doesn't run, and nothing asks for it again.
     */
    readonly onPending?: (() => void) | undefined;
  }
): Promise<boolean> {
  try {
    const receipt = await run();
    if (quiet) {
      return true;
    }
    if (receipt.changed) {
      setToast({
        type: "success",
        message: t(locale, "waves.chainSettings.saved"),
      });
    } else {
      setToast({
        type: "info",
        message: t(
          locale,
          write === "group"
            ? "waves.chainSettings.groupUnchanged"
            : "waves.chainSettings.unchanged"
        ),
      });
    }
    return true;
  } catch (error) {
    if (isUserRejectedSigningError(error)) {
      return false;
    }
    // Sent, but no block held it before the wait ended: it may still land,
    // so the page says so instead of a failure.
    if (error instanceof Error && error.name === "ChainEntryPendingError") {
      setToast({
        type: "info",
        message: t(locale, pendingKey(write, newGroup)),
      });
      onPending?.();
      return true;
    }
    const { chainWriteDetails, chainWriteFailure } =
      await import("@/components/chain-waves/chainWavesErrorMessage");
    const fallback = t(locale, "waves.chainSettings.saveFailed");
    const description =
      (await siteRefusalWords(locale, error)) ??
      chainWriteFailure(
        locale,
        error,
        fallback,
        write,
        write === "settings" ? settingsRefusalWords(locale) : undefined
      );
    setToast({
      type: "error",
      title: fallback,
      description,
      details: chainWriteDetails(error),
    });
    return false;
  }
}

/**
 * Sends a 6529.io settings update for a moved wave to the 6529 Network as a
 * wave-document edit, and says how it went (runChainSettingsWrite).
 */
export async function saveWaveSettingsOnChain(
  body: ApiUpdateWaveHubRequest,
  {
    save,
    setToast,
    locale,
  }: {
    readonly save: (
      edit: WaveDocumentEdit
    ) => Promise<ChainWaveSettingsReceipt>;
    readonly setToast: (toast: AppToastInput) => void;
    readonly locale: SupportedLocale;
  }
): Promise<boolean> {
  const edit = waveDocumentEditOf(body);
  if (edit === null) {
    setToast({
      type: "error",
      message: t(locale, "waves.chainSettings.unsupported"),
    });
    return false;
  }
  return runChainSettingsWrite(() => save(edit), { setToast, locale });
}
