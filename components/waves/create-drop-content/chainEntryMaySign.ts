import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { assertGatewayReady } from "@/lib/chain-waves/signing";

/**
 * Whether an entry may go on to its wallet signature. An entry for the 6529
 * Network waits for the gateway: while it is catching up, the reason goes in
 * a toast and the answer is false, so the wallet signs nothing for an entry
 * the 6529 Network would refuse. An entry for 6529.io goes on without a read.
 */
export async function chainEntryMaySign({
  toChain,
  locale,
  setToast,
}: {
  readonly toChain: boolean;
  readonly locale: SupportedLocale;
  readonly setToast: (toast: AppToastInput) => void;
}): Promise<boolean> {
  if (!toChain) {
    return true;
  }
  try {
    await assertGatewayReady();
    return true;
  } catch (error) {
    setToast({
      type: "error",
      message: chainWavesErrorMessage(locale, error, "entry"),
    });
    return false;
  }
}
