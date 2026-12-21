import { z } from "zod";
import { requestPeerTicket } from "@/services/api/wave-peer";
import type { PeerAccount } from "./public-account";
import type { PeerView } from "./public-head";
import { peerTransport } from "@/services/api/api-endpoints";
import type { PeerSender } from "./public-publish";
import { parsePublicPacket, type PublicPacket } from "./public-packet";
import { freshSiteChallenge } from "./site-verifier";

const integer = z.number().int().positive().refine(Number.isSafeInteger);
const ready = z
  .object({ t: z.literal("READY"), generation: integer, revision: integer })
  .strict();
const acknowledgment = z
  .object({
    t: z.literal("ACK"),
    event_id: z.string().regex(/^0x[0-9a-f]{64}$/),
    status: z.enum(["accepted", "duplicate"]),
  })
  .strict();
const inbox = z
  .object({ t: z.literal("EV"), event: z.unknown(), grant: z.unknown() })
  .strict();
const packet = z.discriminatedUnion("t", [ready, acknowledgment, inbox]);
const TIMEOUT = 9000;
type Admission = {
  requested: boolean;
  view: PeerView;
  finish: (ok: boolean) => void;
};
type Pending = { id: string; finish: (ok: boolean) => void };

export interface PeerRelay extends PeerSender {
  authorize: (view: PeerView) => Promise<boolean>;
  close: () => void;
}

function settled(
  signal: AbortSignal,
  done: (ok: boolean) => void,
  close: () => void
) {
  const timer = globalThis.setTimeout(close, TIMEOUT);
  signal.addEventListener("abort", close, { once: true });
  return (ok: boolean) => {
    globalThis.clearTimeout(timer);
    signal.removeEventListener("abort", close);
    done(ok);
  };
}

function makeSubmit(
  channel: WebSocket,
  usable: () => boolean,
  begin: (request: Pending) => void,
  fail: () => void
): PeerSender["submit"] {
  return function submit(
    ticket: string,
    body: string,
    id: string,
    task: AbortSignal,
    permitted: () => boolean
  ) {
    if (
      !usable() ||
      task.aborted ||
      channel.bufferedAmount !== 0 ||
      !permitted() ||
      !usable()
    )
      return Promise.resolve(false);
    const call = Promise.withResolvers<boolean>();
    begin({ id, finish: settled(task, call.resolve, fail) });
    try {
      channel.send(JSON.stringify({ t: "SUBMIT", ticket, body }));
    } catch {
      fail();
    }
    return call.promise;
  };
}

// A socket owns a single authenticated subscription. The relay cannot
// choose the API, supply the viewer's identity or authorize a publication.
export function openPeerRelay(
  account: PeerAccount,
  signal: AbortSignal,
  receive: (event: PublicPacket) => void,
  lost: () => void,
  eligible: () => boolean
): PeerRelay {
  if (signal.aborted || !account.current() || !eligible())
    throw Error("Account unavailable");
  const channel = new WebSocket(peerTransport.relay);
  const started = Promise.withResolvers<boolean>();
  const timer = globalThis.setTimeout(fail, TIMEOUT);
  let ended = false;
  let current: PeerView | null = null;
  let admission: Admission | null = null;
  let pending: Pending | null = null;
  let revision = 0;
  let generation: number | null = null;
  const isOpen = () =>
    !ended &&
    !signal.aborted &&
    account.current() &&
    eligible() &&
    channel.readyState === WebSocket.OPEN;

  function close() {
    if (ended) return;
    ended = true;
    current = null;
    globalThis.clearTimeout(timer);
    signal.removeEventListener("abort", close);
    started.resolve(false);
    admission?.finish(false);
    pending?.finish(false);
    admission = null;
    pending = null;
    channel.onopen = null;
    channel.onmessage = null;
    channel.onerror = null;
    channel.onclose = null;
    channel.close();
  }
  function fail() {
    if (ended) return;
    close();
    lost();
  }
  signal.addEventListener("abort", close, { once: true });
  channel.onclose = fail;
  channel.onerror = fail;
  channel.onopen = () => {
    globalThis.clearTimeout(timer);
    if (!isOpen()) {
      fail();
      return;
    }
    started.resolve(true);
  };
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    try {
      if (!isOpen() || typeof data !== "string" || data.length > 65536) {
        fail();
        return;
      }
      const incoming = packet.parse(JSON.parse(data));
      if (incoming.t === "READY") {
        if (
          !admission?.requested ||
          !admission.view.current() ||
          incoming.generation !== admission.view.generation ||
          incoming.revision <= Math.max(admission.view.revision, revision)
        ) {
          fail();
          return;
        }
        const granted = admission;
        admission = null;
        current = granted.view;
        generation = incoming.generation;
        revision = incoming.revision;
        granted.finish(true);
      } else if (incoming.t === "ACK") {
        if (pending?.id !== incoming.event_id || !current?.current()) {
          fail();
          return;
        }
        const completed = pending;
        pending = null;
        // Only accepted and previously accepted IDs pass the ACK schema.
        completed.finish(true);
      } else {
        if (generation === null || !(admission?.view ?? current)?.current()) {
          fail();
          return;
        }
        receive(
          parsePublicPacket({ event: incoming.event, grant: incoming.grant })
        );
      }
    } catch {
      fail();
    }
  };

  function usable() {
    return isOpen() && !!current?.current() && !admission && !pending;
  }
  async function authorize(view: PeerView) {
    if (
      admission ||
      pending ||
      !view.current() ||
      (generation !== null && view.generation !== generation)
    )
      return false;
    const call = Promise.withResolvers<boolean>();
    const active = {
      requested: false,
      view,
      finish: settled(signal, call.resolve, fail),
    };
    admission = active;
    try {
      if (!(await started.promise) || !view.current() || !isOpen())
        throw Error();
      const challenge = freshSiteChallenge();
      const ticket = await requestPeerTicket(
        account,
        "read",
        challenge,
        signal
      );
      if (!isOpen() || !view.current() || admission !== active) throw Error();
      active.requested = true;
      channel.send(JSON.stringify({ ticket, challenge }));
    } catch {
      fail();
    }
    return call.promise;
  }

  const submit = makeSubmit(
    channel,
    usable,
    (request) => {
      pending = request;
    },
    fail
  );
  return Object.freeze({ ready: usable, submit, authorize, close });
}
