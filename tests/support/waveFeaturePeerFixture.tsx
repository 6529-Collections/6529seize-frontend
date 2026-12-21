// Loopback-only fixture. The real dialog and controller receive browser events
// and synthetic data. No wallet, account store, site API or relay is loaded.
import { createRoot } from "react-dom/client";
import PublicWaveDialog from "@/components/brain/my-stream/tabs/PublicWaveDialog";
import type { PeerInstallation } from "@/lib/wave-peer/public-installation";

const inactive = new URLSearchParams(location.search).has("inactive");
const actions: string[] = [];
const resume = Promise.withResolvers<void>();
const idle = () => undefined;
let checks = 0;
let left = false;

declare global {
  interface Window {
    peerFixture: {
      actions: string[];
      finishCheck: () => void;
    };
  }
}

window.peerFixture = { actions, finishCheck: resume.resolve };

export const useBrowserLocale = () => "en-US";
export const useDisplayTimeZone = () => "UTC";
export const useAndroidBackLayer = idle;
export const useLayoutViewportLock = idle;
export default function useCapacitor() {
  return { isCapacitor: false };
}
export const SIGNING_EXPIRY_MARGIN_MS = 10000;
export const isValidPublicText = (text: string) => Boolean(text.trim());
export const onPeerWithdrawal = () => idle;
export const consentState = () => (left ? "withdrawn" : "linked");
export const linkedPeer = () => !left;
export const peerPaused = () => false;
export const readPeerDevice = () =>
  left
    ? undefined
    : {
        grant: {
          id: "fixture",
          revoked_at: null,
          expires_at: Date.now() + 600000,
        },
      };

// Model only the owner loss boundary. The actual browser signal is dispatched
// by Playwright. A retry must request a new owner, never revive an aborted one.
export function openPeerAccount() {
  const life = new AbortController();
  const close = () => life.abort();
  function onVisibility() {
    if (document.visibilityState === "hidden") close();
  }
  document.addEventListener("visibilitychange", onVisibility, {
    signal: life.signal,
  });
  return {
    signal: life.signal,
    current: () =>
      !life.signal.aborted && document.visibilityState === "visible",
    close,
    background: {
      watch: () => idle,
      reopen: () =>
        document.visibilityState === "visible" ? openPeerAccount() : null,
    },
  };
}

export const createPeerVerifier = () => ({
  watch: idle,
  close: idle,
  async observe() {
    actions.push("check");
    checks++;
    if (!inactive && checks === 2) await resume.promise;
    return {
      generation: 1,
      size: inactive ? 0 : 1,
      current: () => true,
      watch: idle,
      validUntilMs: Date.now() + 60000,
    };
  },
});
export const bindPeerView = (_owner: unknown, view: unknown) => view;

export function verifyMembership(
  _action: unknown,
  _device: unknown,
  onInactive?: () => void
) {
  if (inactive) onInactive?.();
  return !inactive;
}
export function leavePeer() {
  actions.push("leave");
  left = true;
  return true;
}
export const openPeerRelay = () => ({
  ready: () => true,
  authorize: () => {
    actions.push("connect");
    return true;
  },
  close: () => actions.push("disconnect"),
});
export const peerTimeline = () => ({
  clear: idle,
  list: () => [],
  renew: () => true,
  earliestExpiry: () => Infinity,
});

function unexpected(action: string): never {
  actions.push(action);
  throw new Error("Unexpected peer fixture action: " + action);
}
export const joinPeer = () => unexpected("join");
export const publishPeerPost = () => unexpected("send");
const installation: PeerInstallation = {
  pins: {
    origin: "6529 Desktop",
    epochId: "",
    waveUuid: "",
    networkId: "",
    waveId: "",
    policyHash: "",
    signingSpki: "",
    notBeforeMs: 0,
    expiresAtMs: 0,
  },
  route: {
    network: "fixture",
    networkId: "fixture",
    waveId: "fixture",
    legacyId: "fixture",
    policyHash: "fixture",
  },
  ownLinkPrincipal: () => unexpected("link"),
};

const container = document.getElementById("root");
if (!container) throw new Error("Missing fixture root");
const root = createRoot(container);
root.render(
  <PublicWaveDialog
    viewer={{ address: "fixture-address", profileId: "fixture-profile" }}
    installation={installation}
    sign={() => unexpected("sign")}
    onClose={() => root.unmount()}
    canPost
  />
);
