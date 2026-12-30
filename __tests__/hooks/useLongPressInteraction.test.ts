import {
  act,
  createEvent,
  fireEvent,
  render,
  renderHook,
} from "@testing-library/react";
import { createElement } from "react";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";

jest.useFakeTimers();

type Options = NonNullable<Parameters<typeof useLongPressInteraction>[0]>;

function TouchTarget(props: Options) {
  const { isActive, longPressTriggered, touchHandlers } =
    useLongPressInteraction(props);
  return createElement("button", {
    type: "button",
    "aria-pressed": isActive,
    "data-triggered": longPressTriggered,
    ...touchHandlers,
  });
}

function setup(options: Options = {}) {
  const onInteractionStart = jest.fn();
  const target = (hasTouchScreen: boolean) =>
    createElement(TouchTarget, {
      ...options,
      hasTouchScreen,
      onInteractionStart,
    });
  const view = render(target(options.hasTouchScreen ?? true));
  return {
    button: view.getByRole("button"),
    onInteractionStart,
    enable: (enabled: boolean) => view.rerender(target(enabled)),
    unmount: view.unmount,
  };
}

const finger = { clientX: 100, clientY: 100 };
const oneFinger = { touches: [finger] };
const twoFingers = { touches: [finger, { clientX: 102, clientY: 100 }] };

function waitForHold(duration = 600) {
  act(() => {
    jest.advanceTimersByTime(duration);
  });
}

describe("useLongPressInteraction", () => {
  afterEach(() => {
    jest.clearAllTimers();
  });

  it("initializes with correct default values", () => {
    const { result } = renderHook(() => useLongPressInteraction());
    expect(result.current.isActive).toBe(false);
    expect(result.current.longPressTriggered).toBe(false);
    expect(result.current.touchHandlers).toBeDefined();
  });

  it("does not trigger on touch when hasTouchScreen is false", () => {
    const { button, onInteractionStart } = setup({ hasTouchScreen: false });
    fireEvent.touchStart(button, oneFinger);
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it("triggers a single press and resets only the trigger on release", () => {
    const { button, onInteractionStart } = setup({ longPressDuration: 500 });
    fireEvent.touchStart(button, oneFinger);
    waitForHold(500);
    expect(onInteractionStart).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("data-triggered", "true");

    fireEvent.touchEnd(button);
    expect(button).toHaveAttribute("data-triggered", "false");
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it.each([true, false])(
    "keeps a completed hold active on movement with preventDefault=%s",
    (preventDefault) => {
      const { button } = setup({ preventDefault });
      fireEvent.touchStart(button, oneFinger);
      waitForHold();
      const move = createEvent.touchMove(button, {
        cancelable: true,
        touches: [{ clientX: 140, clientY: 100 }],
      });
      const prevent = jest.spyOn(move, "preventDefault");
      fireEvent(button, move);
      expect(prevent).toHaveBeenCalledTimes(preventDefault ? 1 : 0);
      expect(button).toHaveAttribute("aria-pressed", "true");
      fireEvent.touchEnd(button);
    }
  );

  it("cancels a long press beyond the movement threshold", () => {
    const { button, onInteractionStart } = setup({ moveThreshold: 10 });
    fireEvent.touchStart(button, oneFinger);
    fireEvent.touchMove(button, { touches: [{ clientX: 120, clientY: 100 }] });
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it("allows a small movement", () => {
    const { button, onInteractionStart } = setup({ moveThreshold: 10 });
    fireEvent.touchStart(button, oneFinger);
    fireEvent.touchMove(button, { touches: [{ clientX: 105, clientY: 103 }] });
    waitForHold();
    expect(onInteractionStart).toHaveBeenCalledTimes(1);
  });

  it("clears the timer and resets state on touch end", () => {
    const { button, onInteractionStart } = setup();
    fireEvent.touchStart(button, oneFinger);
    fireEvent.touchEnd(button);
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("data-triggered", "false");
  });

  it.each(["touchEnd", "touchCancel"] as const)(
    "does not activate after a second finger and %s",
    (finish) => {
      const { button, onInteractionStart } = setup();
      fireEvent.touchStart(button, oneFinger);
      waitForHold(200);
      fireEvent.touchStart(button, twoFingers);
      fireEvent[finish](button);
      waitForHold();
      expect(onInteractionStart).not.toHaveBeenCalled();
      expect(button).toHaveAttribute("aria-pressed", "false");
    }
  );

  it.each(["touchStart", "touchMove"] as const)(
    "stops a pending hold when %s reports multiple touches",
    (handler) => {
      const { button, onInteractionStart } = setup();
      fireEvent.touchStart(button, oneFinger);
      fireEvent[handler](button, twoFingers);
      waitForHold();
      expect(onInteractionStart).not.toHaveBeenCalled();
      expect(button).toHaveAttribute("aria-pressed", "false");
    }
  );

  it("cancels when a second finger lands on a different element", () => {
    const { button, onInteractionStart } = setup();
    fireEvent.touchStart(button, oneFinger);
    fireEvent.touchStart(document.body, twoFingers);
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("restarts the timer on a fresh press and clears it on disable or unmount", () => {
    const { button, onInteractionStart, enable, unmount } = setup();
    fireEvent.touchStart(button, oneFinger);
    waitForHold(300);
    fireEvent.touchStart(button, oneFinger);
    waitForHold(300);
    expect(onInteractionStart).not.toHaveBeenCalled();

    enable(false);
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();

    enable(true);
    fireEvent.touchStart(button, oneFinger);
    unmount();
    waitForHold();
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it("allows manual control of isActive state", () => {
    const { result } = renderHook(() => useLongPressInteraction());
    expect(result.current.isActive).toBe(false);
    act(() => {
      result.current.setIsActive(true);
    });
    expect(result.current.isActive).toBe(true);
  });
});
