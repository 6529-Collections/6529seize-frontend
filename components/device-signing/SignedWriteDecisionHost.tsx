"use client";

import { useAuth } from "@/components/auth/Auth";
import { noteWalletChunkFailure } from "@/components/providers/walletChunkRecovery";
import { useDeviceSigningPrewarm } from "@/hooks/device-signing/useDeviceSigningPrewarm";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { isSignedMessagesEnabled } from "@/lib/device-signing/feature";
import {
  getActiveSigningDecisionHost,
  getCurrentSigningDecision,
  registerSigningDecisionHost,
  resolveSigningDecision,
  subscribeToSigningDecisions,
  subscribeToSigningUnavailable,
} from "@/lib/device-signing/signing-decision-store";
import { getWalletAddress } from "@/services/auth/auth.utils";
import { logErrorSecurely } from "@/utils/error-sanitizer";
import dynamic from "next/dynamic";
import {
  Component,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useSyncExternalStore,
} from "react";

// The prompts load with the first write that needs one, so pages that never
// need them don't download their dialogs.
const SignedWriteDecisionPrompt = dynamic(
  () => import("./SignedWriteDecisionPrompt"),
  { ssr: false }
);

/** How long the prefetch waits for an idle moment at most. */
const PREFETCH_IDLE_TIMEOUT_MS = 10_000;
/**
 * Without idle callbacks (Safari, or only half of them provided), the
 * prefetch waits this long instead.
 */
const PREFETCH_DELAY_MS = 2_000;

/**
 * Once the page is idle, fetches the prompts for a signed-in browser, so a
 * write that needs one doesn't wait on the download. Visitors without a
 * wallet, and pages with signed messages off, fetch nothing.
 */
function usePrefetchPrompts(): void {
  useEffect(() => {
    if (!isSignedMessagesEnabled() || !getWalletAddress()) {
      return;
    }
    // The same chunk the prompts load from; a failure shows when one is needed.
    const prefetch = () => {
      void import("./SignedWriteDecisionPrompt").catch(() => undefined);
    };
    // Both are kept from now, so the cleanup cancels with the same pair.
    const requestIdle = globalThis.requestIdleCallback;
    const cancelIdle = globalThis.cancelIdleCallback;
    if (typeof requestIdle === "function" && typeof cancelIdle === "function") {
      const id = requestIdle.call(globalThis, prefetch, {
        timeout: PREFETCH_IDLE_TIMEOUT_MS,
      });
      return () => cancelIdle.call(globalThis, id);
    }
    const id = setTimeout(prefetch, PREFETCH_DELAY_MS);
    return () => clearTimeout(id);
  }, []);
}

/** One "reload" line however many writes it stops. */
const LOAD_FAILED_TOAST_ID = "signed-messages-load-failed";

/**
 * If a prompt's code fails to load (a deploy since the page opened, or a
 * dropped connection), the page stays: the write is cancelled, so a post
 * keeps its draft, and `onFailure` says to reload.
 */
class PromptLoadBoundary extends Component<
  {
    readonly onFailure: (error: unknown) => void;
    readonly children: ReactNode;
  },
  { readonly failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { readonly failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onFailure(error);
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Shows the "Couldn't sign this …" and "Turn on signed posts on this device"
 * prompts for writes waiting on a signing decision, one at a time, and warms
 * the device key while the app is open. Mounted once, inside Auth, while
 * signed messages are on.
 */
export default function SignedWriteDecisionHost() {
  const locale = useBrowserLocale();
  const hostId = useId();
  const { setToast } = useAuth();
  useDeviceSigningPrewarm();
  usePrefetchPrompts();
  const showLoadFailed = useCallback(
    () =>
      setToast({
        type: "error",
        message: t(locale, "signedMessages.loadFailed"),
        toastId: LOAD_FAILED_TOAST_ID,
      }),
    [locale, setToast]
  );
  // The code a write needs couldn't load; the write was cancelled.
  useEffect(
    () => subscribeToSigningUnavailable(showLoadFailed),
    [showLoadFailed]
  );
  useEffect(() => registerSigningDecisionHost(hostId), [hostId]);
  const activeHostId = useSyncExternalStore(
    subscribeToSigningDecisions,
    getActiveSigningDecisionHost,
    () => null
  );
  const request = useSyncExternalStore(
    subscribeToSigningDecisions,
    getCurrentSigningDecision,
    () => null
  );
  // Only the first mounted host shows prompts.
  if (activeHostId !== hostId || !request) {
    return null;
  }
  const onLoadFailure = (error: unknown) => {
    logErrorSecurely("device_signing_load", error);
    // A failed chunk stays failed in this page; the next wallet use reloads.
    noteWalletChunkFailure(error);
    resolveSigningDecision(request.id, "cancel");
    showLoadFailed();
  };
  return (
    <PromptLoadBoundary key={request.id} onFailure={onLoadFailure}>
      <SignedWriteDecisionPrompt locale={locale} request={request} />
    </PromptLoadBoundary>
  );
}
