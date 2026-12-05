import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { CompactMenu } from "@/components/compact-menu";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useRef, useState } from "react";

jest.mock("@/hooks/useIsMobileLayoutViewport");
jest.mock("@/hooks/useIsTouchDevice");

const mockedUseIsMobileLayoutViewport = jest.mocked(useIsMobileLayoutViewport);
const mockedUseIsTouchDevice = jest.mocked(useIsTouchDevice);

describe("MobileWrapperDialog", () => {
  const defaultProps = {
    isOpen: false,
    onClose: jest.fn(),
    children: <div data-testid="child-content">Child Content</div>,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseIsMobileLayoutViewport.mockReturnValue(false);
    mockedUseIsTouchDevice.mockReturnValue(false);
  });

  const fireTouch = (
    element: Element,
    type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
    clientY: number | null = 0,
    clientX = 0
  ) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const touch = clientY === null ? null : { clientX, clientY };
    const touches = type === "touchend" || !touch ? [] : [touch];
    Object.assign(touches, {
      item: (index: number) => touches[index] ?? null,
    });
    Object.defineProperty(event, "touches", {
      value: touches,
    });
    Object.defineProperty(event, "changedTouches", {
      value: Object.assign(touch ? [touch] : [], {
        item: (index: number) => (index === 0 ? touch : null),
      }),
    });
    fireEvent(element, event);
  };

  it("lets Escape return within a sheet while Close dismisses the whole sheet", async () => {
    const onEscape = jest.fn();
    const onClose = jest.fn();
    render(
      <MobileWrapperDialog
        isOpen
        title="Notifications"
        onClose={onClose}
        onEscape={onEscape}
      >
        <button>Choice</button>
      </MobileWrapperDialog>
    );
    screen.getByRole("button", { name: "Choice" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe("rendering", () => {
    it.each([false, true])(
      "keeps the explicit content target when title focus is %s",
      async (focusTitleOnOpen) => {
        const initialFocusRef = createRef<HTMLInputElement>();
        render(
          <MobileWrapperDialog
            isOpen
            title="Add post"
            onClose={jest.fn()}
            initialFocusRef={initialFocusRef}
            focusTitleOnOpen={focusTitleOnOpen}
          >
            <input aria-label="Message" ref={initialFocusRef} />
          </MobileWrapperDialog>
        );
        const focusTitle = jest.spyOn(
          screen.getByRole("heading", { name: "Add post" }),
          "focus"
        );
        act(() => screen.getByRole("dialog", { name: "Add post" }).focus());
        await act(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve())
            )
        );
        await waitFor(() =>
          expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus()
        );
        expect(focusTitle).not.toHaveBeenCalled();
      }
    );
    it("supports an optional subtitle without changing the shared close control", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen
          title="Add post"
          subtitle="to My Curation"
        />
      );
      const dialog = screen.getByRole("dialog", { name: "Add post" });
      expect(dialog).toHaveAccessibleDescription("to My Curation");
      expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    });
    it("does not render children when closed", () => {
      render(<MobileWrapperDialog {...defaultProps} isOpen={false} />);

      expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();
    });

    it("renders children when open", () => {
      render(<MobileWrapperDialog {...defaultProps} isOpen={true} />);

      const content = screen.getByTestId("child-content").parentElement;

      expect(content).toHaveClass("tw-pt-4", "tw-pb-6");
      expect(content).not.toHaveClass("tw-py-6");
    });

    it("does not mount desktop-hover-only surfaces when requested", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          hideOnDesktopHover
        />
      );

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("keeps requested surfaces visible in the mobile layout", () => {
      mockedUseIsMobileLayoutViewport.mockReturnValue(true);

      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          hideOnDesktopHover
        />
      );

      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("keeps requested surfaces visible on touch-first devices", () => {
      mockedUseIsTouchDevice.mockReturnValue(true);

      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          hideOnDesktopHover
        />
      );

      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("renders title when provided", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          title="Test Title"
        />
      );

      expect(screen.getByText("Test Title")).toBeInTheDocument();
    });

    it("renders title actions beside the title", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          title="Test Title"
          titleActions={<button type="button">Title action</button>}
        />
      );

      const title = screen.getByText("Test Title");
      const action = screen.getByRole("button", { name: "Title action" });

      expect(title.parentElement).toContainElement(action);
    });

    it("renders close button when open", () => {
      render(<MobileWrapperDialog {...defaultProps} isOpen={true} />);

      expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    });

    it("renders the tablet modal close button in the shared header by default", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          tabletModal
          headerCloseButtonClassName="!tw-rounded-lg"
        />
      );

      const closeButton = screen.getByRole("button", { name: "Close" });

      expect(closeButton).toHaveClass("!tw-rounded-lg");
      expect(closeButton.closest(".-tw-top-16")).not.toBeInTheDocument();
    });

    it("keeps the floating close button available as an explicit exception", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          showHeaderCloseButton={false}
        />
      );

      const closeButton = screen.getByRole("button", { name: "Close" });

      expect(closeButton.closest(".-tw-top-16")).toBeInTheDocument();
    });
  });

  describe("props variations", () => {
    it("applies noPadding styling when noPadding prop is true", () => {
      render(
        <MobileWrapperDialog {...defaultProps} isOpen={true} noPadding={true} />
      );

      expect(screen.getByTestId("child-content").parentElement).toHaveClass(
        "tw-py-0"
      );
    });

    it("allows content overflow when allowOverflow is true", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          allowOverflow={true}
        />
      );

      expect(
        document.querySelector(
          ".tw-rounded-t-2xl.mobile-wrapper-dialog-overflow-surface.tw-overflow-visible"
        )
      ).toBeInTheDocument();
      expect(
        document.querySelector(
          ".tw-flex-1.mobile-wrapper-dialog-overflow-content.tw-overflow-visible"
        )
      ).toBeInTheDocument();
    });

    it("anchors action-only sheets independently of the closing keyboard", () => {
      render(
        <MobileWrapperDialog {...defaultProps} isOpen avoidKeyboard={false} />
      );
      const container = document.querySelector<HTMLElement>(
        ".tw-pointer-events-none.tw-fixed.tw-inset-x-0"
      );
      expect(
        container?.style.getPropertyValue(
          "--mobile-wrapper-dialog-keyboard-inset"
        )
      ).toBe("0px");
    });

    it("keeps mobile sheets above the native keyboard inset", () => {
      render(<MobileWrapperDialog {...defaultProps} isOpen={true} />);

      const container = document.querySelector<HTMLElement>(
        ".tw-pointer-events-none.tw-fixed.tw-inset-x-0"
      );
      const surface = document.querySelector<HTMLElement>(".tw-rounded-t-2xl");

      expect(container).toHaveClass(
        "[--mobile-wrapper-dialog-keyboard-inset:var(--native-keyboard-inset-bottom,0px)]"
      );
      expect(container?.style.bottom).toBe(
        "var(--mobile-wrapper-dialog-keyboard-inset, 0px)"
      );
      expect(container?.style.transform).toBe("");
      expect(container?.style.transition).toBe(
        "bottom var(--native-keyboard-layout-transition-duration, 0ms) var(--native-keyboard-layout-transition-easing, ease-out)"
      );
      expect(surface?.style.maxHeight).toBe(
        "min(var(--mobile-wrapper-dialog-resting-height, calc(min(100vh, 100svh) - 10rem)), var(--mobile-wrapper-dialog-available-height, max(0px, calc(min(100vh, 100svh) - var(--mobile-wrapper-dialog-viewport-reserve, 4rem) - var(--mobile-wrapper-dialog-keyboard-inset, 0px)))))"
      );
      expect(surface?.style.transition).toBe(
        "max-height var(--native-keyboard-layout-transition-duration, 0ms) var(--native-keyboard-layout-transition-easing, ease-out)"
      );
    });

    it("fits browser sheets to the visible keyboard viewport by default", async () => {
      const realViewport = globalThis.visualViewport;
      const viewport = Object.assign(new EventTarget(), {
        height: globalThis.innerHeight,
        offsetTop: 0,
      });
      Object.defineProperty(globalThis, "visualViewport", {
        configurable: true,
        value: viewport,
      });
      const addListener = jest.spyOn(viewport, "addEventListener");
      const removeListener = jest.spyOn(viewport, "removeEventListener");
      try {
        const { unmount } = render(
          <MobileWrapperDialog {...defaultProps} isOpen />
        );
        const container = document.querySelector<HTMLElement>(
          ".tw-pointer-events-none.tw-fixed.tw-inset-x-0"
        );
        await waitFor(() =>
          expect(
            container?.style.getPropertyValue(
              "--mobile-wrapper-dialog-keyboard-inset"
            )
          ).toBe("0px")
        );
        act(() => {
          viewport.height -= 300;
          viewport.offsetTop = 20;
          viewport.dispatchEvent(new Event("resize"));
        });
        expect(
          container?.style.getPropertyValue(
            "--mobile-wrapper-dialog-keyboard-inset"
          )
        ).toBe("280px");
        expect(
          container?.style.getPropertyValue(
            "--mobile-wrapper-dialog-available-height"
          )
        ).toBe(
          `max(0px, calc(${viewport.height}px - var(--mobile-wrapper-dialog-viewport-reserve, 4rem)))`
        );
        expect(container).toHaveAttribute(
          "data-mobile-dialog-keyboard-visible",
          "true"
        );
        act(() => {
          viewport.height = globalThis.innerHeight;
          viewport.offsetTop = 0;
          viewport.dispatchEvent(new Event("resize"));
        });
        expect(
          container?.style.getPropertyValue(
            "--mobile-wrapper-dialog-keyboard-inset"
          )
        ).toBe("0px");
        unmount();
        expect(
          container?.style.getPropertyValue(
            "--mobile-wrapper-dialog-keyboard-inset"
          )
        ).toBe("");
        const resizeListener = addListener.mock.calls.find(
          ([event]) => event === "resize"
        )?.[1];
        const scrollListener = addListener.mock.calls.find(
          ([event]) => event === "scroll"
        )?.[1];
        expect(removeListener).toHaveBeenCalledWith("resize", resizeListener);
        expect(removeListener).toHaveBeenCalledWith("scroll", scrollListener);
        viewport.height -= 300;
        viewport.dispatchEvent(new Event("resize"));
        expect(container).not.toHaveAttribute(
          "data-mobile-dialog-keyboard-visible"
        );
      } finally {
        Object.defineProperty(globalThis, "visualViewport", {
          configurable: true,
          value: realViewport,
        });
      }
    });

    it("preserves an explicit browser viewport-fit opt-out", () => {
      const original = globalThis.visualViewport;
      const viewport = Object.assign(new EventTarget(), {
        height: globalThis.innerHeight - 300,
        offsetTop: 0,
      });
      Object.defineProperty(globalThis, "visualViewport", {
        configurable: true,
        value: viewport,
      });
      try {
        render(
          <MobileWrapperDialog
            {...defaultProps}
            isOpen
            fitVisualViewport={false}
          />
        );
        const container = document.querySelector<HTMLElement>(
          ".tw-pointer-events-none.tw-fixed.tw-inset-x-0"
        );
        act(() => viewport.dispatchEvent(new Event("resize")));
        expect(container).not.toBeNull();
        expect(
          container!.style.getPropertyValue(
            "--mobile-wrapper-dialog-available-height"
          )
        ).toBe("");
        expect(
          container!.style.getPropertyValue(
            "--mobile-wrapper-dialog-keyboard-inset"
          )
        ).toBe("");
      } finally {
        Object.defineProperty(globalThis, "visualViewport", {
          configurable: true,
          value: original,
        });
      }
    });

    it("animates keyboard resizing for fixed-height sheets", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          fixedHeight={true}
        />
      );

      const surface = document.querySelector<HTMLElement>(".tw-rounded-t-2xl");

      expect(surface?.style.height).toContain(
        "var(--mobile-wrapper-dialog-keyboard-inset, 0px)"
      );
      expect(surface?.style.transition).toBe(
        "height var(--native-keyboard-layout-transition-duration, 0ms) var(--native-keyboard-layout-transition-easing, ease-out)"
      );
    });

    it("keeps the centered tablet modal independent of the keyboard inset", () => {
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          tabletModal={true}
        />
      );

      const container = document.querySelector<HTMLElement>(
        ".tw-pointer-events-none.tw-fixed.tw-inset-x-0"
      );

      expect(container).toHaveClass(
        "md:[--mobile-wrapper-dialog-keyboard-inset:0px]"
      );
    });

    it.each([
      {
        name: "enables swipe dismissal by default on touch screens",
        props: {},
        isTouchDevice: true,
        canDrag: true,
        showsHandle: true,
      },
      {
        name: "enables dragging with the standard handle",
        props: { enableDragToClose: true },
        isTouchDevice: true,
        canDrag: true,
        showsHandle: true,
      },
      {
        name: "lets an explicit false override the handle fallback",
        props: { enableDragToClose: false, showDragHandle: true },
        isTouchDevice: true,
        canDrag: false,
        showsHandle: true,
      },
      {
        name: "falls back to the legacy handle behavior",
        props: { showDragHandle: true },
        isTouchDevice: true,
        canDrag: true,
        showsHandle: true,
      },
      {
        name: "disables dragging when the dialog is not dismissible",
        props: { dismissible: false, enableDragToClose: true },
        isTouchDevice: true,
        canDrag: false,
        showsHandle: false,
      },
      {
        name: "enables mobile dragging for responsive tablet modals",
        props: { enableDragToClose: true, tabletModal: true },
        isTouchDevice: true,
        canDrag: true,
        showsHandle: true,
      },
      {
        name: "hides the drag handle on pointer-first screens",
        props: { enableDragToClose: true },
        isTouchDevice: false,
        canDrag: true,
        showsHandle: false,
      },
    ])("$name", ({ props, isTouchDevice, canDrag, showsHandle }) => {
      mockedUseIsTouchDevice.mockReturnValue(isTouchDevice);
      render(
        <MobileWrapperDialog {...defaultProps} {...props} isOpen={true} />
      );

      const dragSurface = screen.getByTestId("mobile-dialog-header");
      expect(dragSurface).toBeInTheDocument();
      expect(dragSurface.style.touchAction ?? "").toBe(
        canDrag ? "pan-x pinch-zoom" : ""
      );
      const dragHandle = document.querySelector(
        ".tw-h-1.tw-w-10.tw-rounded-full"
      );
      if (showsHandle) {
        expect(dragHandle).toBeInTheDocument();
      } else {
        expect(dragHandle).not.toBeInTheDocument();
      }
      if (canDrag) {
        expect(screen.getByRole("button", { name: "Close" })).not.toHaveClass(
          "!tw-hidden"
        );
      }
    });
  });

  describe("user interactions", () => {
    it("keeps a pending confirmation on screen and restores dismissal afterward", async () => {
      const onClose = jest.fn();
      const props = {
        isOpen: true,
        onClose,
        onConfirm: jest.fn(),
        title: "Delete curation",
        message: "Delete this curation?",
        confirmText: "Delete",
      };
      const { rerender } = render(
        <MobileWrapperConfirmationDialog {...props} isConfirming />
      );
      expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
      const header = screen.getByTestId("mobile-dialog-header");
      const panel = header.closest<HTMLElement>(".mobile-wrapper-dialog")!;
      const originalTransform = panel.style.transform;
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 100);
      fireTouch(header, "touchend");
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 180));
      });
      expect(onClose).not.toHaveBeenCalled();
      expect(panel.style.transform).toBe(originalTransform);
      rerender(
        <MobileWrapperConfirmationDialog {...props} isConfirming={false} />
      );
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("expands an opted-in sheet with an upward grip drag and collapses it with the keyboard", async () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen
          expandableHeight
          onClose={onClose}
        />
      );
      const grip = screen.getByRole("button", { name: "Expand sheet" });
      fireTouch(grip, "touchstart", 200);
      fireTouch(grip, "touchmove", 120);
      fireTouch(grip, "touchend");
      expect(grip).toHaveAccessibleName("Collapse sheet");
      expect(onClose).not.toHaveBeenCalled();

      grip.focus();
      await userEvent.keyboard("{Enter}");
      expect(grip).toHaveAccessibleName("Expand sheet");
      expect(grip).toHaveFocus();
      expect(screen.getByTestId("child-content")).toBeVisible();
    });

    it("restores the expanded sheet after leaving a subview and still dismisses on a downward drag", async () => {
      const onClose = jest.fn();
      const user = userEvent.setup();

      function Sheet() {
        const [editing, setEditing] = useState(false);
        const back = editing ? () => setEditing(false) : undefined;
        return (
          <MobileWrapperDialog
            isOpen
            title={editing ? "Edit wave" : "About wave"}
            expandableHeight={!editing}
            onClose={onClose}
            onBack={back}
            onEscape={back}
          >
            {editing ? (
              <input aria-label="Wave name" />
            ) : (
              <button type="button" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
          </MobileWrapperDialog>
        );
      }

      render(<Sheet />);
      await user.click(screen.getByRole("button", { name: "Expand sheet" }));
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("dialog", { name: "Edit wave" })).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "Collapse sheet" })
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("textbox", { name: "Wave name" }));
      await user.keyboard("{Escape}");
      expect(
        screen.getByRole("button", { name: "Collapse sheet" })
      ).toBeVisible();
      expect(onClose).not.toHaveBeenCalled();

      const header = screen.getByTestId("mobile-dialog-header");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 110);
      fireTouch(header, "touchend");
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("closes a default sheet with a downward header swipe", async () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog {...defaultProps} isOpen onClose={onClose} />
      );
      const header = screen.getByTestId("mobile-dialog-header");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 100);
      fireTouch(header, "touchend");
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it.each(["touchStart", "touchMove"] as const)(
      "cancels a drag on a second finger's %s",
      async (event) => {
        const onClose = jest.fn();
        render(
          <MobileWrapperDialog {...defaultProps} isOpen onClose={onClose} />
        );
        const header = screen.getByTestId("mobile-dialog-header");
        fireTouch(header, "touchstart", 20);
        fireTouch(header, "touchmove", 100);
        fireEvent[event](header, {
          touches: [
            { clientX: 0, clientY: 100 },
            { clientX: 40, clientY: 100 },
          ],
        });
        fireTouch(header, "touchend");
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 180));
        });
        expect(onClose).not.toHaveBeenCalled();
        expect(
          header.closest<HTMLElement>(".mobile-wrapper-dialog")?.style.transform
        ).toBe("translate3d(0, 0px, 0)");
      }
    );

    it("finishes a released dismissal despite later touch events", async () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog {...defaultProps} isOpen onClose={onClose} />
      );
      const header = screen.getByTestId("mobile-dialog-header");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 100);
      fireTouch(header, "touchend");
      fireEvent.touchStart(header, {
        touches: [
          { clientX: 0, clientY: 100 },
          { clientX: 40, clientY: 100 },
        ],
      });
      fireTouch(header, "touchcancel");
      fireTouch(header, "touchend");
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("checks the updated close guard after the swipe settles", async () => {
      const onClose = jest.fn();
      const props = { ...defaultProps, isOpen: true, onClose };
      const { rerender } = render(
        <MobileWrapperDialog {...props} onBeforeDragClose={() => true} />
      );
      const header = screen.getByTestId("mobile-dialog-header");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 100);
      fireTouch(header, "touchend");

      const keepOpen = jest.fn(() => false);
      rerender(<MobileWrapperDialog {...props} onBeforeDragClose={keepOpen} />);

      await waitFor(() => expect(keepOpen).toHaveBeenCalledTimes(1));
      expect(onClose).not.toHaveBeenCalled();
      expect(
        header.closest<HTMLElement>(".mobile-wrapper-dialog")?.style.transform
      ).toBe("translate3d(0, 0px, 0)");
    });

    it.each(["busy", "non-dismissible"])(
      "cancels a pending drag dismissal when the dialog becomes %s",
      async (mode) => {
        const onClose = jest.fn();
        const props = { ...defaultProps, isOpen: true, onClose };
        const { rerender } = render(<MobileWrapperDialog {...props} />);
        const header = screen.getByTestId("mobile-dialog-header");
        fireTouch(header, "touchstart", 20);
        fireTouch(header, "touchmove", 100);
        fireTouch(header, "touchend");
        rerender(
          <MobileWrapperDialog
            {...props}
            busy={mode === "busy"}
            dismissible={mode !== "non-dismissible"}
          />
        );
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 180));
        });
        expect(onClose).not.toHaveBeenCalled();
        expect(
          header.closest<HTMLElement>(".mobile-wrapper-dialog")?.style.transform
        ).toBe("");
        rerender(<MobileWrapperDialog {...props} />);
        expect(
          header.closest<HTMLElement>(".mobile-wrapper-dialog")?.style.transform
        ).toBe("translate3d(0, 0px, 0)");
        fireTouch(header, "touchstart", 20);
        fireTouch(header, "touchmove", 100);
        fireTouch(header, "touchend");
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      }
    );

    it("keeps a custom header control operable without starting a drag", async () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen
          onClose={onClose}
          titleActions={
            <span role="tab" tabIndex={0}>
              Settings tab
            </span>
          }
        />
      );
      const tab = screen.getByRole("tab", { name: "Settings tab" });
      fireTouch(tab, "touchstart", 20);
      fireTouch(tab, "touchmove", 100);
      fireTouch(tab, "touchend");
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 180));
      });
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each([
      { name: "short", x: 0, y: 25, end: "touchend" as const },
      { name: "upward", x: 0, y: -60, end: "touchend" as const },
      { name: "horizontal", x: 100, y: 60, end: "touchend" as const },
      { name: "cancelled", x: 0, y: 100, end: "touchcancel" as const },
    ])("keeps the sheet open after a $name gesture", async ({ x, y, end }) => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog {...defaultProps} isOpen onClose={onClose} />
      );
      const header = screen.getByTestId("mobile-dialog-header");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", y, x);
      fireTouch(header, end);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 180));
      });
      expect(onClose).not.toHaveBeenCalled();
      expect(
        header.closest<HTMLElement>(".mobile-wrapper-dialog")?.style.transform
      ).toBe("translate3d(0, 0px, 0)");
    });

    it.each(["content", "close button", "opted out", "non-dismissible"])(
      "does not start a dismissal from %s",
      async (scenario) => {
        const onClose = jest.fn();
        render(
          <MobileWrapperDialog
            {...defaultProps}
            isOpen
            onClose={onClose}
            dismissible={scenario !== "non-dismissible"}
            enableDragToClose={scenario === "opted out" ? false : undefined}
          />
        );
        let target = screen.getByTestId("mobile-dialog-header");
        if (scenario === "content")
          target = screen.getByTestId("child-content");
        if (scenario === "close button") {
          target = screen.getByRole("button", { name: "Close" });
        }
        fireTouch(target, "touchstart", 20);
        fireTouch(target, "touchmove", 100);
        fireTouch(target, "touchend");
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 180));
        });
        expect(onClose).not.toHaveBeenCalled();
      }
    );

    it("calls onClose when close button is clicked", async () => {
      const onClose = jest.fn();
      const user = userEvent.setup();

      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onClose={onClose}
        />
      );

      const closeButton = screen.getByRole("button", { name: "Close" });
      await user.click(closeButton);

      expect(onClose).toHaveBeenCalled();
    });

    it("calls onClose when Escape key is pressed", async () => {
      const onClose = jest.fn();
      const user = userEvent.setup();

      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onClose={onClose}
        />
      );

      await user.keyboard("{Escape}");

      expect(onClose).toHaveBeenCalled();
    });

    it("calls onClose when backdrop is clicked", async () => {
      const onClose = jest.fn();
      const user = userEvent.setup();

      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onClose={onClose}
        />
      );

      const backdrop = document.querySelector(".tw-fixed.tw-inset-0");
      if (backdrop) {
        await user.click(backdrop);
      }

      expect(onClose).toHaveBeenCalled();
    });

    it("lets nested dialogs own Escape when the outer dialog preserves focus", async () => {
      const user = userEvent.setup();
      const onOuterClose = jest.fn();
      function NestedDialogs() {
        const [nestedOpen, setNestedOpen] = useState(false);
        return (
          <MobileWrapperDialog
            title="Creation"
            isOpen
            onClose={onOuterClose}
            preserveFocusOnEscape
          >
            <button type="button" onClick={() => setNestedOpen(true)}>
              Open details
            </button>
            <MobileWrapperDialog
              title="Details"
              isOpen={nestedOpen}
              onClose={() => setNestedOpen(false)}
            >
              <input aria-label="Detail" />
            </MobileWrapperDialog>
          </MobileWrapperDialog>
        );
      }
      render(<NestedDialogs />);
      await user.click(screen.getByRole("button", { name: "Open details" }));
      await user.click(screen.getByRole("textbox", { name: "Detail" }));
      await user.keyboard("{Escape}");
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Details" })
        ).not.toBeInTheDocument()
      );
      expect(screen.getByRole("dialog", { name: "Creation" })).toBeVisible();
      expect(onOuterClose).not.toHaveBeenCalled();
    });

    it("does not re-enable close controls on a non-dismissible dialog", async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen
          onClose={onClose}
          dismissible={false}
          preserveFocusOnEscape
        />
      );
      await user.keyboard("{Escape}");
      expect(
        screen.queryByRole("button", { name: "Close" })
      ).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps busy headers in place while blocking Back, Close, Escape and drag", async () => {
      mockedUseIsTouchDevice.mockReturnValue(true);
      const user = userEvent.setup();
      const onClose = jest.fn();
      const onBack = jest.fn();
      const onEscape = jest.fn();
      const props = {
        ...defaultProps,
        isOpen: true,
        title: "Adjust REP",
        onClose,
        onBack,
        onEscape,
      };
      const { rerender } = render(<MobileWrapperDialog {...props} />);
      const header = screen.getByTestId("mobile-dialog-header");
      const handle = header.firstElementChild;
      const back = screen.getByRole("button", { name: "Back" });
      const close = screen.getByRole("button", { name: "Close" });
      expect(handle).toHaveAttribute("aria-hidden", "true");
      rerender(<MobileWrapperDialog {...props} busy />);
      expect(header.firstElementChild).toBe(handle);
      expect(back).toBeDisabled();
      expect(close).toBeDisabled();
      await user.click(back);
      await user.click(close);
      await user.keyboard("{Escape}");
      fireTouch(header, "touchstart", 20);
      fireTouch(header, "touchmove", 100);
      fireTouch(header, "touchend");
      expect(onBack).not.toHaveBeenCalled();
      expect(onEscape).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      rerender(<MobileWrapperDialog {...props} />);
      expect(back).toBeEnabled();
      expect(close).toBeEnabled();
      await user.click(back);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it("dismisses a responsive tablet modal after a mobile swipe", async () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onClose={onClose}
          tabletModal
          enableDragToClose
        />
      );

      const dragSurface = screen.getByTestId("mobile-dialog-header");
      expect(dragSurface).toBeInTheDocument();

      fireTouch(dragSurface!, "touchstart", 20);
      fireTouch(dragSurface!, "touchmove", 90);
      fireTouch(dragSurface!, "touchend");

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("ignores drag moves without an active touch", () => {
      const onClose = jest.fn();
      render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onClose={onClose}
          enableDragToClose
        />
      );

      const dragSurface = screen.getByTestId("mobile-dialog-header");
      expect(dragSurface).toBeInTheDocument();

      fireTouch(dragSurface!, "touchstart", 20);
      expect(() => fireTouch(dragSurface!, "touchmove", null)).not.toThrow();
      fireTouch(dragSurface!, "touchend");

      expect(onClose).not.toHaveBeenCalled();
    });

    it("does not drag a responsive tablet modal at the desktop breakpoint", () => {
      const originalMatchMedia = globalThis.matchMedia;
      Object.defineProperty(globalThis, "matchMedia", {
        configurable: true,
        value: jest.fn().mockReturnValue({
          matches: true,
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
          addListener: jest.fn(),
          removeListener: jest.fn(),
        }),
      });
      const onClose = jest.fn();

      try {
        render(
          <MobileWrapperDialog
            {...defaultProps}
            isOpen={true}
            onClose={onClose}
            tabletModal
            enableDragToClose
          />
        );

        const dragSurface = screen.getByTestId("mobile-dialog-header");
        expect(dragSurface).toBeInTheDocument();

        fireTouch(dragSurface!, "touchstart", 20);
        fireTouch(dragSurface!, "touchmove", 90);
        fireTouch(dragSurface!, "touchend");

        expect(onClose).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(globalThis, "matchMedia", {
          configurable: true,
          value: originalMatchMedia,
        });
      }
    });
  });

  describe("accessibility", () => {
    it.each(["button", "menu"])(
      "isolates a dialog opened from a %s and restores the background on close",
      async (source) => {
        function Page() {
          const [open, setOpen] = useState(false);
          const menuTrigger = useRef<HTMLButtonElement>(null);
          return (
            <>
              <CompactMenu
                triggerAsChild
                trigger={
                  <button ref={menuTrigger} type="button">
                    More actions
                  </button>
                }
                items={[
                  {
                    id: "review",
                    label: "Review artwork",
                    onSelect: () => {
                      // Match CollectTradeActions: the removable menu item is
                      // not the focus-restoration target for a trade review.
                      menuTrigger.current?.focus();
                      setOpen(true);
                    },
                  },
                ]}
              />
              <button type="button" onClick={() => setOpen(true)}>
                Open review
              </button>
              {open && (
                <MobileWrapperDialog
                  title="Review"
                  isOpen
                  tabletModal
                  focusTitleOnOpen
                  onClose={() => setOpen(false)}
                >
                  <button type="button">Confirm review</button>
                </MobileWrapperDialog>
              )}
            </>
          );
        }

        const user = userEvent.setup();
        const { container } = render(<Page />);
        const trigger = screen.getByRole("button", {
          name: source === "menu" ? "More actions" : "Open review",
        });
        await user.click(trigger);
        if (source === "menu") {
          await user.click(
            screen.getByRole("menuitem", { name: "Review artwork" })
          );
        }

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toHaveAttribute(
            "aria-modal",
            "true"
          );
          expect(container.inert).toBe(true);
          expect(container).toHaveAttribute("aria-hidden", "true");
          expect(screen.getByRole("heading", { name: "Review" })).toHaveFocus();
        });

        await user.keyboard("{Escape}");
        await waitFor(() => {
          expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
          expect(Boolean(container.inert)).toBe(false);
          expect(container).not.toHaveAttribute("aria-hidden");
          expect(trigger).toHaveFocus();
        });
      }
    );

    it("isolates a previously hidden dialog when the viewport allows it", async () => {
      const props = {
        ...defaultProps,
        isOpen: true,
        hideOnDesktopHover: true,
        title: "Review",
      };
      const { container, rerender } = render(
        <MobileWrapperDialog {...props} />
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(Boolean(container.inert)).toBe(false);

      mockedUseIsMobileLayoutViewport.mockReturnValue(true);
      rerender(<MobileWrapperDialog {...props} />);
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeVisible();
        expect(container.inert).toBe(true);
      });

      mockedUseIsMobileLayoutViewport.mockReturnValue(false);
      rerender(<MobileWrapperDialog {...props} />);
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(Boolean(container.inert)).toBe(false);
        expect(container).not.toHaveAttribute("aria-hidden");
      });

      mockedUseIsMobileLayoutViewport.mockReturnValue(true);
      rerender(<MobileWrapperDialog {...props} />);
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeVisible();
        expect(container.inert).toBe(true);
        expect(container).toHaveAttribute("aria-hidden", "true");
      });
    });

    it("close button can receive focus", () => {
      render(<MobileWrapperDialog {...defaultProps} isOpen={true} />);

      const closeButton = screen.getByRole("button", { name: "Close" });
      closeButton.focus();

      expect(closeButton).toHaveFocus();
    });
  });

  describe("transition callbacks", () => {
    class PendingTransition {
      playState = "running";
      readonly finished: Promise<void>;
      private resolveFinished!: () => void;

      constructor() {
        this.finished = new Promise<void>((resolve) => {
          this.resolveFinished = resolve;
        });
      }

      finish() {
        this.playState = "finished";
        this.resolveFinished();
      }
    }

    function controlLeaveAnimations() {
      const originalTransition = Object.getOwnPropertyDescriptor(
        globalThis,
        "CSSTransition"
      );
      Object.defineProperty(globalThis, "CSSTransition", {
        configurable: true,
        value: PendingTransition,
      });
      const pending: PendingTransition[] = [];
      const elements: Element[] = [];
      const byElement = new WeakMap<Element, PendingTransition>();
      // Keep real Headless UI transitions; JSDOM has no CSS animation engine.
      // Supply only the browser animation boundary that Headless UI awaits.
      const animations = jest
        .spyOn(Element.prototype, "getAnimations")
        .mockImplementation(function (this: Element) {
          if (!this.hasAttribute("data-leave")) {
            return [];
          }
          let transition = byElement.get(this);
          if (!transition) {
            transition = new PendingTransition();
            byElement.set(this, transition);
            pending.push(transition);
            elements.push(this);
          }
          return [transition] as unknown as Animation[];
        });

      return {
        pending,
        elements,
        restore() {
          animations.mockRestore();
          if (originalTransition) {
            Object.defineProperty(
              globalThis,
              "CSSTransition",
              originalTransition
            );
          } else {
            Reflect.deleteProperty(globalThis, "CSSTransition");
          }
        },
      };
    }

    async function finishEntering() {
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(document.querySelector("[data-transition]")).toBeNull();
      });
    }

    it("waits for leave animation before cleaning up once with a persistent caller", async () => {
      const onBeforeLeave = jest.fn();
      const onAfterLeave = jest.fn();
      const props = { ...defaultProps, onBeforeLeave, onAfterLeave };
      const animations = controlLeaveAnimations();

      try {
        const { rerender } = render(<MobileWrapperDialog {...props} isOpen />);
        await finishEntering();
        expect(onAfterLeave).not.toHaveBeenCalled();

        rerender(<MobileWrapperDialog {...props} isOpen={false} />);
        await waitFor(() => expect(animations.pending).toHaveLength(2));
        expect(onBeforeLeave).toHaveBeenCalledTimes(1);
        expect(onAfterLeave).not.toHaveBeenCalled();
        expect(screen.getByTestId("child-content")).toBeInTheDocument();

        await act(async () => {
          animations.pending.forEach((animation) => animation.finish());
        });
        await waitFor(() => {
          expect(onAfterLeave).toHaveBeenCalledTimes(1);
          expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();
        });
        rerender(<MobileWrapperDialog {...props} isOpen={false} />);
        expect(onAfterLeave).toHaveBeenCalledTimes(1);
      } finally {
        animations.restore();
      }
    });

    it("does not clean up a reopened dialog when its cancelled leave animation settles", async () => {
      const onAfterLeave = jest.fn();
      const props = { ...defaultProps, onAfterLeave };
      const animations = controlLeaveAnimations();

      try {
        const { rerender } = render(<MobileWrapperDialog {...props} isOpen />);
        await finishEntering();
        rerender(<MobileWrapperDialog {...props} isOpen={false} />);
        await waitFor(() => expect(animations.pending).toHaveLength(2));
        expect(onAfterLeave).not.toHaveBeenCalled();

        rerender(<MobileWrapperDialog {...props} isOpen />);
        await act(async () => {
          animations.pending.forEach((animation) => animation.finish());
        });
        await finishEntering();
        expect(onAfterLeave).not.toHaveBeenCalled();
        expect(screen.getByTestId("child-content")).toBeInTheDocument();

        rerender(<MobileWrapperDialog {...props} isOpen={false} />);
        await waitFor(() => {
          expect(onAfterLeave).toHaveBeenCalledTimes(1);
          expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();
        });
      } finally {
        animations.restore();
      }
    });

    it.each([
      { finishedFirst: "panel", floatingClose: false, centered: false },
      { finishedFirst: "overlay", floatingClose: false, centered: false },
      { finishedFirst: "panel", floatingClose: true, centered: false },
      { finishedFirst: "overlay", floatingClose: true, centered: false },
      // Centered dialogs run their leave cleanup from the panel, not the overlay.
      { finishedFirst: "panel", floatingClose: false, centered: true },
    ] as const)(
      "brings the $finishedFirst back when reopened after it finished leaving but the dialog has not (floating close: $floatingClose, centered: $centered)",
      async ({ finishedFirst, floatingClose, centered }) => {
        const onAfterLeave = jest.fn();
        const props = {
          ...defaultProps,
          title: "Wave options",
          onAfterLeave,
          showHeaderCloseButton: !floatingClose,
          centered,
        };
        const animations = controlLeaveAnimations();

        try {
          const { rerender } = render(
            <MobileWrapperDialog {...props} isOpen />
          );
          await finishEntering();
          const content = screen.getByTestId("child-content");
          rerender(<MobileWrapperDialog {...props} isOpen={false} />);
          await waitFor(() =>
            expect(animations.pending).toHaveLength(floatingClose ? 3 : 2)
          );
          const { elements } = animations;
          const panelIndex = elements.findIndex((element) =>
            element.contains(content)
          );
          // The floating close button sits inside the panel.
          const floatingIndex = elements.findIndex(
            (element, index) =>
              index !== panelIndex &&
              element.querySelector('button[aria-label="Close"]') !== null
          );
          const overlayIndex = elements.findIndex(
            (_, index) => index !== panelIndex && index !== floatingIndex
          );
          expect(panelIndex).not.toBe(-1);
          expect(overlayIndex).not.toBe(-1);
          expect(floatingIndex === -1).toBe(!floatingClose);
          // The panel's leave ends only after its floating close button's.
          const finishedIndexes =
            finishedFirst === "panel"
              ? [panelIndex, floatingIndex].filter((index) => index !== -1)
              : [overlayIndex];

          // One part has finished leaving while the other is still running, so
          // the dialog itself is still on screen when it is reopened.
          await act(async () => {
            finishedIndexes.forEach((index) =>
              animations.pending[index]?.finish()
            );
          });
          await waitFor(() => {
            for (const index of finishedIndexes) {
              const finished = elements[index] as HTMLElement;
              expect(!finished.isConnected || finished.hidden).toBe(true);
            }
          });
          expect(document.querySelector('[role="dialog"]')).not.toBeNull();

          rerender(<MobileWrapperDialog {...props} isOpen />);
          await act(async () => {
            animations.pending.forEach((animation) => animation.finish());
          });
          await finishEntering();
          const dialog = screen.getByRole("dialog", { name: "Wave options" });
          expect(
            within(dialog).getByRole("heading", { name: "Wave options" })
          ).toBeVisible();
          expect(within(dialog).getByTestId("child-content")).toBeVisible();
          const overlay = dialog.querySelector(".tw-bg-gray-700\\/60");
          expect(overlay).not.toBeNull();
          expect(overlay).toBeVisible();
          if (floatingClose) {
            expect(
              within(dialog).getByRole("button", { name: "Close" })
            ).toBeVisible();
          }

          // The recovered sheet still cleans up once when it finally closes.
          const cleanups = onAfterLeave.mock.calls.length;
          rerender(<MobileWrapperDialog {...props} isOpen={false} />);
          await act(async () => {
            animations.pending.forEach((animation) => animation.finish());
          });
          await waitFor(() => {
            expect(onAfterLeave).toHaveBeenCalledTimes(cleanups + 1);
            expect(
              screen.queryByTestId("child-content")
            ).not.toBeInTheDocument();
          });
        } finally {
          animations.restore();
        }
      }
    );

    it("cleans up once per completed close when reduced motion leaves no animations", async () => {
      const onAfterLeave = jest.fn();
      const props = { ...defaultProps, onAfterLeave };
      const animations = jest
        .spyOn(Element.prototype, "getAnimations")
        .mockReturnValue([]);

      try {
        const { rerender } = render(
          <MobileWrapperDialog {...props} isOpen={false} />
        );
        expect(onAfterLeave).not.toHaveBeenCalled();
        for (const completedCloses of [1, 2]) {
          rerender(<MobileWrapperDialog {...props} isOpen />);
          await finishEntering();
          expect(onAfterLeave).toHaveBeenCalledTimes(completedCloses - 1);
          rerender(<MobileWrapperDialog {...props} isOpen={false} />);
          await waitFor(() => {
            expect(onAfterLeave).toHaveBeenCalledTimes(completedCloses);
            expect(
              screen.queryByTestId("child-content")
            ).not.toBeInTheDocument();
          });
        }
      } finally {
        animations.mockRestore();
      }
    });

    it("accepts onBeforeLeave callback", async () => {
      const onBeforeLeave = jest.fn();
      const { rerender } = render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onBeforeLeave={onBeforeLeave}
        />
      );

      rerender(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={false}
          onBeforeLeave={onBeforeLeave}
        />
      );

      await waitFor(() => {
        expect(onBeforeLeave).toHaveBeenCalled();
      });
    });

    it("accepts onAfterLeave callback", async () => {
      const onAfterLeave = jest.fn();
      const { rerender } = render(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={true}
          onAfterLeave={onAfterLeave}
        />
      );

      rerender(
        <MobileWrapperDialog
          {...defaultProps}
          isOpen={false}
          onAfterLeave={onAfterLeave}
        />
      );

      await waitFor(
        () => {
          expect(onAfterLeave).toHaveBeenCalled();
        },
        { timeout: 1000 }
      );
    });
  });
});
