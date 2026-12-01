import { TouchSensor, type Activators, type SensorProps } from "@dnd-kit/core";
import type { TouchEvent as ReactTouchEvent } from "react";
import { triggerPinnedRowHaptic } from "@/helpers/pinned-row-haptics";

interface Options {
  readonly delay: number;
}

type Props = Pick<
  SensorProps<Options>,
  | "active"
  | "activeNode"
  | "event"
  | "options"
  | "onAbort"
  | "onCancel"
  | "onEnd"
  | "onMove"
  | "onStart"
>;

const DRAG_DISTANCE = 8;
const HOLD_ATTRIBUTE = "data-pin-holding";

/** Vertical movement after a hold starts reordering. Quick swipes can scroll or pin. */
export class PinnedWaveTouchSensor {
  autoScrollEnabled = true;
  private readonly props: Props;
  private readonly initial: { x: number; y: number; id: number };
  private readonly started = performance.now();
  private readonly row: HTMLElement | null;
  private readonly holdTimer: ReturnType<typeof globalThis.setTimeout>;
  private activated = false;
  private finished = false;

  static readonly activators: Activators<Options> = [
    {
      eventName: "onTouchStart",
      handler: ({ nativeEvent }: ReactTouchEvent) =>
        nativeEvent.touches.length === 1,
    },
  ];
  static setup() {
    return TouchSensor.setup();
  }

  constructor(props: Props) {
    this.props = props;
    const touch = (props.event as TouchEvent).touches[0]!;
    this.initial = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
    this.row = props.activeNode.node.current;
    // Give feedback for a stationary hold without starting a sortable drag.
    this.holdTimer = globalThis.setTimeout(this.lift, props.options.delay);
    document.addEventListener("touchmove", this.move, { passive: false });
    document.addEventListener("touchend", this.end, { passive: false });
    document.addEventListener("touchcancel", this.cancel);
    document.addEventListener("pointercancel", this.pointerCancel, true);
    document.addEventListener("touchstart", this.additionalTouch);
    document.addEventListener("keydown", this.keydown);
    globalThis.addEventListener("blur", this.cancel);
  }

  private readonly lift = () => {
    if (!this.row?.isConnected || this.row.hasAttribute(HOLD_ATTRIBUTE)) return;
    this.row.setAttribute(HOLD_ATTRIBUTE, "");
    triggerPinnedRowHaptic();
  };

  private readonly move = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (
      !touch ||
      event.touches.length !== 1 ||
      touch.identifier !== this.initial.id ||
      !event.cancelable
    ) {
      this.cancel();
      return;
    }
    const dx = Math.abs(touch.clientX - this.initial.x);
    const dy = Math.abs(touch.clientY - this.initial.y);
    if (!this.activated) {
      if (
        performance.now() - this.started < this.props.options.delay ||
        dx >= dy
      ) {
        if (Math.max(dx, dy) >= DRAG_DISTANCE) this.cancel();
        return;
      }
      if (dy < dx * 1.5) return;
      // Claim the first vertical move after a hold before native scrolling starts.
      event.preventDefault();
      if (dy < DRAG_DISTANCE) return;
      this.activated = true;
      this.lift();
      this.props.onStart(this.initial);
    } else {
      event.preventDefault();
    }
    this.props.onMove({ x: touch.clientX, y: touch.clientY });
  };

  private readonly additionalTouch = (event: TouchEvent) => {
    if (event.touches.length !== 1) this.cancel();
  };

  private readonly pointerCancel = (event: PointerEvent) => {
    // Native scrolling can cancel the pointer before the next touch event.
    if (
      event.pointerType === "touch" &&
      event.target instanceof Node &&
      this.row?.contains(event.target)
    ) {
      this.cancel();
    }
  };

  private readonly keydown = (event: KeyboardEvent) => {
    if (event.code === "Escape") this.cancel();
  };

  private detach() {
    this.finished = true;
    globalThis.clearTimeout(this.holdTimer);
    this.row?.removeAttribute(HOLD_ATTRIBUTE);
    document.removeEventListener("touchmove", this.move);
    document.removeEventListener("touchend", this.end);
    document.removeEventListener("touchcancel", this.cancel);
    document.removeEventListener("pointercancel", this.pointerCancel, true);
    document.removeEventListener("touchstart", this.additionalTouch);
    document.removeEventListener("keydown", this.keydown);
    globalThis.removeEventListener("blur", this.cancel);
    if (!this.activated) this.props.onAbort(this.props.active);
  }

  private readonly end = (event: TouchEvent) => {
    if (this.finished) return;
    // Releasing a lifted row in place should not also open its link.
    if (!this.activated && this.row?.hasAttribute(HOLD_ATTRIBUTE)) {
      event.preventDefault();
    }
    this.detach();
    this.props.onEnd();
  };

  private readonly cancel = () => {
    if (this.finished) return;
    this.detach();
    this.props.onCancel();
  };
}
