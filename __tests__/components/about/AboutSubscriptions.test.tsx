import { render, screen } from "@testing-library/react";
import AboutSubscriptions from "@/components/about/AboutSubscriptions";

jest.mock("@/components/about/AboutSubscriptionsProfileButton", () => ({
  __esModule: true,
  default: () => <button type="button">Connect to Subscribe</button>,
}));

describe("AboutSubscriptions", () => {
  it("renders heading", () => {
    render(<AboutSubscriptions />);
    expect(
      screen.getByRole("heading", {
        name: "Subscription Minting",
        level: 1,
      })
    ).toBeInTheDocument();
  });

  it("says what the subscription balance can pay for", () => {
    render(<AboutSubscriptions />);

    expect(
      screen.getByText(
        "The balance pays only for subscription airdrops, used automatically in the phase you are eligible for. It cannot pay for a card you mint yourself on the minting page."
      )
    ).toBeInTheDocument();
  });

  it("links to the subscriptions report", () => {
    render(<AboutSubscriptions />);

    const reportLink = screen.getByRole("link", {
      name: /Subscriptions Report$/,
    });
    expect(reportLink).toHaveAttribute("href", "/tools/subscriptions-report");
    expect(reportLink).toHaveClass("tw-text-iron-400");
    expect(reportLink).toHaveClass("tw-no-underline");
  });

  it("places the subscription action in the page content", () => {
    render(<AboutSubscriptions />);

    const heading = screen.getByRole("heading", {
      name: "Subscription Minting",
    });
    const action = screen.getByRole("button", {
      name: "Connect to Subscribe",
    });

    expect(action.compareDocumentPosition(heading)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING
    );
  });

  it("shows all original information sections", () => {
    const { container } = render(<AboutSubscriptions />);

    expect(
      screen.getByRole("heading", { name: "Overview" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "How it Works" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Gas Savings" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Remote Minting" })
    ).toBeInTheDocument();
    expect(container.querySelector("details")).toBeInTheDocument();
    expect(screen.getByText("Delegation")).toBeInTheDocument();
  });

  it("closes changes at the start of mint day in UTC and keeps funding guidance separate", () => {
    // 00:00 UTC is 19:00 EST only in winter (20:00 EDT in summer), so a fixed
    // example in another zone is wrong for most of the year.
    const { container } = render(<AboutSubscriptions />);

    expect(
      screen.getByText(
        "Make sure your top-up arrives by 00:00 UTC the day before the mint. Later top-ups count toward the next mint."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "To skip a card, turn off minting for it before 00:00 UTC on mint day."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/opt out on Sunday \(for Monday's card\)/)
    ).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\b(EST|EDT)\b/);
  });
});
