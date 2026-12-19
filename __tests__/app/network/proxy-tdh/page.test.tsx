import { render, screen, within } from "@testing-library/react";
import ProxyTdhNetworkPage from "@/app/network/proxy-tdh/page.client";
import { generateMetadata } from "@/app/network/proxy-tdh/page";
import { useSetTitle } from "@/contexts/TitleContext";

jest.mock("@/components/about/AboutContentsDropdown", () => ({
  AboutContentsDropdown: ({ currentHref }: { currentHref: string }) => (
    <div data-testid="contents-dropdown" data-current={currentHref} />
  ),
}));
jest.mock("@/contexts/TitleContext", () => ({
  useSetTitle: jest.fn(),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

describe("/network/proxy-tdh", () => {
  it("puts the picture right under the heading, before any text", () => {
    render(<ProxyTdhNetworkPage />);
    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Proxy TDH",
    });
    const diagram = screen.getByTestId("proxy-tdh-diagram");
    expect(heading.nextElementSibling).toBe(diagram);
    expect(
      screen.getByRole("img", {
        name: "You grant another identity proxy TDH: an amount of your TDH, until an end date, that it votes with for you. Either of you can end it.",
      })
    ).toBeInTheDocument();
    expect(screen.getByTestId("contents-dropdown")).toHaveAttribute(
      "data-current",
      "/network/proxy-tdh"
    );
    expect(useSetTitle).toHaveBeenCalledWith("Proxy TDH | Network");
  });

  it("stacks the picture on a phone in page-sized text, under one name", () => {
    render(<ProxyTdhNetworkPage />);
    // CSS isn't applied here: each picture carries its own breakpoint class.
    const stacked = screen.getByTestId("proxy-tdh-diagram-stacked");
    const wide = screen.getByTestId("proxy-tdh-diagram-wide");
    expect(stacked).toHaveClass("sm:tw-hidden");
    expect(wide).toHaveClass("max-sm:tw-hidden");
    for (const label of [
      "You",
      "Your TDH",
      "Proxy TDH: an amount",
      "until a date you set",
      "Another identity",
      "Votes with it for you",
      "Either of you can end it at any time.",
    ]) {
      expect(within(stacked).getByText(label)).toBeInTheDocument();
    }
    expect(stacked).toHaveAttribute("aria-hidden", "true");
    expect(wide).toHaveAttribute("aria-hidden", "true");
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("says what proxy TDH is, what it covers, and when it starts and ends", () => {
    render(<ProxyTdhNetworkPage />);
    expect(
      screen.getByText(
        "Proxy TDH lets other identities use your TDH for you. It lasts until its end date, and either side can end it sooner."
      )
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "What it is",
      "What it can cover",
      "When it starts",
      "When it ends",
      "Where to see it",
    ]);
    expect(
      screen.getByText(
        "A proxy that covers votes starts after the next daily TDH update. A proxy for ratings only starts at once."
      )
    ).toBeInTheDocument();
    const end = screen.getByText(
      /For a new proxy, choose a UTC end date 3 to 366 TDH days ahead/
    );
    expect(end).toHaveTextContent(
      "This leaves time for the TDH day to change while you sign."
    );
    expect(end).toHaveTextContent("Either side can end the proxy sooner.");
    expect(end).toHaveTextContent(
      "If the proxy ends before it takes effect for votes, you get your voting power back at once."
    );
    expect(end).toHaveTextContent(
      "For an active voting proxy, you get it back after the next daily TDH update."
    );
  });

  it("never calls proxy TDH a loan or a gift", () => {
    const { container } = render(<ProxyTdhNetworkPage />);
    expect(container.textContent).not.toMatch(/\b(lend|lent|loan|lending)\b/i);
    expect(container.textContent).not.toMatch(
      /\b(give|gives|given|giving|gave|giver|givers|gift|gifts)\b/i
    );
  });

  it("has its own title and description", () => {
    expect(generateMetadata()).toEqual(
      expect.objectContaining({
        title: "Proxy TDH | Network",
        description: expect.stringMatching(
          /^Proxy TDH lets other identities use your TDH for you, until a date you set\. Either side can end it sooner\./
        ),
      })
    );
  });
});
