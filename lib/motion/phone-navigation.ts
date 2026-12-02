import type { PhoneNavigationMotion } from "./phone-navigation-registry";
import { animate } from "framer-motion";
import { MOTION_SPRINGS } from "./springs";

const PHONE_ENTRY_READY_TIMEOUT_MS = 3000;

interface PhoneNavigationLayers {
  readonly page: HTMLElement;
  readonly destination: HTMLElement;
  readonly dim: HTMLElement;
}

function clearPhoneNavigationLayers(layers: PhoneNavigationLayers) {
  for (const element of [layers.page, layers.destination]) {
    element.style.removeProperty("transform");
    element.style.removeProperty("opacity");
    element.style.removeProperty("will-change");
    element.style.removeProperty("visibility");
    element.style.removeProperty("box-shadow");
  }
  layers.dim.style.removeProperty("opacity");
  layers.dim.style.removeProperty("will-change");
}

function paintPhoneNavigation(
  layers: PhoneNavigationLayers,
  position: number,
  width: number,
  reducedMotion: boolean
) {
  if (reducedMotion) {
    layers.page.style.removeProperty("transform");
    layers.page.style.opacity = String(1 - position / width);
    layers.destination.style.removeProperty("transform");
    layers.dim.style.opacity = "0";
    return;
  }
  const progress = position / width;
  layers.page.style.transform = `translate3d(${position}px,0,0)`;
  layers.destination.style.transform = `translate3d(${((progress - 1) * width) / 3}px,0,0)`;
  layers.dim.style.opacity = String((1 - progress) * 0.12);
}

function applyMotionPreference(
  layers: PhoneNavigationLayers,
  reducedMotion: boolean
) {
  layers.page.style.willChange = reducedMotion ? "opacity" : "transform";
  layers.page.style.boxShadow = reducedMotion
    ? ""
    : "-6px 0 22px rgb(0 0 0 / 0.28)";
}

/** One compositor position drives the page, its real destination and depth. */
export function createPhoneNavigationMotion(
  getLayers: () => PhoneNavigationLayers | null
): PhoneNavigationMotion {
  let animation: ReturnType<typeof animate> | null = null;
  let layers: PhoneNavigationLayers | null = null;
  let position = 0;
  let width = 0;
  let generation = 0;
  let entering = false;
  let cancelEntryWait: (() => void) | null = null;
  const entryFocus = new WeakMap<HTMLElement, HTMLElement>();

  const motionPreference = globalThis.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  const reducedMotion = () => motionPreference.matches;

  const stop = () => {
    generation += 1;
    cancelEntryWait?.();
    cancelEntryWait = null;
    animation?.stop();
    animation = null;
  };

  const clear = () => {
    if (!layers) return;
    clearPhoneNavigationLayers(layers);
    layers = null;
    position = 0;
  };

  const prepare = () => {
    const next = getLayers();
    if (!next) return false;
    if (layers?.page !== next.page || layers.destination !== next.destination) {
      clear();
      layers = next;
    }
    width = next.page.getBoundingClientRect().width || globalThis.innerWidth;
    next.destination.style.visibility = "visible";
    // Descendant visibility rules must not reveal an inactive retained screen.
    // Reveal its entire composited subtree only for the navigation motion.
    next.destination.style.opacity = "1";
    applyMotionPreference(next, reducedMotion());
    next.destination.style.willChange = "transform";
    next.dim.style.willChange = "opacity";
    return true;
  };

  const paint = (value: number) => {
    if (!layers) return;
    position = Math.max(0, Math.min(width, value));
    paintPhoneNavigation(layers, position, width, reducedMotion());
  };

  const settle = (
    destination: number,
    velocity: number,
    finish: () => void
  ) => {
    stop();
    const released = generation;
    let finished = false;
    const complete = () => {
      if (finished || released !== generation) return;
      finished = true;
      paint(destination);
      finish();
    };
    animation = animate(position, destination, {
      ...(reducedMotion()
        ? MOTION_SPRINGS.effects
        : MOTION_SPRINGS.spatial.default),
      velocity,
      onUpdate: (value) => {
        if (released !== generation || finished) return;
        paint(value);
        // Clip the invisible spring tail, including overshoot, at either edge.
        if (Math.abs(position - destination) < 0.5) complete();
      },
      onComplete: complete,
    });
  };

  const onMotionPreferenceChange = () => {
    if (!layers) return;
    layers.page.style.removeProperty("opacity");
    applyMotionPreference(layers, reducedMotion());
    paint(position);
  };
  motionPreference.addEventListener("change", onMotionPreferenceChange);

  return {
    transition(direction, navigate) {
      if (direction === "forward") {
        const focused = document.activeElement;
        const source = focused?.closest<HTMLElement>(
          "[data-phone-navigation-screen]"
        );
        if (focused instanceof HTMLElement && source)
          entryFocus.set(source, focused);
        stop();
        if (
          getLayers()?.page.dataset["phoneNavigationScreen"] === "conversation"
        ) {
          entering = false;
          clear();
          navigate();
          return true;
        }
        entering = true;
        navigate();
        return true;
      }
      if (!prepare()) return false;
      entering = false;
      settle(width, 0, navigate);
      return true;
    },
    canCatch() {
      return animation !== null && position > 0;
    },
    begin() {
      stop();
      entering = false;
      if (!prepare()) return null;
      const origin = position;
      const started = generation;
      paint(position);
      return {
        origin,
        width,
        move(distance) {
          if (started !== generation) return;
          if (!reducedMotion()) paint(origin + distance);
        },
        end(committed, velocity, navigate) {
          if (started !== generation) return;
          settle(committed ? width : 0, velocity, committed ? navigate : clear);
        },
      };
    },
    commit(isEntering, entryReadySelector) {
      stop();
      const animateEntry = entering || isEntering;
      const restoreFocus =
        !animateEntry && layers
          ? entryFocus.get(layers.destination)
          : undefined;
      entering = false;
      clear();
      if (restoreFocus?.isConnected)
        restoreFocus.focus({ preventScroll: true });
      if (!animateEntry || !prepare()) return;
      paint(width);
      const page = layers?.page;
      if (
        !entryReadySelector ||
        !page ||
        page.querySelector(entryReadySelector)
      ) {
        settle(0, 0, clear);
        return;
      }

      // Keep the retained list still until the incoming screen has its top bar.
      page.style.visibility = "hidden";
      const observer = new MutationObserver(() => {
        if (!page.querySelector(entryReadySelector) || !prepare()) return;
        page.style.removeProperty("visibility");
        paint(width);
        settle(0, 0, clear);
      });
      observer.observe(page, { childList: true, subtree: true });
      const timeout = globalThis.setTimeout(() => {
        // A slow or failed route can still show its own loading or error UI.
        stop();
        clear();
      }, PHONE_ENTRY_READY_TIMEOUT_MS);
      cancelEntryWait = () => {
        observer.disconnect();
        globalThis.clearTimeout(timeout);
      };
    },
    dispose() {
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
      stop();
      clear();
    },
  };
}
