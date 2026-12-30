import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { WaveDropsScrollControlsUnreadButton } from "@/components/waves/drops/WaveDropsScrollControlsUnreadButton";

function renderUnread() {
  const onScrollToUnread = jest.fn();
  const onDismissUnread = jest.fn();
  render(
    <WaveDropsScrollControlsUnreadButton
      unreadDividerSerialNo={42}
      unreadCount={3}
      isPointingUp={false}
      isCombined={false}
      combinedWidthClassName="tw-w-20"
      roundedClassName="tw-rounded-full"
      onScrollToUnread={onScrollToUnread}
      onDismissUnread={onDismissUnread}
    />
  );

  const jump = screen.getByRole("button", {
    name: "Scroll to first unread message",
  });
  const dismiss = screen.getByRole("button", { name: "Dismiss" });
  return { jump, dismiss, onScrollToUnread, onDismissUnread };
}

function swipeRight(jump: HTMLElement) {
  fireEvent.touchStart(jump, { touches: [{ clientX: 10 }] });
  fireEvent.touchMove(jump, { touches: [{ clientX: 40 }] });
}

describe("WaveDropsScrollControlsUnreadButton", () => {
  it("keeps both unread actions visible and operable without hover", async () => {
    const user = userEvent.setup();
    const { jump, dismiss, onScrollToUnread, onDismissUnread } = renderUnread();
    expect(jump).not.toHaveClass("tw-opacity-50");
    expect(dismiss).not.toHaveClass("tw-hidden");
    expect(dismiss).not.toHaveClass("tw-opacity-0");

    await user.click(jump);
    expect(onScrollToUnread).toHaveBeenCalledWith(42);
    expect(onDismissUnread).not.toHaveBeenCalled();
    await user.click(dismiss);
    expect(onDismissUnread).toHaveBeenCalledTimes(1);
    expect(onScrollToUnread).toHaveBeenCalledTimes(1);
  });

  it("restores a cancelled swipe and leaves the next tap available", () => {
    const { jump, onDismissUnread, onScrollToUnread } = renderUnread();
    swipeRight(jump);
    expect(jump.style.opacity).toBe("0");
    expect(jump.style.transform).toBe("translateX(30px)");
    fireEvent.touchCancel(jump);
    expect(jump.style.opacity).toBe("1");
    expect(jump.style.transform).toBe("translateX(0px)");
    fireEvent.touchStart(jump, { touches: [{ clientX: 10 }] });
    fireEvent.touchEnd(jump, { touches: [] });
    fireEvent.click(jump);
    expect(onScrollToUnread).toHaveBeenCalledWith(42);
    expect(onDismissUnread).not.toHaveBeenCalled();
  });

  it("cancels a second touch outside the jump and allows a fresh swipe", () => {
    const { jump, dismiss, onDismissUnread, onScrollToUnread } = renderUnread();
    swipeRight(jump);
    fireEvent.touchStart(dismiss, {
      touches: [{ clientX: 40 }, { clientX: 80 }],
    });
    fireEvent.touchEnd(jump, { touches: [] });
    expect(onDismissUnread).not.toHaveBeenCalled();

    swipeRight(jump);
    fireEvent.touchEnd(jump, { touches: [] });
    fireEvent.click(jump);
    expect(onDismissUnread).toHaveBeenCalledTimes(1);
    expect(onScrollToUnread).not.toHaveBeenCalled();
  });

  it("lets the user abandon a mouse drag by leaving before release", () => {
    const { jump, onDismissUnread } = renderUnread();
    fireEvent.mouseDown(jump, { clientX: 10 });
    fireEvent.mouseMove(jump, { clientX: 40 });
    expect(jump.style.opacity).toBe("0");
    expect(jump.style.transform).toBe("translateX(30px)");
    fireEvent.mouseLeave(jump);
    fireEvent.mouseUp(jump);
    expect(onDismissUnread).not.toHaveBeenCalled();
    expect(jump.style.opacity).toBe("1");
    expect(jump.style.transform).toBe("translateX(0px)");
  });
});
