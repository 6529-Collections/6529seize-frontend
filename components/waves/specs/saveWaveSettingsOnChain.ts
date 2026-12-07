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

/** The chain's refusals of a settings change, by name, and their words. */
const CHAIN_REFUSAL_KEYS: Readonly<Record<string, MessageKey>> = {
  NOT_AUTHORIZED_FOR_OBJECT: "waves.chainSettings.refusal.chainNotAuthorized",
  NO_CHANGE: "waves.chainSettings.refusal.chainNoChange",
  NOT_FOUND: "waves.chainSettings.refusal.chainNotFound",
  STALE_VERSION: "waves.chainSettings.refusal.stale",
  WAVE_CLOSED: "waves.chainSettings.refusal.closed",
};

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

/**
 * Sends a 6529.io settings update for a moved wave to the 6529 Network as a
 * wave-document edit, and says how it went. True once a block holds it (or
 * it changed nothing, or it is out but not in a block yet); false when it
 * wasn't sent, so the editor stays open. A declined wallet prompt says
 * nothing.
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
  try {
    const receipt = await save(edit);
    if (receipt.changed) {
      setToast({
        type: "success",
        message: t(locale, "waves.chainSettings.saved"),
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
        message: t(locale, "waves.chainSettings.pending"),
      });
      return true;
    }
    const { chainWriteDetails, chainWriteFailure } =
      await import("@/components/chain-waves/chainWavesErrorMessage");
    const fallback = t(locale, "waves.chainSettings.saveFailed");
    const description =
      (await siteRefusalWords(locale, error)) ??
      chainWriteFailure(locale, error, fallback, "settings", (name) => {
        const key = CHAIN_REFUSAL_KEYS[name];
        return key === undefined ? undefined : t(locale, key);
      });
    setToast({
      type: "error",
      title: fallback,
      description,
      details: chainWriteDetails(error),
    });
    return false;
  }
}
