import { z } from "zod";
import { peerTransport } from "@/services/api/api-endpoints";
import { getStructuredApiErrorStatus } from "@/services/api/common-api";
import { requestPeerTicket } from "@/services/api/wave-peer";
import type { PeerAccount } from "./public-account";
import { peerLogin } from "./public-identity";
import { peerDigest, type PeerInstallation } from "./public-installation";
import type { PublicView } from "./public-scope";
import {
  createSiteVerifier,
  type SiteObservation,
  type SiteObserverHost,
} from "./site-observer";

const signed = z
  .object({
    payload: z.string().min(1).max(10240),
    signature: z.string().regex(/^0x[0-9a-f]{128}$/),
  })
  .strict();

async function requestReceipt(
  account: PeerAccount,
  challenge: string,
  signal: AbortSignal,
  onAccessDenied: () => void
) {
  const live = () => account.current() && !signal.aborted;
  // Only the signed-in checkpoint can give us a sign-in hint. The relay
  // never receives the account session, even when it returns the same status.
  const ticket = await requestPeerTicket(
    account,
    "read",
    challenge,
    signal
  ).catch((error: unknown) => {
    const status = getStructuredApiErrorStatus(error);
    if ((status === 401 || status === 403) && live()) onAccessDenied();
    throw error;
  });
  if (!live()) return null;
  const response = await fetch(peerTransport.view, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ticket, challenge }),
    signal,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (
    !response.ok ||
    !live() ||
    Number(response.headers.get("content-length")) > 24576
  )
    return null;
  const text = await response.text();
  if (text.length > 24576 || !live()) return null;
  return Object.freeze(signed.parse(JSON.parse(text)));
}

export function createPeerVerifier(
  account: PeerAccount,
  installation: PeerInstallation
) {
  const login = peerLogin(account, installation);
  if (!login) return null;
  const { engine, port, start, session, until } = login;
  let accessDenied = false;
  const host: SiteObserverHost = Object.freeze({
    engine,
    sessionStart: start,
    sessionUntilMs: until,
    sha256: peerDigest,
    direct: () => (account.current() ? session : null),
    current: account.current,
    watch(stop: () => void) {
      if (account.signal.aborted) {
        stop();
        return () => {};
      }
      account.signal.addEventListener("abort", stop, { once: true });
      const off = port.watch(stop);
      return () => {
        off();
        account.signal.removeEventListener("abort", stop);
      };
    },
    arm: port.arm,
    clock: port.clock,
    request: (challenge: string, signal: AbortSignal) =>
      requestReceipt(account, challenge, signal, () => {
        accessDenied = true;
      }),
  });
  const verifier = createSiteVerifier(installation.pins, host);
  if (!verifier) return null;
  return Object.freeze({
    observe: verifier.observe,
    watch: verifier.watch,
    close: verifier.close,
    get failure(): "accessDenied" | "clockMismatch" | null {
      if (accessDenied) return "accessDenied";
      return verifier.clockMismatch ? "clockMismatch" : null;
    },
  });
}

export interface PeerView extends PublicView {
  readonly generation: number;
  readonly revision: number;
  readonly validUntilMs: number;
  readonly size: number;
  readonly watch: (onLoss: () => void) => () => void;
}

export function bindPeerView(
  account: PeerAccount,
  observation: SiteObservation
): PeerView | null {
  const { head, validUntilMs, watch } = observation;
  const refs = Object.freeze([...head.refs]);
  const projection = Object.freeze({ ...account.route, validUntilMs, refs });
  const current = () => account.current() && observation.current();
  const access = observation.bindSnapshot(projection, () =>
    current() ? projection : null
  );
  if (!access || !current()) return null;
  return Object.freeze({
    ...account.route,
    observedAtMs: head.issuedAtMs,
    validUntilMs,
    watch,
    generation: head.generation,
    revision: head.revision,
    size: refs.length,
    current,
    resolvePrincipal: (wallet: string) =>
      access.resolvePrincipal(projection, wallet),
    includes: (reference: string) =>
      access.hasSiteReference(projection, reference),
  });
}
