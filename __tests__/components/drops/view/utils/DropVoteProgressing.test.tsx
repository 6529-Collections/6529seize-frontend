import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { render, screen } from "@testing-library/react";
import DropVoteProgressing from "@/components/drops/view/utils/DropVoteProgressing";

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock react-tooltip
jest.mock("react-tooltip", () => ({
  Tooltip: ({ children, id, style }: any) => (
    <div id={id} data-testid={`tooltip-${id}`} role="tooltip" style={style}>
      {children}
    </div>
  ),
}));
jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <svg data-testid="icon" />,
}));

describe("DropVoteProgressing", () => {
  it("keeps full precision in a localized tooltip when the label is compact", () => {
    render(
      <RouteLanguageContext.Provider value="de-DE">
        <DropVoteProgressing
          current={1}
          projected={12_345.67895}
          projectedLabel="12,3K"
          tooltipLabel="Votes"
        />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByText("12,3K")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Votes: 12.345,67895"
    );
  });

  it("returns null when invalid values", () => {
    const { container } = render(
      <DropVoteProgressing current={null as any} projected={5} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows projection with positive change", () => {
    const { container } = render(
      <DropVoteProgressing current={1} projected={2} />
    );
    const span = screen.getByText("2");
    expect(span.className).toContain("tw-text-emerald-500");
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(container).toContainElement(screen.getByRole("tooltip"));
  });

  it("can render the tooltip outside a clipped card above its modal", () => {
    const { container } = render(
      <DropVoteProgressing
        current={1}
        projected={2}
        tooltipPortal
        tooltipZIndex={1000002}
      />
    );
    const tooltip = screen.getByRole("tooltip");
    expect(container).not.toContainElement(tooltip);
    expect(tooltip.parentElement).toBe(document.body);
    expect(tooltip.style.zIndex).toBe("1000002");
    expect(tooltip).toHaveTextContent("Projected vote count at result time: 2");
  });

  it("keeps a modal projection separate from the same totals behind it", () => {
    const { container } = render(
      <>
        <DropVoteProgressing current={1} projected={2} />
        <DropVoteProgressing current={1} projected={2} tooltipPortal />
      </>
    );
    const anchors = container.querySelectorAll("[data-tooltip-id]");
    const ids = Array.from(anchors, (anchor) =>
      anchor.getAttribute("data-tooltip-id")
    );
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) {
      expect(document.getElementById(id!)).toHaveAttribute("role", "tooltip");
    }
  });

  it("uses subtle styling when subtle prop set", () => {
    render(<DropVoteProgressing current={2} projected={1} subtle />);
    const span = screen.getByText("1");
    expect(span.className).toContain("tw-text-iron-400");
  });

  it("uses a custom tooltip label when provided", () => {
    render(
      <DropVoteProgressing
        current={1}
        projected={2}
        tooltipLabel="Votes given now"
      />
    );

    expect(screen.getByRole("tooltip")).toHaveTextContent("Votes given now: 2");
  });

  it("uses a compact display label while keeping exact tooltip value", () => {
    render(
      <DropVoteProgressing
        current={1}
        projected={2000}
        projectedLabel="2K"
        tooltipLabel="Realtime votes given"
      />
    );

    expect(screen.getByText("2K")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Realtime votes given: 2,000"
    );
  });
});
