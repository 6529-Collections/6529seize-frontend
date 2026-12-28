import {
  fireEvent,
  act,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import GuidanceButton from "@/components/utils/tooltip/GuidanceButton";

function ExampleGuidance() {
  return (
    <>
      <h3>Example</h3>
      <GuidanceButton label="More information">
        <ul>
          <li>Details</li>
        </ul>
      </GuidanceButton>
    </>
  );
}

async function expectGuidanceDismissed(button: HTMLElement) {
  await waitFor(() => {
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
}

describe("GuidanceButton", () => {
  it("opens from keyboard focus and dismisses with Escape", async () => {
    const user = userEvent.setup();
    render(<ExampleGuidance />);
    await user.tab();
    expect(
      screen.getByRole("button", { name: "More information" })
    ).toHaveFocus();
    await screen.findByRole("tooltip");
    const button = screen.getByRole("button", {
      name: "More information",
    });
    await waitFor(() =>
      expect(button).toHaveAttribute("aria-expanded", "true")
    );
    await user.keyboard("{Escape}");
    await expectGuidanceDismissed(button);
  });

  it("supports a tap without hover and closes on an outside click", async () => {
    render(<ExampleGuidance />);
    fireEvent.click(screen.getByRole("button", { name: "More information" }));
    await screen.findByRole("tooltip");
    const button = screen.getByRole("button", {
      name: "More information",
    });
    await waitFor(() =>
      expect(button).toHaveAttribute("aria-expanded", "true")
    );
    fireEvent.pointerDown(document.body);
    await expectGuidanceDismissed(button);
  });

  it("removes the tooltip on Escape without waiting for an animation to finish", async () => {
    jest.useFakeTimers();
    try {
      render(<ExampleGuidance />);
      const button = screen.getByRole("button", {
        name: "More information",
      });

      for (let cycle = 0; cycle < 3; cycle += 1) {
        fireEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("tooltip")).toBeVisible();

        fireEvent.keyDown(window, { key: "Escape" });
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
        await act(async () => jest.advanceTimersByTime(100));
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it("opens and reopens from server-rendered markup in a fresh visitor session", async () => {
    const header = <ExampleGuidance />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(header);
    const serverButton = within(container).getByRole("button", {
      name: "More information",
    });
    expect(serverButton).toBeDisabled();
    document.body.appendChild(container);
    const hydrated = render(header, { container, hydrate: true });
    try {
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "More information" })
        ).toBeEnabled()
      );
      const user = userEvent.setup();
      const button = screen.getByRole("button", {
        name: "More information",
      });

      for (let cycle = 0; cycle < 3; cycle += 1) {
        await user.click(button);
        const tooltip = screen.getByRole("tooltip");
        expect(tooltip).toBeVisible();
        expect(button).toHaveAttribute("aria-describedby", tooltip.id);
        await user.keyboard("{Escape}");
        await expectGuidanceDismissed(button);
      }
    } finally {
      hydrated.unmount();
      container.remove();
    }
  });

  it("keeps guidance open when moving onto it and cancels a pending close on reopen", () => {
    jest.useFakeTimers();
    try {
      const { unmount } = render(<ExampleGuidance />);
      const button = screen.getByRole("button", {
        name: "More information",
      });
      fireEvent.mouseEnter(button);
      const tooltip = screen.getByRole("tooltip");
      fireEvent.mouseLeave(button);
      fireEvent.mouseEnter(tooltip);
      fireEvent.blur(button);
      act(() => jest.advanceTimersByTime(200));
      expect(tooltip).toBeVisible();
      fireEvent.mouseLeave(tooltip);
      fireEvent.keyDown(window, { key: "Escape" });
      fireEvent.click(button);
      act(() => jest.advanceTimersByTime(200));
      expect(screen.getByRole("tooltip")).toBeVisible();
      fireEvent.mouseLeave(button);
      unmount();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps guidance open through automatic scroll adjustments after activation", () => {
    render(<ExampleGuidance />);
    const button = screen.getByRole("button", {
      name: "More information",
    });
    const bounds = jest
      .spyOn(button, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(200, 300, 32, 32));
    try {
      fireEvent.click(button);
      bounds.mockReturnValue(new DOMRect(200, 297, 32, 32));
      fireEvent.scroll(document);
      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("tooltip")).toBeVisible();
    } finally {
      bounds.mockRestore();
    }
  });

  it("closes on a wheel scroll gesture and can open again", () => {
    render(<ExampleGuidance />);
    const button = screen.getByRole("button", {
      name: "More information",
    });
    fireEvent.click(button);
    fireEvent.wheel(window);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByRole("tooltip")).toBeVisible();
  });

  it.each([
    "ArrowDown",
    "ArrowUp",
    "ArrowLeft",
    "ArrowRight",
    "PageDown",
    "PageUp",
    "Home",
    "End",
    " ",
  ])("dismisses guidance for the page-scroll key %s", (key) => {
    render(<ExampleGuidance />);
    fireEvent.click(screen.getByRole("button", { name: "More information" }));
    fireEvent.keyDown(window, { key });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("dismisses on a touch scroll gesture outside the guidance", () => {
    render(<ExampleGuidance />);
    fireEvent.click(screen.getByRole("button", { name: "More information" }));
    fireEvent.touchMove(document.body);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps guidance open for Space activation and gestures within the tooltip", async () => {
    const user = userEvent.setup();
    render(<ExampleGuidance />);
    const button = screen.getByRole("button", {
      name: "More information",
    });
    await user.click(button);
    await user.keyboard(" ");
    const tooltip = screen.getByRole("tooltip");
    fireEvent.wheel(tooltip);
    fireEvent.touchMove(tooltip);
    fireEvent.keyDown(tooltip, { key: "PageDown" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(tooltip).toBeVisible();
  });

  it("ignores a queued scroll-into-view event and unrelated scrollers after a click", () => {
    render(<ExampleGuidance />);
    const button = screen.getByRole("button", {
      name: "More information",
    });
    fireEvent.click(button);
    fireEvent.scroll(document);
    fireEvent.scroll(screen.getByRole("heading"));
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("tooltip")).toBeVisible();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps focused guidance open after the pointer leaves and closes on blur", async () => {
    jest.useFakeTimers();
    try {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      render(<ExampleGuidance />);
      const button = screen.getByRole("button", {
        name: "More information",
      });
      await user.click(button);
      await user.unhover(button);
      expect(button).toHaveFocus();
      await act(async () => jest.advanceTimersByTime(200));
      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("tooltip")).toBeVisible();
      await user.tab();
      await expectGuidanceDismissed(button);
    } finally {
      jest.useRealTimers();
    }
  });

  it("positions the portal inside a narrow viewport and flips below a high trigger", () => {
    const width = jest.replaceProperty(window, "innerWidth", 390);
    const height = jest.replaceProperty(window, "innerHeight", 844);
    const bounds = jest
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return this.getAttribute("role") === "tooltip"
          ? new DOMRect(0, 0, 320, 220)
          : new DOMRect(280, 100, 32, 32);
      });
    try {
      render(<ExampleGuidance />);
      fireEvent.click(screen.getByRole("button", { name: "More information" }));
      const tooltip = screen.getByRole("tooltip");
      expect(tooltip.parentElement).toBe(document.body);
      expect(tooltip.style.position).toBe("fixed");
      expect(tooltip.style.left).toBe("62px");
      expect(tooltip.style.top).toBe("140px");
      expect(tooltip.style.visibility).toBe("visible");
      fireEvent.scroll(within(tooltip).getByRole("list"));
      expect(tooltip).toBeVisible();
    } finally {
      bounds.mockRestore();
      width.restore();
      height.restore();
    }
  });
});
