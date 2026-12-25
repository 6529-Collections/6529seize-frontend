import {
  render,
  screen,
  fireEvent,
  act,
  createEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaveDropPart from "@/components/waves/drops/WaveDropPart";
import ProposalCardReadFullButton from "@/components/waves/drops/proposal/ProposalCardReadFullButton";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";

const mockFollowLink = jest.fn();

// Mock the WaveDropPartDrop component
jest.mock("@/components/waves/drops/WaveDropPartDrop", () => {
  return function MockWaveDropPartDrop(props: any) {
    return (
      <div data-testid="wave-drop-part-drop">
        <div data-testid="drop-id">{props.drop.id}</div>
        <div data-testid="active-part-index">{props.activePartIndex}</div>
        <div data-testid="is-storm">{props.isStorm.toString()}</div>
        {props.proposalCardTextFooter}
        <a href="#artist" onClick={mockFollowLink}>
          Visit artist
        </a>
        <button
          type="button"
          data-testid="quote-button"
          onClick={() => props.onQuoteClick(props.drop)}
        >
          Quote
        </button>
      </div>
    );
  };
});

describe("WaveDropPart", () => {
  const mockSetActivePartIndex = jest.fn();
  const mockOnDropContentClick = jest.fn();
  const mockOnQuoteClick = jest.fn();
  const mockOnLongPress = jest.fn();
  const mockSetLongPressTriggered = jest.fn();

  function makeDrop(id: string, ...contents: string[]): ExtendedDrop {
    const parts: ExtendedDrop["parts"] = contents.map((content, index) => ({
      part_id: index + 1,
      content,
      quoted_drop: null,
      media: [],
      attachments: [],
    }));
    return { id, serial_no: 41, parts } as ExtendedDrop;
  }

  const mockSinglePartDrop = makeDrop("drop-1", "Single part content");
  const mockMultiPartDrop = makeDrop(
    "drop-2",
    "Part 1 content",
    "Part 2 content",
    "Part 3 content"
  );
  const mockTemporaryDrop = makeDrop("temp-123", "Temporary content");

  const defaultProps = {
    drop: mockSinglePartDrop,
    activePartIndex: 0,
    setActivePartIndex: mockSetActivePartIndex,
    onDropContentClick: mockOnDropContentClick,
    onQuoteClick: mockOnQuoteClick,
    onLongPress: mockOnLongPress,
    setLongPressTriggered: mockSetLongPressTriggered,
    hasTouch: true,
  };

  const getDropContainer = () => {
    const container = screen.getByTestId("wave-drop-part-drop").parentElement
      ?.parentElement;

    if (!container) {
      throw new Error("Drop container not found");
    }

    return container;
  };

  const getOpenButton = () =>
    screen.getByRole("button", { name: "Open Drop #41" });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  describe("Component Rendering", () => {
    it("keeps the inline Read full action keyboard-accessible without a nested button", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      render(
        <WaveDropPart
          {...defaultProps}
          contentPresentation="proposalCard"
          proposalCardTextFooter={
            <ProposalCardReadFullButton
              drop={mockSinglePartDrop}
              onReadFull={mockOnDropContentClick}
            />
          }
        />
      );

      const readFull = screen.getByRole("button", { name: /Read full:/ });
      expect(screen.queryByRole("button", { name: /^Open Drop #/ })).toBeNull();
      expect(readFull.closest('[role="button"]')).toBeNull();
      await user.click(readFull);
      expect(mockOnDropContentClick).toHaveBeenCalledTimes(1);
      await user.keyboard("{Enter}");
      expect(mockOnDropContentClick).toHaveBeenCalledTimes(2);
      await user.keyboard(" ");
      expect(mockOnDropContentClick).toHaveBeenCalledTimes(3);
      await user.click(screen.getByTestId("drop-id"));
      expect(mockOnDropContentClick).toHaveBeenCalledTimes(4);
    });

    it("renders with single part drop", () => {
      render(<WaveDropPart {...defaultProps} />);

      expect(screen.getByTestId("wave-drop-part-drop")).toBeInTheDocument();
      expect(screen.getByTestId("drop-id")).toHaveTextContent("drop-1");
      expect(screen.getByTestId("active-part-index")).toHaveTextContent("0");
      expect(screen.getByTestId("is-storm")).toHaveTextContent("false");
    });

    it("renders with multi-part drop (storm)", () => {
      render(
        <WaveDropPart
          {...defaultProps}
          drop={mockMultiPartDrop}
          activePartIndex={1}
        />
      );

      expect(screen.getByTestId("is-storm")).toHaveTextContent("true");
      expect(screen.getByTestId("active-part-index")).toHaveTextContent("1");
    });

    it("applies correct CSS classes for clickable drops", () => {
      render(<WaveDropPart {...defaultProps} />);

      const dropContainer = getDropContainer();
      expect(dropContainer).toHaveClass("tw-cursor-pointer");
      expect(dropContainer).not.toHaveClass("tw-cursor-default");
    });

    it("applies correct CSS classes for temporary drops", () => {
      render(<WaveDropPart {...defaultProps} drop={mockTemporaryDrop} />);

      const container = screen.getByTestId("wave-drop-part-drop").parentElement
        ?.parentElement;
      expect(container?.className).toContain("tw-cursor-default");
      expect(container?.className).not.toContain("tw-cursor-pointer");
    });

    it("keeps the open action, inline link and quote button separate in tab order", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      render(<WaveDropPart {...defaultProps} />);

      const open = getOpenButton();
      const link = screen.getByRole("link", { name: "Visit artist" });
      const quote = screen.getByRole("button", { name: "Quote" });
      expect(open).toHaveAttribute("type", "button");
      expect(open).toHaveAttribute("lang", "en-US");
      expect(open).not.toHaveAccessibleDescription();
      expect(open).not.toContainElement(link);
      expect(open).not.toContainElement(quote);
      expect(getDropContainer()).not.toHaveAttribute("role", "button");
      expect(getDropContainer()).not.toHaveAttribute("tabindex");
      await user.tab();
      expect(open).toHaveFocus();
      await user.tab();
      expect(link).toHaveFocus();
      await user.tab();
      expect(quote).toHaveFocus();
    });

    it("does not apply accessibility attributes for temporary drops", () => {
      render(<WaveDropPart {...defaultProps} drop={mockTemporaryDrop} />);

      const container = getDropContainer();
      expect(container).not.toHaveAttribute("role");
      expect(container).not.toHaveAttribute("tabIndex");
      expect(screen.queryByRole("button", { name: /^Open Drop #/ })).toBeNull();
    });
  });

  describe("Click Handling", () => {
    it("handles assistive activation of the open action exactly once", () => {
      render(<WaveDropPart {...defaultProps} />);
      fireEvent.click(getOpenButton(), { detail: 0 });
      expect(mockOnDropContentClick).toHaveBeenCalledTimes(1);
      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
    });

    it("allows an embedded link to handle Enter and click without opening its parent", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      render(<WaveDropPart {...defaultProps} />);
      const link = screen.getByRole("link", { name: "Visit artist" });
      link.focus();
      await user.keyboard("{Enter}");
      expect(mockFollowLink).toHaveBeenCalledTimes(1);
      await user.click(link);
      expect(mockFollowLink).toHaveBeenCalledTimes(2);
      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });

    it.each(["{Enter}", " "])(
      "leaves %s on a child button to the child",
      async (key) => {
        const user = userEvent.setup({
          advanceTimers: jest.advanceTimersByTime,
        });
        render(<WaveDropPart {...defaultProps} />);
        const quote = screen.getByRole("button", { name: "Quote" });
        quote.focus();
        await user.keyboard(key);
        expect(mockOnQuoteClick).toHaveBeenCalledTimes(1);
        expect(mockOnDropContentClick).not.toHaveBeenCalled();
      }
    );

    it("calls onDropContentClick when clicked", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const parentOnClick = jest.fn();
      render(
        <div onClick={parentOnClick}>
          <WaveDropPart {...defaultProps} />
        </div>
      );

      await user.click(getDropContainer());

      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
      expect(parentOnClick).not.toHaveBeenCalled();
    });

    it("leaves clicks and typing to the editor until editing ends", () => {
      const { rerender } = render(<WaveDropPart {...defaultProps} isEditing />);
      const container = getDropContainer();

      fireEvent.click(screen.getByTestId("drop-id"));
      for (const key of ["Enter", " "]) {
        const event = createEvent.keyDown(container, { key, cancelable: true });
        fireEvent(container, event);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(mockOnDropContentClick).not.toHaveBeenCalled();
      expect(container).not.toHaveAttribute("role", "button");
      expect(container).not.toHaveAttribute("tabindex");
      expect(screen.queryByRole("button", { name: /^Open Drop #/ })).toBeNull();

      rerender(<WaveDropPart {...defaultProps} />);
      fireEvent.click(container);
      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
    });

    it("does not call onDropContentClick for temporary drops", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      render(<WaveDropPart {...defaultProps} drop={mockTemporaryDrop} />);

      await user.click(getDropContainer());

      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });

    it("does not call onDropContentClick when text is selected", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      // Mock global selection to return selected text
      Object.defineProperty(globalThis, "getSelection", {
        writable: true,
        value: jest.fn(() => ({
          toString: () => "selected text",
        })),
      });

      render(<WaveDropPart {...defaultProps} />);

      await user.click(getDropContainer());

      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });

    it("calls onDropContentClick on Enter key press", () => {
      const parentOnKeyDown = jest.fn();

      // Mock global selection to return empty string
      Object.defineProperty(globalThis, "getSelection", {
        writable: true,
        value: jest.fn(() => ({
          toString: () => "",
        })),
      });

      render(
        <div onKeyDown={parentOnKeyDown}>
          <WaveDropPart {...defaultProps} />
        </div>
      );

      fireEvent.keyDown(getOpenButton(), { key: "Enter" });

      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
      expect(parentOnKeyDown).not.toHaveBeenCalled();
    });

    it("calls onDropContentClick on Space key press", () => {
      const parentOnKeyDown = jest.fn();

      render(
        <div onKeyDown={parentOnKeyDown}>
          <WaveDropPart {...defaultProps} />
        </div>
      );

      const keyDown = createEvent.keyDown(getOpenButton(), {
        cancelable: true,
        key: " ",
      });
      fireEvent(getOpenButton(), keyDown);

      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
      expect(keyDown.defaultPrevented).toBe(true);
      expect(parentOnKeyDown).not.toHaveBeenCalled();
    });

    it("does not call onDropContentClick for other keys", () => {
      render(<WaveDropPart {...defaultProps} />);

      fireEvent.keyDown(getOpenButton(), { key: "Escape" });

      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });
  });

  describe("Long Press Handling", () => {
    it.each([
      ["single-part", mockSinglePartDrop, 0],
      ["storm", mockMultiPartDrop, 1],
    ])(
      "leaves an edited %s drop's touch gestures alone",
      (_, drop, activePartIndex) => {
        render(
          <WaveDropPart
            {...defaultProps}
            drop={drop}
            activePartIndex={activePartIndex}
            isEditing
          />
        );
        const container = getDropContainer();
        const touchStart = createEvent.touchStart(container, {
          touches: [{ clientX: 100, clientY: 100 }],
          cancelable: true,
        });
        fireEvent(container, touchStart);
        act(() => jest.advanceTimersByTime(1000));
        fireEvent.touchEnd(container);

        expect(mockOnLongPress).not.toHaveBeenCalled();
        expect(mockSetLongPressTriggered).not.toHaveBeenCalledWith(true);
        expect(touchStart.defaultPrevented).toBe(false);
        const click = createEvent.click(screen.getByTestId("quote-button"), {
          cancelable: true,
        });
        fireEvent(screen.getByTestId("quote-button"), click);
        expect(click.defaultPrevented).toBe(false);
        expect(mockOnQuoteClick).toHaveBeenCalledWith(drop);
      }
    );

    it("cancels a pending hold when editing starts and restores holds after editing", () => {
      const { rerender } = render(<WaveDropPart {...defaultProps} />);
      fireEvent.touchStart(getDropContainer(), {
        touches: [{ clientX: 100, clientY: 100 }],
      });
      act(() => jest.advanceTimersByTime(250));
      rerender(<WaveDropPart {...defaultProps} isEditing />);
      act(() => jest.advanceTimersByTime(500));
      expect(mockOnLongPress).not.toHaveBeenCalled();

      rerender(<WaveDropPart {...defaultProps} />);
      fireEvent.touchStart(getDropContainer(), {
        touches: [{ clientX: 100, clientY: 100 }],
      });
      act(() => jest.advanceTimersByTime(500));
      expect(mockOnLongPress).toHaveBeenCalledTimes(1);
    });

    it("triggers long press after timeout", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).toHaveBeenCalledWith(true);
      expect(mockOnLongPress).toHaveBeenCalled();
    });

    it("suppresses the root click after an extended long press", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      act(() => {
        jest.advanceTimersByTime(1300);
      });

      fireEvent.touchEnd(container);
      fireEvent.click(container);

      expect(mockSetLongPressTriggered).toHaveBeenCalledWith(true);
      expect(mockOnLongPress).toHaveBeenCalled();
      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });

    it("suppresses child control clicks after long press", () => {
      render(<WaveDropPart {...defaultProps} />);

      const quoteButton = screen.getByTestId("quote-button");

      fireEvent.touchStart(quoteButton, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      fireEvent.touchEnd(quoteButton);
      fireEvent.click(quoteButton);

      expect(mockOnLongPress).toHaveBeenCalled();
      expect(mockOnQuoteClick).not.toHaveBeenCalled();
      expect(mockOnDropContentClick).not.toHaveBeenCalled();
    });

    it("keeps short touch taps clickable", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });
      fireEvent.touchEnd(container);
      fireEvent.click(container);

      expect(mockOnLongPress).not.toHaveBeenCalled();
      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
    });

    it("cancels long press on touch move beyond threshold", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      fireEvent.touchMove(container, {
        touches: [{ clientX: 120, clientY: 100 }], // Move 20px horizontally
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).not.toHaveBeenCalledWith(true);
      expect(mockOnLongPress).not.toHaveBeenCalled();

      fireEvent.touchEnd(container);
      fireEvent.click(container);

      expect(mockOnDropContentClick).toHaveBeenCalledWith(mockSinglePartDrop);
    });

    it("cancels long press on touch end", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      fireEvent.touchEnd(container);

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).toHaveBeenCalledWith(false);
      expect(mockOnLongPress).not.toHaveBeenCalled();
    });

    it("does not trigger long press for temporary drops", () => {
      render(<WaveDropPart {...defaultProps} drop={mockTemporaryDrop} />);

      const container = screen.getByTestId("wave-drop-part-drop").parentElement;

      fireEvent.touchStart(container!, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).not.toHaveBeenCalledWith(true);
      expect(mockOnLongPress).not.toHaveBeenCalled();
    });

    it("handles touch cancel like touch end", () => {
      render(<WaveDropPart {...defaultProps} />);

      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      fireEvent.touchCancel(container);

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).toHaveBeenCalledWith(false);
      expect(mockOnLongPress).not.toHaveBeenCalled();
    });

    it("clears a pending long press when touch handling is disabled", () => {
      const { rerender } = render(<WaveDropPart {...defaultProps} />);
      const container = getDropContainer();

      fireEvent.touchStart(container, {
        touches: [{ clientX: 100, clientY: 100 }],
      });

      rerender(<WaveDropPart {...defaultProps} hasTouch={false} />);

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(mockSetLongPressTriggered).toHaveBeenCalledWith(false);
      expect(mockOnLongPress).not.toHaveBeenCalled();
    });
  });

  describe("Active Part Updates", () => {
    it("updates active part when activePartIndex changes", () => {
      const { rerender } = render(
        <WaveDropPart
          {...defaultProps}
          drop={mockMultiPartDrop}
          activePartIndex={0}
        />
      );

      expect(screen.getByTestId("active-part-index")).toHaveTextContent("0");

      rerender(
        <WaveDropPart
          {...defaultProps}
          drop={mockMultiPartDrop}
          activePartIndex={2}
        />
      );

      expect(screen.getByTestId("active-part-index")).toHaveTextContent("2");
    });

    it("updates active part when drop parts change", () => {
      const { rerender } = render(
        <WaveDropPart {...defaultProps} drop={mockSinglePartDrop} />
      );

      rerender(<WaveDropPart {...defaultProps} drop={mockMultiPartDrop} />);

      expect(screen.getByTestId("is-storm")).toHaveTextContent("true");
    });
  });

  describe("Quote Functionality", () => {
    it("passes quote click handler to child component", () => {
      render(<WaveDropPart {...defaultProps} />);

      fireEvent.click(screen.getByTestId("quote-button"));

      expect(mockOnQuoteClick).toHaveBeenCalledWith(mockSinglePartDrop);
    });
  });

  describe("Component Props Forwarding", () => {
    it("passes all required props to WaveDropPartDrop", () => {
      render(
        <WaveDropPart
          {...defaultProps}
          drop={mockMultiPartDrop}
          activePartIndex={1}
        />
      );

      expect(screen.getByTestId("drop-id")).toHaveTextContent("drop-2");
      expect(screen.getByTestId("active-part-index")).toHaveTextContent("1");
      expect(screen.getByTestId("is-storm")).toHaveTextContent("true");
    });
  });
});
