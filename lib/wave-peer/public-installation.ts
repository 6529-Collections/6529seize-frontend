import { designatedWave } from "./public-assignment";
import { sha256, stringToBytes } from "viem";
import { validSiteWindow, type SitePins } from "./site-verifier";
import { sitePublisherPayload, siteWavePayload } from "./site-receipt";
import type { PublicRoute } from "./public-scope";

export const peerTransport = Object.freeze({
  view: "https://wave-peer.6529.io/v1/view",
  relay: "wss://wave-peer.6529.io/v1/relay",
});

export interface PeerInstallation {
  readonly pins: SitePins;
  readonly route: PublicRoute;
  readonly ownLinkPrincipal: (wallet: string) => string;
}

export const peerDigest = (text: string) => sha256(stringToBytes(text));

let activeSite: PeerInstallation | null = null;
export function installedPeerWave(
  waveId: string,
  origin: string
): PeerInstallation | null {
  const selected = designatedWave();
  if (
    !selected ||
    selected.waveUuid !== waveId ||
    !validSiteWindow(selected) ||
    (origin !== "6529 Desktop" && origin !== "6529.io") ||
    Date.now() < selected.notBeforeMs ||
    Date.now() >= selected.expiresAtMs
  )
    return null;
  if (
    activeSite?.pins.waveUuid === waveId &&
    activeSite.pins.origin ===
      (origin === "6529 Desktop" ? origin : "https://6529.io")
  )
    return activeSite;
  const networkId = selected.epochId;
  const publicId = peerDigest(siteWavePayload(networkId, waveId));
  const pins: SitePins = Object.freeze({
    ...selected,
    origin: origin === "6529 Desktop" ? origin : "https://6529.io",
    networkId,
    waveId: publicId,
  });
  const route = Object.freeze({
    network: "6529.io",
    networkId,
    waveId: publicId,
    legacyId: waveId,
    policyHash: pins.policyHash,
  });
  activeSite = Object.freeze({
    pins,
    route,
    ownLinkPrincipal: (wallet: string) =>
      peerDigest(sitePublisherPayload(networkId, waveId, wallet)),
  });
  return activeSite;
}
