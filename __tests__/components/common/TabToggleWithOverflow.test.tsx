import { TabToggleWithOverflow } from "@/components/common/TabToggleWithOverflow";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, useState } from "react";

describe("TabToggleWithOverflow", () => {
  const options = [
    { key: "a", label: "A" },
    { key: "b", label: "B" },
    { key: "c", label: "C" },
    { key: "d", label: "D" },
  ];

  const delay = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  const ensureButtonFocused = async (button: HTMLElement) => {
    await act(async () => {
      button.focus();
      await delay(50);
      if (document.activeElement !== button) {
        button.focus();
      }
    });
  };

  it("shows overflow items and handles selection", async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    render(
      <TabToggleWithOverflow
        options={options}
        activeKey="a"
        onSelect={onSelect}
        maxVisibleTabs={2}
      />
    );

    // visible tabs
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();

    // open overflow dropdown
    await user.click(screen.getByRole("button", { name: "More tabs" }));
    const optionC = screen.getByRole("menuitem", { name: "C" });
    expect(optionC).toBeInTheDocument();

    await user.click(optionC);
    expect(onSelect).toHaveBeenCalledWith("c");
    await waitFor(() =>
      expect(
        screen.queryByRole("menuitem", { name: "C" })
      ).not.toBeInTheDocument()
    );
  });

  it("shows active label when active tab is in overflow", () => {
    const { getByRole } = render(
      <TabToggleWithOverflow
        options={options}
        activeKey="d"
        onSelect={() => {}}
        maxVisibleTabs={2}
      />
    );

    // Button label should show active label
    expect(screen.getByText("D")).toBeInTheDocument();
    expect(getByRole("button", { name: "More tabs" })).toHaveClass(
      "tw-border-primary-400",
      "tw-text-iron-100"
    );
  });

  it("keeps More inactive when a visible tab is selected", () => {
    render(
      <TabToggleWithOverflow
        options={options}
        activeKey="a"
        onSelect={() => {}}
        maxVisibleTabs={2}
      />
    );

    expect(screen.getByRole("button", { name: "More tabs" })).toHaveClass(
      "tw-border-transparent",
      "tw-text-iron-400"
    );
  });

  it("applies ARIA roles to visible tabs", () => {
    render(
      <TabToggleWithOverflow
        options={options.map((option) => ({
          ...option,
          panelId: `panel-${option.key}`,
        }))}
        activeKey="a"
        onSelect={() => {}}
        maxVisibleTabs={2}
      />
    );

    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute(
      "aria-controls",
      "panel-a"
    );
    expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
  });

  it("preserves pending feedback and keyboard focus for transition-enabled pills", async () => {
    let ready = false;
    let resolveDestination!: () => void;
    const destination = new Promise<void>((resolve) => {
      resolveDestination = resolve;
    });
    function Destination() {
      if (!ready) throw destination;
      return <p>New view</p>;
    }
    function Tabs() {
      const [selected, setSelected] = useState("a");
      return (
        <Suspense fallback={<p>Loading view</p>}>
          <TabToggleWithOverflow
            options={options}
            activeKey={selected}
            onSelect={setSelected}
            maxVisibleTabs={2}
            variant="compactPills"
            transition
          />
          {selected === "b" ? <Destination /> : <p>Current view</p>}
        </Suspense>
      );
    }
    const user = userEvent.setup();
    render(<Tabs />);
    await user.click(screen.getByRole("tab", { name: "A" }));
    await user.keyboard("{ArrowRight}");
    const tab = screen.getByRole("tab", { name: "B" });
    expect(tab).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(tab).toHaveAttribute("aria-busy", "true");
    const announcement = screen.getByText("Loading section…");
    expect(announcement).toHaveRole("status");
    expect(screen.getByRole("tablist")).not.toContainElement(announcement);
    expect(tab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Current view")).toBeInTheDocument();
    await act(async () => {
      ready = true;
      resolveDestination();
      await destination;
    });
    expect(tab).not.toHaveAttribute("aria-busy", "true");
    expect(tab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("New view")).toBeInTheDocument();
  });

  it.each(["underline", "compactPills"] as const)(
    "renders a lone overflow option as a direct %s tab",
    async (variant) => {
      const onSelect = jest.fn();
      const user = userEvent.setup();
      render(
        <TabToggleWithOverflow
          options={options}
          activeKey="d"
          onSelect={onSelect}
          maxVisibleTabs={3}
          variant={variant}
        />
      );

      const lastTab = screen.getByRole("tab", { name: "D" });
      expect(lastTab).toHaveAttribute("aria-selected", "true");
      expect(lastTab).toHaveAttribute("tabindex", "0");
      expect(lastTab).not.toHaveAttribute("aria-haspopup");
      expect(
        screen.queryByRole("button", { name: "More tabs" })
      ).not.toBeInTheDocument();

      await user.click(lastTab);
      expect(onSelect).toHaveBeenCalledWith("d");
      await user.keyboard("{ArrowLeft}");
      expect(screen.getByRole("tab", { name: "C" })).toHaveFocus();
      await user.keyboard("{End}");
      expect(lastTab).toHaveFocus();
    }
  );

  it("matches compact pill typography to the subwave bar", () => {
    render(
      <TabToggleWithOverflow
        options={options}
        activeKey="a"
        onSelect={() => {}}
        maxVisibleTabs={2}
        variant="compactPills"
      />
    );

    expect(screen.getByRole("tab", { name: "A" })).toHaveClass(
      "tw-h-8",
      "tw-text-meta",
      "tw-font-semibold"
    );
    expect(screen.getByRole("tab", { name: "B" })).toHaveClass(
      "tw-h-8",
      "tw-text-meta",
      "tw-font-medium"
    );
    expect(screen.getByRole("button", { name: "More tabs" })).toHaveClass(
      "tw-h-8",
      "tw-text-meta",
      "tw-font-medium"
    );
  });

  it("toggles the overflow menu with keyboard interactions", async () => {
    const user = userEvent.setup();
    render(
      <TabToggleWithOverflow
        options={options}
        activeKey="a"
        onSelect={() => {}}
        maxVisibleTabs={2}
      />
    );

    const moreButton = screen.getByRole("button", { name: "More tabs" });
    expect(moreButton).toHaveAttribute("aria-expanded", "false");

    const activeTab = screen.getByRole("tab", { name: "A" });
    expect(activeTab).toHaveAttribute("tabindex", "0");
    expect(activeTab).not.toHaveFocus();

    await ensureButtonFocused(moreButton);

    await waitFor(() => expect(moreButton).toHaveFocus(), { timeout: 2000 });

    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(moreButton).toHaveAttribute("aria-expanded", "true")
    );
    const optionC = await screen.findByRole("menuitem", { name: "C" });
    expect(optionC).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(moreButton).toHaveAttribute("aria-expanded", "false")
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("menuitem", { name: "C" })
      ).not.toBeInTheDocument();
    });

    await ensureButtonFocused(moreButton);

    await waitFor(() => expect(moreButton).toHaveFocus(), { timeout: 2000 });
    await user.keyboard(" ");
    await waitFor(() =>
      expect(moreButton).toHaveAttribute("aria-expanded", "true")
    );
    await screen.findByRole("menuitem", { name: "C" });
  });

  it("indicates overflow active state via data attribute when opened", async () => {
    const user = userEvent.setup();
    render(
      <TabToggleWithOverflow
        options={options}
        activeKey="d"
        onSelect={() => {}}
        maxVisibleTabs={2}
      />
    );

    const moreButton = screen.getByRole("button", { name: "More tabs" });
    await user.click(moreButton);

    expect(screen.getByRole("menuitem", { name: "D" })).toHaveAttribute(
      "data-active",
      "true"
    );
    expect(screen.getByRole("menuitem", { name: "C" })).toHaveAttribute(
      "data-active",
      "false"
    );
  });
});
