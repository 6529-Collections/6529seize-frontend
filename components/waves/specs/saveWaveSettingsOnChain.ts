import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import { waveDocumentEditOf } from "@/helpers/waves/wave-chain-settings.helpers";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";
import type { WaveDocumentEdit } from "@/lib/chain-waves/waveDocument";
import type { ChainWaveSettingsReceipt } from "@/lib/chain-waves/waveSettings";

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
      setToast({ type: "info", message: error.message });
      return true;
    }
    const { chainWriteDetails, chainWriteFailure } =
      await import("@/components/chain-waves/chainWavesErrorMessage");
    const fallback = t(locale, "waves.chainSettings.saveFailed");
    setToast({
      type: "error",
      title: fallback,
      description: chainWriteFailure(locale, error, fallback, "settings"),
      details: chainWriteDetails(error),
    });
    return false;
  }
}
