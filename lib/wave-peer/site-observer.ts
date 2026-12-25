// An opt-in client for one designated public Wave. The scoped worker checks the actual current
// site permissions again in its serialized final gate. A receipt is only
// a bounded local veto and cannot authorize a send by itself.
import {
  isSiteWord,
  SITE_MAX_AGE_MS,
  sitePublisherPayload,
  type SiteReceiptHead,
  type SignedSiteHead,
} from "./site-receipt";
import {
  fixedRecord,
  freshSiteChallenge,
  validSiteSelection,
  verifySiteHead,
  type DirectSiteSession,
  type SitePins,
  type SiteSelection,
} from "./site-verifier";

type Stop = () => void;
type SiteClock = Readonly<{
  origin: object;
  wallMs: number;
  tickMs: number;
}>;
export type SiteObserverHost = Readonly<{
  engine: object;
  // Trusted installation helper, SHA-256 of UTF-8, 0x-prefixed lowercase hex.
  sha256(text: string): string;
  sessionStart: SiteClock;
  sessionUntilMs: number;
  direct(): DirectSiteSession | null;
  // Exact approved login, policy and independent local permission watch.
  // A replacement or interruption must signal before it is exposed.
  current(): boolean;
  watch(onLoss: Stop): Stop;
  clock(): SiteClock | null;
  arm(wall: number, tick: number, onLoss: Stop): Stop | null;
  // The host owns the two exchanges and their signed-in context. The only
  // request data generated here is a fresh single-use 32-byte challenge.
  request(
    challenge: string,
    signal: AbortSignal
  ): Promise<SignedSiteHead | null>;
}>;

type SiteProjection = Readonly<{
  network: string;
  networkId: string;
  waveId: string;
  legacyId: string;
  policyHash: string;
  validUntilMs: number;
  refs?: readonly string[];
}>;

type Resolvers<T> = Readonly<{
  resolvePrincipal(view: T, wallet: string): string | null;
  hasSiteReference(view: T, reference: string): boolean;
}>;

export type SiteObservation = Readonly<{
  head: SiteReceiptHead;
  requested: SiteClock;
  validUntilMs: number;
  current(): boolean;
  watch(onLoss: Stop): Stop;
  bindSnapshot<T extends SiteProjection>(
    view: T,
    readCurrent: () => T | null
  ): Resolvers<T> | null;
  close(): void;
}>;

type SiteVerifier = Readonly<{
  clockMismatch: boolean;
  observe(signal: AbortSignal): Promise<SiteObservation | null>;
  current(): SiteObservation | null;
  watch(onLoss: Stop): Stop;
  close(): void;
}>;

function release(fn?: Stop | null) {
  try {
    fn?.();
  } catch {
    /* Ownership has already ended. */
  }
}

function lifetime() {
  const stops = new Set<Stop>();
  let ended = false;
  const active = () => !ended;
  function watch(fn: Stop) {
    if (ended) {
      release(fn);
      return () => {};
    }
    const call = () => fn();
    stops.add(call);
    return () => {
      stops.delete(call);
    };
  }
  function close() {
    if (ended) return;
    ended = true;
    for (const fn of [...stops]) {
      if (stops.delete(fn)) release(fn);
    }
  }
  function own(stop: Stop | null) {
    if (typeof stop !== "function") throw new Error("Missing loss callback");
    watch(stop);
    if (ended) throw new Error("Already retired");
  }
  return { active, watch, close, own };
}

function sane(at: SiteClock | null, prior?: SiteClock): at is SiteClock {
  return (
    !!at &&
    fixedRecord(at, ["origin", "wallMs", "tickMs"]) &&
    fixedRecord(at.origin, []) &&
    Number.isSafeInteger(at.wallMs) &&
    at.wallMs > 0 &&
    Number.isFinite(at.tickMs) &&
    at.tickMs >= 0 &&
    at.tickMs <= Number.MAX_SAFE_INTEGER &&
    (!prior ||
      (at.origin === prior.origin &&
        at.wallMs >= prior.wallMs &&
        at.tickMs >= prior.tickMs))
  );
}

function limit(at: SiteClock, wall: number) {
  const tick = at.tickMs + (wall - at.wallMs);
  if (
    !Number.isSafeInteger(wall) ||
    wall <= at.wallMs ||
    tick > Number.MAX_SAFE_INTEGER ||
    !Number.isFinite(tick) ||
    tick <= at.tickMs
  )
    throw new Error("Outside the original observation window");
  return tick;
}

function newer(h: SiteReceiptHead, p: SiteReceiptHead | null) {
  return (
    !p ||
    (h.revision > p.revision &&
      h.issuedAtMs >= p.issuedAtMs &&
      h.generation >= p.generation &&
      (h.generation !== p.generation ||
        (h.refs.length === p.refs.length &&
          h.refs.every((r, i) => r === p.refs[i]))))
  );
}

function matchesRefs(candidate: unknown, refs: readonly string[]): boolean {
  if (
    !Array.isArray(candidate) ||
    candidate.length !== refs.length ||
    !Object.isFrozen(candidate) ||
    Reflect.ownKeys(candidate).length !== refs.length + 1
  )
    return false;
  return refs.every((r, i) => {
    const d = Object.getOwnPropertyDescriptor(candidate, String(i));
    return d?.enumerable === true && "value" in d && d.value === r;
  });
}

interface SnapshotAuthority {
  readonly pins: SitePins;
  readonly head: SiteReceiptHead;
  readonly until: number;
  readonly current: () => boolean;
  readonly at: () => SiteClock | null;
  readonly start: SiteClock;
  readonly sha256: (text: string) => string;
}

function snapshotResolvers<T extends SiteProjection>(
  authority: SnapshotAuthority,
  view: T,
  readCurrent: () => T | null
): Resolvers<T> | null {
  const { pins, head, until, current, at, start, sha256 } = authority;
  if (
    !fixedRecord(view) ||
    view.network !== "6529.io" ||
    view.waveId !== pins.waveId ||
    view.legacyId !== pins.waveUuid ||
    view.networkId !== pins.networkId ||
    view.policyHash !== pins.policyHash ||
    !Number.isSafeInteger(view.validUntilMs) ||
    view.validUntilMs > until ||
    view.validUntilMs <= head.issuedAtMs ||
    !matchesRefs(view.refs, head.refs)
  )
    return null;
  const untilTick = limit(start, view.validUntilMs);
  let retired = false;
  // Calling the host can synchronously retire this same projection.
  const stillBound = () => !retired;
  let checking = false;
  const live = () => {
    if (retired || checking) {
      retired = true;
      return false;
    }
    checking = true;
    try {
      if (current() && readCurrent() === view && stillBound()) {
        const t = at();
        if (
          t &&
          t.wallMs < view.validUntilMs &&
          t.tickMs < untilTick &&
          current() &&
          stillBound()
        )
          return true;
      }
    } catch {
      /* A failed owner check retires this projection. */
    } finally {
      checking = false;
    }
    retired = true;
    return false;
  };
  if (!live()) return null;
  return Object.freeze({
    // Computes the pseudonym for checking an actual signed Post and its
    // opted reference locally. A wallet alone cannot show membership.
    resolvePrincipal(candidate: T, wallet: string) {
      if (candidate !== view || !live() || head.refs.length === 0) return null;
      try {
        const principal = sha256(
          sitePublisherPayload(pins.epochId, pins.waveUuid, wallet)
        );
        return isSiteWord(principal) && live() ? principal : null;
      } catch {
        return null;
      }
    },
    hasSiteReference(candidate: T, reference: string) {
      return (
        candidate === view && live() && head.refs.includes(reference) && live()
      );
    },
  });
}

// The worker persists and enforces the generation across sessions. Locally,
// preserve the original login episode and its high-water mark across a
// consumer replacement. Recreating a reader must not buy time.
type Episode = {
  engine: object;
  pins: SitePins;
  start: SiteClock;
  until: number;
  last: SiteClock;
  cutoff: number;
  head: SiteReceiptHead | null;
  active: boolean;
};
const episodes = new WeakMap<object, Episode>();
const spent = new WeakSet<SiteObserverHost>();

function episodeFor(host: SiteObserverHost, selection: SiteSelection) {
  const { session, pins } = selection;
  const { sessionStart: start, sessionUntilMs: until, engine } = host;
  if (
    !sane(start) ||
    !fixedRecord(engine) ||
    engine === session ||
    !Number.isSafeInteger(until) ||
    until <= start.wallMs
  )
    return null;
  const old = episodes.get(session);
  if (old) {
    if (
      old.active ||
      old.engine !== engine ||
      old.pins !== pins ||
      old.start.origin !== start.origin ||
      old.start.wallMs !== start.wallMs ||
      old.start.tickMs !== start.tickMs ||
      old.until !== until
    )
      return null;
    old.active = true;
    return old;
  }
  const episode: Episode = {
    engine,
    pins,
    start,
    until,
    last: start,
    cutoff: limit(start, Math.min(until, pins.expiresAtMs)),
    head: null,
    active: true,
  };
  episodes.set(session, episode);
  return episode;
}

type Lifetime = ReturnType<typeof lifetime>;
interface Reading {
  readonly selection: SiteSelection;
  readonly owner: Lifetime;
  readonly episode: Episode;
  readonly host: SiteObserverHost;
  readonly end: number;
}
interface Observer extends Reading {
  clockMismatch: boolean;
  readonly digest: (text: string) => string;
  readonly sample: () => SiteClock | null;
  readonly slot: { current: SiteObservation | null };
}

function pairedClock({ selection, owner, episode, host, end }: Reading) {
  const { pins, session } = selection;
  const origin =
    pins.origin === "6529 Desktop"
      ? "http://localhost:6529"
      : "https://6529.io";
  let checking = false;
  function sample(): SiteClock | null {
    if (!owner.active()) return null;
    if (checking) {
      owner.close();
      return null;
    }
    checking = true;
    try {
      if (
        globalThis.location.origin !== origin ||
        !episode.active ||
        host.engine !== episode.engine ||
        host.current() !== true ||
        host.direct() !== session ||
        !owner.active()
      )
        throw new Error("Lost direct account");
      const at = host.clock();
      if (
        !sane(at, episode.last) ||
        at.wallMs < pins.notBeforeMs ||
        at.wallMs >= end ||
        at.tickMs >= episode.cutoff ||
        !owner.active()
      )
        throw new Error("Lost original clock");
      episode.last = at;
      episode.cutoff = Math.min(episode.cutoff, limit(at, end));
      return at;
    } catch {
      owner.close();
      return null;
    } finally {
      checking = false;
    }
  }

  return sample;
}

function currentRow({ slot }: Observer) {
  const row = slot.current;
  return row && row.current() && slot.current === row ? row : null;
}

function openAttempt(
  observer: Observer,
  signal: AbortSignal,
  attempt: Lifetime
) {
  const { owner, episode, host, sample, end, slot } = observer;
  const before = slot.current;
  if (before && currentRow(observer) !== before) return null;
  const start = sample();
  if (!start || !episode.active) return null;
  const stop = new AbortController();
  const cancelled = new Promise<null>((resolve) => {
    attempt.own(() => {
      stop.abort();
      resolve(null);
    });
  });
  attempt.own(owner.watch(attempt.close));
  signal.addEventListener("abort", attempt.close, { once: true });
  attempt.own(() => signal.removeEventListener("abort", attempt.close));
  const deadline = Math.min(end, start.wallMs + 10_000);
  const ticks = Math.min(episode.cutoff, limit(start, deadline));
  attempt.own(host.arm(deadline, ticks, attempt.close));
  const within = () => {
    const t = sample();
    return (
      !!t &&
      t.wallMs < deadline &&
      t.tickMs < ticks &&
      owner.active() &&
      !signal.aborted
    );
  };
  const check = () =>
    attempt.active() &&
    !signal.aborted &&
    slot.current === before &&
    (!before || currentRow(observer) === before) &&
    within() &&
    attempt.active();

  return { before, start, stop, cancelled, check, within, attempt };
}

type Attempt = NonNullable<ReturnType<typeof openAttempt>>;

function installRow(
  observer: Observer,
  request: Attempt,
  head: SiteReceiptHead,
  finish: SiteClock
): SiteObservation | null {
  const {
    owner,
    episode,
    host,
    sample,
    end,
    slot,
    digest,
    selection: { pins },
  } = observer;
  const { before, start, attempt, check, within } = request;
  const until = Math.min(end, head.expiresAtMs, start.wallMs + SITE_MAX_AGE_MS);
  const cutoff = Math.min(
    episode.cutoff,
    limit(start, until),
    limit(finish, until)
  );
  const rowLife = lifetime();
  let claimed = false;
  try {
    const valid = (): boolean => {
      if (!rowLife.active() || slot.current !== row || !owner.active())
        return false;
      const now = sample();
      if (
        now &&
        now.wallMs < until &&
        now.tickMs < cutoff &&
        slot.current === row &&
        rowLife.active()
      )
        return true;
      if (slot.current === row) owner.close();
      return false;
    };
    const row: SiteObservation = Object.freeze({
      head,
      requested: start,
      validUntilMs: until,
      current: valid,
      watch: rowLife.watch,
      bindSnapshot<T extends SiteProjection>(
        view: T,
        readCurrent: () => T | null
      ) {
        try {
          return snapshotResolvers(
            {
              pins,
              head,
              until,
              current: valid,
              at: sample,
              start,
              sha256: digest,
            },
            view,
            readCurrent
          );
        } catch {
          return null;
        }
      },
      close() {
        if (slot.current === row) owner.close();
        rowLife.close();
      },
    });
    rowLife.own(host.arm(until, cutoff, row.close));
    if (!check() || !rowLife.active()) return null;
    // Never expose new membership until every old watcher has retired.
    slot.current = null;
    before?.close();
    if (!attempt.active() || !rowLife.active() || !within()) return null;
    // Both old-view watchers and abort listeners can take time or
    // cancel ownership. Finish them before making the new row visible.
    attempt.close();
    if (!within() || !rowLife.active()) return null;
    episode.head = head;
    slot.current = row;
    claimed = true;
    return row;
  } finally {
    if (!claimed) rowLife.close();
  }
}

function reader(observer: Observer) {
  const { owner, selection, episode, host, sample, digest } = observer;
  let busy = false;
  return async function observe(
    signal: AbortSignal
  ): Promise<SiteObservation | null> {
    if (busy || !owner.active() || signal.aborted) return null;
    busy = true;
    const attempt = lifetime();
    let delivered = false;
    try {
      const request = openAttempt(observer, signal, attempt);
      if (!request) return null;
      const { start, stop, cancelled, check, within } = request;
      if (!check()) return null;
      const challenge = freshSiteChallenge();
      if (!check()) return null;
      const answer = await Promise.race([
        host.request(challenge, stop.signal),
        cancelled,
      ]);
      if (!check() || !answer) return null;
      const head = await Promise.race([
        verifySiteHead(selection, challenge, answer, check, digest),
        cancelled,
      ]);
      if (!head || !check() || !newer(head, episode.head)) return null;
      const finish = sample();
      if (!finish) return null;
      if (head.issuedAtMs < start.wallMs || head.issuedAtMs > finish.wallMs) {
        // Only report a time mismatch for a verified response to this request.
        observer.clockMismatch = true;
        return null;
      }

      const next = installRow(observer, request, head, finish);
      if (!next?.current() || !within()) return null;
      delivered = true;
      return next;
    } catch {
      return null;
    } finally {
      attempt.close();
      if (!delivered) owner.close();
      busy = false;
    }
  };
}

export function createSiteVerifier(
  pins: SitePins,
  host: SiteObserverHost
): SiteVerifier | null {
  const owner = lifetime();
  let retained = false;
  try {
    if (!fixedRecord(host) || !fixedRecord(pins) || spent.has(host))
      return null;
    spent.add(host);
    owner.own(host.watch(owner.close));

    if (typeof host.sha256 !== "function") return null;
    const digest = (text: string) => host.sha256(text);
    const session = host.direct();
    if (!session || !owner.active()) return null;
    const selection: SiteSelection = Object.freeze({ pins, session });
    if (!validSiteSelection(selection) || !owner.active()) return null;
    const episode = episodeFor(host, selection);
    if (!episode) return null;
    owner.own(() => {
      episode.active = false;
    });
    const end = Math.min(episode.until, pins.expiresAtMs);

    const reading = { selection, owner, episode, host, end };
    const sample = pairedClock(reading);
    const observer: Observer = {
      ...reading,
      clockMismatch: false,
      sample,
      digest,
      slot: { current: null },
    };
    if (!sample()) return null;
    owner.own(host.arm(end, episode.cutoff, owner.close));
    owner.own(() => {
      const old = observer.slot.current;
      observer.slot.current = null;
      old?.close();
    });
    if (!sample()) return null;
    const verifier = Object.freeze({
      get clockMismatch() {
        return observer.clockMismatch;
      },
      observe: reader(observer),
      current: () => currentRow(observer),
      watch: owner.watch,
      close: owner.close,
    });
    retained = true;
    return verifier;
  } catch {
    return null;
  } finally {
    if (!retained) owner.close();
  }
}
