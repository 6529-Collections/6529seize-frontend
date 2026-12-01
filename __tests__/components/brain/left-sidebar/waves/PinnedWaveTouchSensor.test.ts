import { PinnedWaveTouchSensor } from "@/components/brain/left-sidebar/waves/PinnedWaveTouchSensor";
import { triggerPinnedRowHaptic } from "@/helpers/pinned-row-haptics";

jest.mock("@/helpers/pinned-row-haptics", () => ({
  triggerPinnedRowHaptic: jest.fn(),
}));

function touchEvent(type: string, y: number, cancelable = true) {
  return Object.assign(new Event(type, { cancelable }), {
    touches: [{ clientX: 100, clientY: y, identifier: 1 }],
  });
}

afterEach(() => {
  document.dispatchEvent(new Event("touchcancel"));
  document.querySelector("[data-test-wave-row]")?.remove();
  jest.clearAllMocks();
  jest.useRealTimers();
});

function holdWaveRow() {
  jest.useFakeTimers();
  const row = document.createElement("div");
  row.setAttribute("data-test-wave-row", "");
  document.body.append(row);
  const callbacks = {
    onStart: jest.fn(),
    onMove: jest.fn(),
    onAbort: jest.fn(),
    onCancel: jest.fn(),
    onEnd: jest.fn(),
  };
  new PinnedWaveTouchSensor({
    active: "wave",
    activeNode: {
      id: "wave",
      key: "row",
      node: { current: row },
      activatorNode: { current: null },
      data: { current: undefined },
    },
    event: touchEvent("touchstart", 100),
    options: { delay: 200 },
    ...callbacks,
  });
  return { row, ...callbacks };
}

it.each(["touchend", "touchcancel"])(
  "lifts at the hold threshold and settles on %s without starting a drag",
  (eventType) => {
    const { row, onStart, onMove, onAbort, onEnd, onCancel } = holdWaveRow();

    jest.advanceTimersByTime(199);
    expect(row).not.toHaveAttribute("data-pin-holding");
    expect(triggerPinnedRowHaptic).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(row).toHaveAttribute("data-pin-holding");
    expect(triggerPinnedRowHaptic).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();

    const release = touchEvent(eventType, 100);
    document.dispatchEvent(release);
    expect(row).not.toHaveAttribute("data-pin-holding");
    expect(onAbort.mock.calls).toEqual([["wave"]]);
    expect(release.defaultPrevented).toBe(eventType === "touchend");
    expect(onEnd).toHaveBeenCalledTimes(eventType === "touchend" ? 1 : 0);
    expect(onCancel).toHaveBeenCalledTimes(eventType === "touchcancel" ? 1 : 0);
  }
);

it("leaves a tap alone when it ends before the hold threshold", () => {
  const { row, onStart, onEnd } = holdWaveRow();
  const tap = touchEvent("touchend", 100);
  document.dispatchEvent(tap);
  jest.advanceTimersByTime(200);

  expect(tap.defaultPrevented).toBe(false);
  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(triggerPinnedRowHaptic).not.toHaveBeenCalled();
  expect(onStart).not.toHaveBeenCalled();
  expect(onEnd).toHaveBeenCalledTimes(1);
});

it("does not lift after a quick scroll aborts the hold", () => {
  const { row, onStart, onCancel } = holdWaveRow();
  const scroll = touchEvent("touchmove", 125);
  document.dispatchEvent(scroll);

  jest.advanceTimersByTime(200);
  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(triggerPinnedRowHaptic).not.toHaveBeenCalled();
  expect(scroll.defaultPrevented).toBe(false);
  expect(onStart).not.toHaveBeenCalled();
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("settles immediately when the browser takes over scrolling after a hold", () => {
  const { row, onStart, onCancel } = holdWaveRow();
  jest.advanceTimersByTime(200);
  expect(row).toHaveAttribute("data-pin-holding");

  document.dispatchEvent(touchEvent("touchmove", 110, false));

  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(onStart).not.toHaveBeenCalled();
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("disarms the hold when the browser cancels the row's touch pointer", () => {
  const { row, onCancel } = holdWaveRow();
  row.dispatchEvent(
    Object.assign(new Event("pointercancel", { bubbles: true }), {
      pointerType: "touch",
    })
  );

  jest.advanceTimersByTime(200);
  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("aborts before lifting when a second finger touches the list", () => {
  const { row, onAbort, onCancel, onStart } = holdWaveRow();
  document.dispatchEvent(
    Object.assign(new Event("touchstart"), {
      touches: [{ identifier: 1 }, { identifier: 2 }],
    })
  );

  jest.advanceTimersByTime(200);

  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(triggerPinnedRowHaptic).not.toHaveBeenCalled();
  expect(onStart).not.toHaveBeenCalled();
  expect(onAbort.mock.calls).toEqual([["wave"]]);
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("cancels a started reorder if native scrolling takes over before release", () => {
  const { row, onStart, onMove, onAbort, onCancel, onEnd } = holdWaveRow();
  jest.advanceTimersByTime(200);
  document.dispatchEvent(touchEvent("touchmove", 110));
  expect(onStart).toHaveBeenCalledTimes(1);

  document.dispatchEvent(touchEvent("touchmove", 120, false));
  document.dispatchEvent(touchEvent("touchend", 120));

  expect(row).not.toHaveAttribute("data-pin-holding");
  expect(triggerPinnedRowHaptic).toHaveBeenCalledTimes(1);
  expect(onMove).toHaveBeenCalledTimes(1);
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onAbort).not.toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
});

it("claims the first small vertical movement after a hold before starting the drag", () => {
  const { row, onStart, onMove } = holdWaveRow();

  jest.advanceTimersByTime(650);
  const firstMove = touchEvent("touchmove", 104);
  document.dispatchEvent(firstMove);
  expect(firstMove.defaultPrevented).toBe(true);
  expect(onStart).not.toHaveBeenCalled();
  expect(onMove).not.toHaveBeenCalled();

  const dragMove = touchEvent("touchmove", 110);
  document.dispatchEvent(dragMove);
  expect(dragMove.defaultPrevented).toBe(true);
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(onMove).toHaveBeenCalledWith({ x: 100, y: 110 });
  expect(row).toHaveAttribute("data-pin-holding");
  expect(triggerPinnedRowHaptic).toHaveBeenCalledTimes(1);

  document.dispatchEvent(touchEvent("touchend", 110));
  expect(row).not.toHaveAttribute("data-pin-holding");
});
