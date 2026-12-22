import type { PhoneNavigationMotion } from "./phone-navigation-registry";
import { animate } from "framer-motion";
import { sampleConversationSpring } from "./conversation-spring";
import { MOTION_SPRINGS } from "./springs";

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

// Give the browser all three tracks up front. Mounting messages can take
// several frames, especially when the timeline measures a new batch of rows.
function animateMessageEntry(
  { page, destination, dim }: PhoneNavigationLayers,
  width: number
) {
  const { samples, duration } = sampleConversationSpring();
  const timing = { duration, fill: "both" } as const;
  const slide = (element: HTMLElement, from: number, to: number) =>
    element.animate(
      {
        transform: samples.map(
          (p) => `translate3d(${from + (to - from) * p}px,0,0)`
        ),
      },
      timing
    );
  return [
    slide(page, width, 0),
    slide(destination, 0, -width / 3),
    dim.animate({ opacity: samples.map((p) => p * 0.12) }, timing),
  ] as const;
}

export function createPhoneNavigationMotion(
  getLayers: () => PhoneNavigationLayers | null
): PhoneNavigationMotion {
  let animation: ReturnType<typeof animate> | null = null;
  let entry: ReturnType<typeof animateMessageEntry> | null = null;
  let layers: PhoneNavigationLayers | null = null;
  let position = 0;
  let width = 0;
  let generation = 0;
  let entering = false;
  const entryFocus = new WeakMap<HTMLElement, HTMLElement>();

  const motionPreference = globalThis.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  const reducedMotion = () => motionPreference.matches;

  const stop = () => {
    generation += 1;
    animation?.stop();
    animation = null;
    if (entry) {
      entry[0].onfinish = null;
      for (const track of entry) track.cancel();
      entry = null;
    }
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
    if (entry) {
      stop();
      clear();
      return;
    }
    layers.page.style.removeProperty("opacity");
    applyMotionPreference(layers, reducedMotion());
    paint(position);
  };
  motionPreference.addEventListener("change", onMotionPreferenceChange);

  const catchEntry = () => {
    if (!entry || !layers) return;
    // Sample the displayed translation before handing control to Back.
    const transform = getComputedStyle(layers.page).transform;
    const x = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
    stop();
    paint(x);
  };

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
      catchEntry();
      if (!prepare()) return false;
      entering = false;
      settle(width, 0, navigate);
      return true;
    },
    canCatch() {
      return (entry !== null || animation !== null) && position > 0;
    },
    begin() {
      catchEntry();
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
    commit(isEntering) {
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
      if (
        layers?.page.dataset["phoneNavigationScreen"] === "conversation" &&
        layers.destination.dataset["phoneNavigationScreen"] === "messages" &&
        !reducedMotion() &&
        typeof layers.page.animate === "function"
      ) {
        const tracks = animateMessageEntry(layers, width);
        entry = tracks;
        tracks[0].onfinish = () => {
          if (entry !== tracks) return;
          stop();
          clear();
        };
        return;
      }
      settle(0, 0, clear);
    },
    dispose() {
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
      stop();
      clear();
    },
  };
}
