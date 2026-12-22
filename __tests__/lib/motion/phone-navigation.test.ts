import { animate, spring } from "framer-motion";
import { CONVERSATION_SPRING } from "@/lib/motion/conversation-spring";
import { createPhoneNavigationMotion } from "@/lib/motion/phone-navigation";
import { MOTION_SPRINGS } from "@/lib/motion/springs";

jest.mock("framer-motion", () => ({
  animate: jest.fn(),
  spring: jest.requireActual("framer-motion").spring,
}));

const originalWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;
const stop = jest.fn();
let motionPreference: MediaQueryList;

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 400,
  });
  motionPreference = Object.assign(new EventTarget(), {
    matches: false,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
  window.matchMedia = jest.fn().mockReturnValue(motionPreference);
  jest
    .mocked(animate)
    .mockReturnValue({ stop } as unknown as ReturnType<typeof animate>);
});

afterEach(() => {
  document.body.replaceChildren();
  window.matchMedia = originalMatchMedia;
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: originalWidth,
  });
});

function setup() {
  const page = document.createElement("div");
  const destination = document.createElement("div");
  const dim = document.createElement("div");
  destination.append(dim);
  document.body.append(destination, page);
  destination.scrollTop = 850;
  return {
    page,
    destination,
    dim,
    motion: createPhoneNavigationMotion(() => ({ page, destination, dim })),
  };
}

function options() {
  const call = jest.mocked(animate).mock.calls.at(-1);
  if (!call?.[2]) throw new Error("Expected a running navigation spring");
  return call[2];
}

function setupAppChat() {
  const layers = setup();
  const { page, destination, dim } = layers;
  page.dataset["phoneNavigationScreen"] = "conversation";
  destination.dataset["phoneNavigationScreen"] = "messages";
  const tracks = [page, destination, dim].map((element) => {
    const track = { cancel: jest.fn(), onfinish: null as (() => void) | null };
    const start = jest.fn(
      (_frames: PropertyIndexedKeyframes, _timing: KeyframeAnimationOptions) =>
        track
    );
    Object.defineProperty(element, "animate", { value: start });
    return { start, track };
  });
  layers.motion.commit(true);
  return { ...layers, tracks };
}

it("samples the spatial spring every 8 ms until the chat is within 0.1% of its destination", () => {
  // Pixel rest thresholds would cut a normalized spring short.
  const generator = spring({
    ...MOTION_SPRINGS.spatial.default,
    restDelta: 0.001,
    restSpeed: 0.01,
    keyframes: [0, 1],
  });
  const samples = [0];
  for (let ms = 8; ms <= 1000; ms += 8) {
    const position = generator.next(ms).value;
    if (position >= 0.999) {
      samples.push(1);
      break;
    }
    samples.push(Number(position.toFixed(5)));
  }
  expect(CONVERSATION_SPRING.samples).toEqual(samples);
  expect(CONVERSATION_SPRING.duration).toBe((samples.length - 1) * 8);
});

it("hands the whole chat slide to the browser and releases all three tracks together", () => {
  const { motion, page, destination, tracks } = setupAppChat();
  expect(animate).not.toHaveBeenCalled();
  const calls = tracks.map(({ start }) => start.mock.calls[0]!);
  const [frames, timing] = calls[0]!;
  expect(timing).toMatchObject({ duration: expect.any(Number), fill: "both" });
  expect(calls[1]![1]).toEqual(timing);
  expect(calls[2]![1]).toEqual(timing);
  expect(frames["transform"]).toBeInstanceOf(Array);
  const translations = frames["transform"] as string[];
  expect(translations.length).toBeGreaterThan(10);
  expect(translations[0]).toBe("translate3d(400px,0,0)");
  expect(translations.at(-1)).toBe("translate3d(0px,0,0)");
  expect(calls[1]![0]["transform"]).toHaveLength(translations.length);
  expect(calls[2]![0]["opacity"]).toHaveLength(translations.length);
  expect(motion.canCatch()).toBe(true);
  tracks[0]!.track.onfinish?.();
  for (const { track } of tracks) expect(track.cancel).toHaveBeenCalledTimes(1);
  expect(page.style.transform).toBe("");
  expect(destination.style.visibility).toBe("");
  expect(motion.canCatch()).toBe(false);
  motion.dispose();
});

it("stops a running chat entry when reduced motion is enabled", () => {
  const { motion, page, tracks } = setupAppChat();
  Object.defineProperty(motionPreference, "matches", { value: true });
  motionPreference.dispatchEvent(new Event("change"));
  for (const { track } of tracks) expect(track.cancel).toHaveBeenCalledTimes(1);
  expect(page.style.transform).toBe("");
  expect(motion.canCatch()).toBe(false);
  motion.dispose();
});

it("takes over a browser slide from the visible position during a swipe", () => {
  const { motion, page, tracks } = setupAppChat();
  const oldFinish = tracks[0]!.track.onfinish;
  const matrix = Object.getOwnPropertyDescriptor(
    globalThis,
    "DOMMatrixReadOnly"
  );
  Object.defineProperty(globalThis, "DOMMatrixReadOnly", {
    configurable: true,
    value: jest.fn(() => ({ m41: 125 })),
  });
  try {
    const gesture = motion.begin();
    expect(gesture?.origin).toBe(125);
    gesture?.move(40);
    oldFinish?.();
    expect(page.style.transform).toBe("translate3d(165px,0,0)");
    expect(
      tracks.every(({ track }) => track.cancel.mock.calls.length === 1)
    ).toBe(true);
    gesture?.end(false, 0, jest.fn());
    options().onComplete?.();
    expect(page.style.transform).toBe("");
  } finally {
    motion.dispose();
    if (matrix) Object.defineProperty(globalThis, "DOMMatrixReadOnly", matrix);
    else Reflect.deleteProperty(globalThis, "DOMMatrixReadOnly");
  }
});

it("reveals the real destination with depth without changing its reading position", () => {
  const { motion, page, destination, dim } = setup();
  const gesture = motion.begin();
  expect(gesture?.width).toBe(400);
  gesture?.move(100);
  expect(page.style.transform).toBe("translate3d(100px,0,0)");
  expect(destination.style.visibility).toBe("visible");
  expect(destination.style.opacity).toBe("1");
  expect(destination.style.transform).toBe("translate3d(-100px,0,0)");
  expect(destination.scrollTop).toBe(850);
  expect(Number(dim.style.opacity)).toBeCloseTo(0.09);
  expect(page.style.boxShadow).not.toBe("");
  motion.dispose();
});

it("carries release velocity and commits only once when the page reaches the edge", () => {
  const { motion } = setup();
  const navigate = jest.fn();
  const gesture = motion.begin();
  gesture?.move(120);
  gesture?.end(true, 1800, navigate);
  expect(animate).toHaveBeenLastCalledWith(
    120,
    400,
    expect.objectContaining({
      ...MOTION_SPRINGS.spatial.default,
      velocity: 1800,
    })
  );
  options().onUpdate?.(399.8);
  options().onComplete?.();
  expect(navigate).toHaveBeenCalledTimes(1);
  motion.commit(false);
});

it("cancels back to the same page and leaves the destination mounted", () => {
  const { motion, page, destination, dim } = setup();
  const navigate = jest.fn();
  const gesture = motion.begin();
  gesture?.move(110);
  gesture?.end(false, 0, navigate);
  options().onComplete?.();
  expect(navigate).not.toHaveBeenCalled();
  expect(page.style.transform).toBe("");
  expect(destination.style.visibility).toBe("");
  expect(destination.style.opacity).toBe("");
  expect(dim.style.opacity).toBe("");
  expect(dim.style.willChange).toBe("");
  expect(destination.isConnected).toBe(true);
  expect(destination.scrollTop).toBe(850);
  motion.dispose();
});

it("catches an in-flight Back and prevents its old completion from navigating", () => {
  const { motion, page } = setup();
  const navigate = jest.fn();
  expect(motion.canCatch()).toBe(false);
  motion.transition("back", navigate);
  const outgoing = options();
  outgoing.onUpdate?.(140);
  expect(motion.canCatch()).toBe(true);
  const gesture = motion.begin();
  expect(stop).toHaveBeenCalled();
  expect(gesture?.origin).toBe(140);
  gesture?.move(-20);
  expect(page.style.transform).toBe("translate3d(120px,0,0)");
  outgoing.onComplete?.();
  expect(navigate).not.toHaveBeenCalled();
  gesture?.end(false, -500, navigate);
  options().onComplete?.();
  expect(motion.canCatch()).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
  motion.dispose();
});

it("crossfades with reduced motion without translating, dimming or shadow", () => {
  Object.defineProperty(motionPreference, "matches", { value: true });
  const { motion, page, destination, dim } = setup();
  motion.transition("back", jest.fn());
  options().onUpdate?.(100);
  expect(page.style.transform).toBe("");
  expect(destination.style.transform).toBe("");
  expect(dim.style.opacity).toBe("0");
  expect(page.style.opacity).toBe("0.75");
  expect(destination.style.opacity).toBe("1");
  expect(page.style.boxShadow).toBe("");
  motion.dispose();
});

it.each(["chevron", "gesture"] as const)(
  "lets a superseding %s finish Back exactly once",
  (method) => {
    const { motion } = setup();
    const first = jest.fn();
    const second = jest.fn();
    motion.transition("back", first);
    const old = options();
    old.onUpdate?.(140);
    if (method === "gesture") {
      const caught = motion.begin();
      caught?.move(120);
      caught?.end(true, 500, second);
    } else motion.transition("back", second);
    old.onComplete?.();
    expect(first).not.toHaveBeenCalled();
    options().onUpdate?.(399.8);
    options().onComplete?.();
    expect(second).toHaveBeenCalledTimes(1);
    motion.commit(false);
    motion.dispose();
  }
);

it("honors reduced-motion changes during a drag and removes its listener on disposal", () => {
  const { motion, page, destination, dim } = setup();
  const removeListener = jest.spyOn(motionPreference, "removeEventListener");
  const gesture = motion.begin();
  gesture?.move(100);
  Object.defineProperty(motionPreference, "matches", {
    configurable: true,
    value: true,
  });
  motionPreference.dispatchEvent(new Event("change"));
  expect(page.style.transform).toBe("");
  expect(page.style.opacity).toBe("0.75");
  expect(page.style.boxShadow).toBe("");
  expect(destination.style.transform).toBe("");
  expect(dim.style.opacity).toBe("0");

  Object.defineProperty(motionPreference, "matches", { value: false });
  motionPreference.dispatchEvent(new Event("change"));
  expect(page.style.opacity).toBe("");
  expect(page.style.transform).toBe("translate3d(100px,0,0)");
  expect(page.style.boxShadow).not.toBe("");
  expect(Number(dim.style.opacity)).toBeCloseTo(0.09);
  motion.dispose();
  expect(removeListener).toHaveBeenCalledWith("change", expect.any(Function));
  removeListener.mockRestore();
});

it("opens over the same retained source and cleans its final motion styles", () => {
  const { motion, page, destination } = setup();
  const navigate = jest.fn();
  motion.transition("forward", navigate);
  expect(navigate).toHaveBeenCalledTimes(1);
  motion.commit(true);
  expect(page.style.transform).toBe("translate3d(400px,0,0)");
  expect(destination.style.transform).toBe("translate3d(0px,0,0)");
  options().onComplete?.();
  expect(page.style.transform).toBe("");
  expect(destination.style.transform).toBe("");
  expect(destination.scrollTop).toBe(850);
  motion.dispose();
});

it("starts entry with the loading page and never restarts it for a late header", async () => {
  const { motion, page, destination } = setup();
  motion.transition("forward", jest.fn());
  motion.commit(true);
  expect(animate).toHaveBeenLastCalledWith(400, 0, expect.any(Object));
  expect(page.style.visibility).toBe("");
  expect(destination.style.visibility).toBe("visible");
  expect(destination.style.transform).toBe("translate3d(0px,0,0)");

  options().onUpdate?.(150);
  page.append(document.createElement("header"));
  await Promise.resolve();
  expect(animate).toHaveBeenCalledTimes(1);
  expect(page.style.transform).toBe("translate3d(150px,0,0)");
  options().onComplete?.();
  expect(destination.style.visibility).toBe("");
  motion.dispose();
});

it.each(["dispose", "route change"] as const)(
  "clears a loading chat after %s without animating a stale page",
  async (interruption) => {
    const { motion, page, destination } = setup();
    motion.transition("forward", jest.fn());
    motion.commit(true);
    const entry = options();
    if (interruption === "dispose") motion.dispose();
    else motion.commit(false);

    page.append(document.createElement("header"));
    await Promise.resolve();
    entry.onUpdate?.(150);
    entry.onComplete?.();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(page.style.visibility).toBe("");
    expect(page.style.transform).toBe("");
    expect(destination.style.visibility).toBe("");
    motion.dispose();
  }
);

it("resets an interrupted entry before selecting another conversation", () => {
  const { motion, page, destination } = setup();
  motion.transition("forward", jest.fn());
  motion.commit(true);
  const entry = options();
  entry.onUpdate?.(100);
  page.dataset["phoneNavigationScreen"] = "conversation";
  const navigate = jest.fn();
  motion.transition("forward", navigate);
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(page.style.transform).toBe("");
  expect(destination.style.visibility).toBe("");
  entry.onUpdate?.(50);
  entry.onComplete?.();
  expect(page.style.transform).toBe("");
  const count = jest.mocked(animate).mock.calls.length;
  motion.commit(false);
  expect(animate).toHaveBeenCalledTimes(count);
  motion.dispose();
});

it("ignores an old touch release after a newer Back takes ownership", () => {
  const { motion, page } = setup();
  const oldTouch = motion.begin();
  oldTouch?.move(100);
  const navigate = jest.fn();
  motion.transition("back", navigate);
  const back = options();
  back.onUpdate?.(200);
  oldTouch?.move(20);
  oldTouch?.end(false, 0, jest.fn());
  expect(page.style.transform).toBe("translate3d(200px,0,0)");
  back.onComplete?.();
  expect(navigate).toHaveBeenCalledTimes(1);
  motion.dispose();
});
