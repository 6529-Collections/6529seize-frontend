import { render, screen } from "@testing-library/react";
import BrowserWalletJoinWallet from "@/components/desktop/BrowserWalletJoinWallet";

/** A public development account, lower case as the signed message has it. */
const JOINING = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const CHECKSUMMED = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

describe("BrowserWalletJoinWallet", () => {
  it("reads the whole checksummed address once and hides the groups from screen readers", () => {
    const { container } = render(
      <BrowserWalletJoinWallet
        locale="en-US"
        joining={JOINING}
        confirmed={false}
        onConfirmedChange={jest.fn()}
        checkboxId="join-confirm"
      />
    );
    const whole = screen.getByText(CHECKSUMMED);
    expect(whole).toHaveClass("tw-sr-only");
    const groups = container.querySelector('[aria-hidden="true"]');
    expect(groups).not.toBeNull();
    expect(groups?.textContent).toBe(CHECKSUMMED);
    expect(groups?.children[0]?.textContent).toBe("0x");
    expect(groups?.children[1]?.textContent).toBe("7099");
    // No ARIA label on the paragraph: the text itself is the name.
    expect(container.querySelector("p[aria-label]")).toBeNull();
  });

  it("names its confirmation box", () => {
    render(
      <BrowserWalletJoinWallet
        locale="en-US"
        joining={JOINING}
        confirmed
        onConfirmedChange={jest.fn()}
        checkboxId="join-confirm"
      />
    );
    expect(
      screen.getByRole("checkbox", {
        name: "I control this wallet, and I want it to sign for my identity.",
      })
    ).toBeChecked();
  });
});
