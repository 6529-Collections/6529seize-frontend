import userEvent from "@testing-library/user-event";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

import AiModelsPage from "@/components/ai-page/models/AiModelsPage";

function shownCount(): number {
  const text = screen.getByText(/of 227 models$/).textContent ?? "";
  return Number(/^(\d+) of 227 models$/.exec(text)?.[1]);
}

describe("the /ai/models filter", () => {
  it("narrows the models to what the app runs, reads and makes", () => {
    render(<AiModelsPage version="0.1.0-rc.1" />);
    expect(shownCount()).toBe(227);

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Runs in the app today" })
    );
    expect(shownCount()).toBe(139);
    expect(document.getElementById("model-qwen3-4b-mlx-4bit")).toBeNull();

    fireEvent.change(screen.getByLabelText("Reads"), {
      target: { value: "audio" },
    });
    expect(shownCount()).toBeGreaterThan(0);
    expect(shownCount()).toBeLessThan(139);
    expect(
      document.getElementById("model-whisper-large-v3-turbo")
    ).not.toBeNull();
    // A section with no model left goes, heading and all.
    expect(document.getElementById("image-generation")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(shownCount()).toBe(227);
  });

  it("finds a model by its name, publisher or family", () => {
    render(<AiModelsPage version="0.1.0-rc.1" />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search models" }), {
      target: { value: "qwen 8b" },
    });
    expect(shownCount()).toBeGreaterThan(0);
    for (const name of screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent ?? "")) {
      expect(name.toLowerCase()).toMatch(/qwen/);
      expect(name.toLowerCase()).toMatch(/8b/);
    }
  });

  it("finds a model by its pasted id", () => {
    render(<AiModelsPage version="0.1.0-rc.1" />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search models" }), {
      target: { value: "qwen3-4b-mlx-4bit" },
    });
    expect(document.getElementById("model-qwen3-4b-mlx-4bit")).not.toBeNull();
    // "0.8b" stays one word: "8b" doesn't find it.
    fireEvent.change(screen.getByRole("searchbox", { name: "Search models" }), {
      target: { value: "qwen3.5 8b" },
    });
    for (const name of screen
      .queryAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent ?? "")) {
      expect(name.toLowerCase()).not.toMatch(/0\.8b/);
    }
  });

  it("keeps the keyboard in the phone's Filters sheet while it is open", async () => {
    const user = userEvent.setup();
    render(<AiModelsPage version="0.1.0-rc.1" />);
    const open = screen.getByRole("button", { name: /^Filters/ });
    fireEvent.click(open);
    const sheet = document.getElementById("ai-model-filters")!;
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(sheet).toHaveRole("dialog");
    expect(sheet).toHaveAccessibleName("Filters");
    expect(sheet).toHaveAttribute("aria-modal", "true");
    expect(open.closest("[inert]")).not.toBeNull();
    expect(sheet.closest("[inert]")).toBeNull();
    // Tab from the last control comes back to the first.
    const controls = sheet.querySelectorAll<HTMLElement>(
      "input, select, button"
    );
    controls[controls.length - 1]!.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(controls[0]);
    // Escape closes it, and the focus goes back to the Filters button.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(open);
    expect(open.closest("[inert]")).toBeNull();
    expect(sheet).not.toHaveAttribute("role");

    await user.click(open);
    const backdrop = document.querySelector<HTMLElement>(
      "[data-filter-backdrop]"
    )!;
    await user.pointer({ target: backdrop, keys: "[MouseLeft>]" });
    expect(sheet.contains(document.activeElement)).toBe(true);
    await user.pointer({ target: backdrop, keys: "[/MouseLeft]" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    expect(open).toHaveFocus();
  });

  it("releases the modal trap when the filters become inline", () => {
    const matchMedia = globalThis.matchMedia;
    const desktop = new EventTarget() as MediaQueryList;
    globalThis.matchMedia = (query) =>
      query === "(min-width: 640px)" ? desktop : matchMedia(query);
    try {
      render(<AiModelsPage version="0.1.0-rc.1" />);
      const open = screen.getByRole("button", { name: /^Filters/ });
      fireEvent.click(open);
      expect(open).toHaveAttribute("aria-expanded", "true");
      Object.defineProperty(desktop, "matches", { value: true });
      act(() => {
        desktop.dispatchEvent(
          Object.assign(new Event("change"), { matches: true })
        );
      });
      expect(open).toHaveAttribute("aria-expanded", "false");
      expect(open.closest("[inert]")).toBeNull();
      expect(
        screen.getByRole("checkbox", { name: "Runs in the app today" })
      ).toHaveFocus();
      expect(fireEvent.keyDown(document, { key: "Escape" })).toBe(true);
    } finally {
      globalThis.matchMedia = matchMedia;
    }
  });

  it("says so when nothing matches, with a way back", () => {
    render(<AiModelsPage version="0.1.0-rc.1" />);
    fireEvent.change(screen.getByLabelText("Reads"), {
      target: { value: "audio" },
    });
    fireEvent.change(screen.getByLabelText("Makes"), {
      target: { value: "image" },
    });
    expect(shownCount()).toBe(0);
    expect(
      screen.getByText("No model matches these filters.")
    ).toBeInTheDocument();
  });

  it("orders by name, and shows a table whose rows open their cards", () => {
    render(<AiModelsPage version="0.1.0-rc.1" />);
    fireEvent.change(screen.getByLabelText("Order"), {
      target: { value: "name" },
    });
    const tableButton = screen.getByRole("button", {
      name: "Table",
      pressed: false,
    });
    fireEvent.click(tableButton);
    expect(tableButton).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelectorAll("article")).toHaveLength(0);
    const refusals = document.getElementById("uncensored")!.closest("section")!;
    const table = within(refusals).getByRole("table");
    // No score column: the cards' scores aren't comparable across a section.
    expect(within(table).getAllByRole("columnheader")).toHaveLength(5);
    expect(
      within(table).getByRole("columnheader", { name: "GPU memory needed" })
    ).toBeInTheDocument();
    // A model under 0.1 GB says megabytes, not "0.0 GB".
    expect(document.body.textContent).not.toContain("0.0 GB");
    const names = within(table)
      .getAllByRole("button", { name: /^Show the card: / })
      .map((button) => button.textContent ?? "");
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    expect(
      within(table).getAllByRole("cell", { name: "Not in the app yet" }).length
    ).toBeGreaterThan(0);
    const toggle = within(table).getByRole("button", {
      name: "Show the card: gemma-4-31B-it-uncensored-heretic",
    });
    expect(toggle).not.toHaveAttribute("aria-controls");
    fireEvent.click(toggle);
    const card = document.getElementById("model-gemma-4-31b-heretic");
    expect(card).not.toBeNull();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", card?.closest("tr")?.id);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-controls");
    expect(card).not.toBeInTheDocument();
  });
});
