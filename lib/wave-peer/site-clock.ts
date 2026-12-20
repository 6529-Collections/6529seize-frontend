// One local time origin per authenticated login. Capture clock() at that
// login and retain that exact mark. Do not recreate it on a later read,
// device association, component remount, or restoration from storage.
type Stop = () => void;
type Mark = Readonly<{ origin: object; wallMs: number; tickMs: number }>;

type SiteClockPort = Readonly<{
  clock(): Mark | null;
  arm(wallMs: number, tickMs: number, onLoss: Stop): Stop | null;
  watch(onLoss: Stop): Stop;
  close(): void;
}>;

function notify(stop: Stop) {
  try {
    stop();
  } catch {
    /* Finish retiring the other owners. */
  }
}

export function createSiteClock(): SiteClockPort | null {
  if (typeof window === "undefined" || typeof document === "undefined")
    return null;
  try {
    return bindPage(window, document);
  } catch {
    return null;
  }
}

function bindPage(page: Window, doc: Document): SiteClockPort | null {
  const timer = page.performance;
  const epoch = timer.timeOrigin;
  const origin = Object.freeze({});
  const listeners = new Set<Stop>();
  let last: Mark | null = null;
  let alive = true;
  const isAlive = () => alive;

  function close() {
    if (!alive) return;
    alive = false;
    notify(() => page.removeEventListener("pagehide", close));
    notify(() => page.removeEventListener("offline", close));
    notify(() => doc.removeEventListener("freeze", close));
    for (const callback of [...listeners]) {
      if (listeners.delete(callback)) notify(callback);
    }
  }

  function watch(onLoss: Stop): Stop {
    if (!alive) {
      notify(onLoss);
      return () => {};
    }
    const fire = () => onLoss();
    listeners.add(fire);
    return () => {
      listeners.delete(fire);
    };
  }

  function clock(): Mark | null {
    if (!alive) return null;
    try {
      const wallMs = Date.now();
      const tickMs = timer.now();
      if (
        page.document === doc &&
        page.performance === timer &&
        timer.timeOrigin === epoch &&
        page.navigator.onLine === true &&
        Number.isSafeInteger(wallMs) &&
        wallMs > 0 &&
        Number.isFinite(tickMs) &&
        tickMs >= 0 &&
        tickMs <= Number.MAX_SAFE_INTEGER &&
        (!last || (wallMs >= last.wallMs && tickMs >= last.tickMs)) &&
        isAlive()
      ) {
        last = Object.freeze({ origin, wallMs, tickMs });
        return last;
      }
    } catch {
      /* Missing clocks end the entire login observation. */
    }
    close();
    return null;
  }

  function arm(wall: number, tick: number, onLoss: Stop): Stop | null {
    if (
      !alive ||
      !Number.isSafeInteger(wall) ||
      wall <= 0 ||
      !Number.isFinite(tick) ||
      tick < 0 ||
      tick > Number.MAX_SAFE_INTEGER ||
      typeof onLoss !== "function"
    )
      return null;
    let id: number | undefined;
    let pending = true;
    const stillPending = () => pending;
    function cancel() {
      if (!pending) return;
      pending = false;
      listeners.delete(expire);
      if (id !== undefined) notify(() => page.clearTimeout(id));
    }
    function expire() {
      if (!pending) return;
      cancel();
      notify(onLoss);
    }
    function schedule() {
      if (!pending) return;
      id = undefined;
      const now = clock();
      if (!now || !stillPending()) return;
      const left = Math.min(wall - now.wallMs, tick - now.tickMs);
      if (left <= 0) {
        expire();
        return;
      }
      // Timers can fire early, be throttled, or have a signed 32-bit limit.
      // Never rebase the deadline. Each operation also checks both clocks.
      try {
        id = page.setTimeout(
          schedule,
          Math.min(2_147_483_647, Math.ceil(left))
        );
        if (!Number.isSafeInteger(id) || id < 0) expire();
      } catch {
        expire();
      }
    }
    listeners.add(expire);
    schedule();
    return stillPending() ? cancel : null;
  }

  try {
    if (!Number.isFinite(epoch) || epoch <= 0) return null;
    page.addEventListener("pagehide", close);
    page.addEventListener("offline", close);
    doc.addEventListener("freeze", close);
    return clock() ? Object.freeze({ clock, arm, watch, close }) : null;
  } catch {
    close();
    return null;
  }
}
