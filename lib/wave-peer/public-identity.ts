import { sha256, stringToBytes } from "viem";
import { getAuthJwt, isAuthJwtUsable } from "@/services/auth/auth.utils";
import type { PeerAccount } from "./public-account";
import { subscribePeerAccount } from "./public-session";
import { createSiteClock } from "./site-clock";
import type { PeerInstallation } from "./public-installation";

function activeToken() {
  const token = getAuthJwt();
  return token && isAuthJwtUsable(token) ? sha256(stringToBytes(token)) : null;
}

// Keep one clock and one direct identity through panel dismissal and reopen.
// Never store a JWT, a verified observation or an authorization on disk.
function createLogin(
  account: PeerAccount,
  installation: PeerInstallation,
  tag: string
) {
  const port = createSiteClock();
  const start = port?.clock();
  if (
    !port ||
    !start ||
    !account.current() ||
    account.route !== installation.route
  ) {
    port?.close();
    return null;
  }
  const session = Object.freeze({
    address: account.viewer.address,
    profileId: account.viewer.profileId,
    networkId: account.route.networkId,
    delegated: false as const,
  });
  const engine = Object.freeze({});
  function close() {
    port?.close();
  }
  const off = subscribePeerAccount(() => {
    if (tag !== activeToken()) close();
  });
  port.watch(off);
  const until = account.until;
  const cancel = port.arm(until, start.tickMs + until - start.wallMs, close);
  if (!cancel) {
    close();
    return null;
  }
  port.watch(cancel);
  return Object.freeze({
    port,
    engine,
    session,
    start,
    until,
    installation,
    tag,
    close,
  });
}

let cached: ReturnType<typeof createLogin> = null;

export function peerLogin(
  account: PeerAccount,
  installation: PeerInstallation
) {
  const tag = activeToken();
  if (!tag || !account.current()) return null;
  if (cached?.tag !== tag) {
    cached?.close();
    cached = createLogin(account, installation, tag);
  }
  if (
    !cached ||
    !cached.port.clock() ||
    cached.until !== account.until ||
    cached.session.address !== account.viewer.address ||
    cached.session.profileId !== account.viewer.profileId ||
    cached.installation !== installation
  )
    return null;
  return cached;
}
