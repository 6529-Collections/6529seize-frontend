import { render, screen } from "@testing-library/react";
import type { Hex } from "viem";

import {
  FeeChangeNotice,
  WalletCheckCard,
} from "@/components/transactions/SendParts";
import type { Cover } from "@/lib/chain-transactions/reads";
import { signedCheck, walletCheck } from "@/lib/chain-transactions/send";

import { VALIDATOR_TRANSFER_MESSAGE } from "../../lib/chain-transactions/fixtures/validatorDrafts";

/**
 * The card Send shows while the wallet's prompt is up names the fields of
 * the typed data's message the wallet is given, value for value, each raw
 * value with its plain reading beside it, as the 6529 validator app's card
 * does (send.js checkCard). Fed a draft the validator's own gateway made.
 */

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));

const MESSAGE = VALIDATOR_TRANSFER_MESSAGE;
const ALLOWANCE: Hex = `0x5a${"0c".repeat(29)}7e41`;
const SPONSOR: Hex = "0x2d6a9f3b8e1c7d5a4f0e9b2c6d8a1f3e5b7c9d04";
const cover = {
  allowanceId: ALLOWANCE,
  sponsor: SPONSOR,
  covers: ["0x0901"],
  address: true,
  left: 5n * 10n ** 18n,
  expiresAt: 1_900_000_000_000,
  paysFailures: true,
} as Cover;

/** The message in fee mode 1, as a draft paid by `cover` writes it. */
const sponsored = {
  ...MESSAGE,
  header: { ...MESSAGE.header, feeMode: 1, sponsorRef: ALLOWANCE },
};

const cardText = () =>
  screen.getByRole("region", {
    name: "Check these in your wallet before you sign",
  }).textContent ?? "";

describe("the check card, against the message the wallet is given", () => {
  it("names each field the prompt shows with the message's own value and its plain reading", () => {
    const check = signedCheck(MESSAGE, null);
    expect(check).not.toBeNull();
    render(<WalletCheckCard locale="en-US" check={check!} />);
    const text = cardText();
    expect(text).toContain(
      `amount reads ${MESSAGE.body.amount}. That's 5 $fake6529, written with all 18 decimal places.`
    );
    expect(text).toContain(
      `recipient ends in ${MESSAGE.body.recipient.slice(-8)}.`
    );
    // The real draft's maxFee, raw as the prompt shows it, and its reading.
    expect(text).toContain(
      `maxFee reads ${MESSAGE.header.maxFee}. That's the most the fee can be, 1.759464 $fake6529.`
    );
    expect(text).not.toContain("feeMode");
    expect(text).not.toContain("sponsorRef");
  });

  it("adds the two lines a sponsored prompt shows, from the message", () => {
    render(
      <WalletCheckCard locale="en-US" check={signedCheck(sponsored, cover)!} />
    );
    const text = cardText();
    expect(text).toContain(
      "feeMode reads 1: 0x2d6a9f…7c9d04's sponsorship pays the fee."
    );
    expect(text).toContain(
      `sponsorRef ends in ${sponsored.header.sponsorRef.slice(-4)}: that sponsorship.`
    );
    expect(text).toContain(`maxFee reads ${MESSAGE.header.maxFee}.`);
  });

  it("before the draft is back, shows the amount and recipient and no fee limit", () => {
    render(
      <WalletCheckCard
        locale="en-US"
        check={walletCheck({
          amount: 5n * 10n ** 18n,
          to: `0x${"9d".repeat(20)}`,
          cover: null,
        })}
      />
    );
    const text = cardText();
    expect(text).toContain(`amount reads ${MESSAGE.body.amount}.`);
    expect(text).toContain(
      `recipient ends in ${MESSAGE.body.recipient.slice(-8)}.`
    );
    expect(text).not.toContain("maxFee");
  });
});

describe("signedCheck", () => {
  it("reads nothing from a message that isn't a transfer's", () => {
    expect(signedCheck({ header: MESSAGE.header, body: {} }, null)).toBeNull();
    expect(
      signedCheck(
        { ...MESSAGE, header: { ...MESSAGE.header, maxFee: 1759464 } },
        null
      )
    ).toBeNull();
  });

  it("names no sponsorship the page didn't choose", () => {
    expect(signedCheck(sponsored, null)).toBeNull();
    expect(
      signedCheck(sponsored, { ...cover, allowanceId: `0x${"11".repeat(32)}` })
    ).toBeNull();
  });
});

describe("a fee increase before signing", () => {
  it("labels the refreshed limit as a fee and drops it when the quote fails", () => {
    const { container, rerender } = render(
      <FeeChangeNotice locale="en-US" most={2n * 10n ** 18n} />
    );
    expect(screen.getByText("Fee limit")).toBeInTheDocument();
    expect(screen.getByText("At most 2 $fake6529")).toBeInTheDocument();

    rerender(<FeeChangeNotice locale="en-US" most={undefined} />);
    expect(container).toHaveTextContent("didn't say what the fee is");
    expect(container).not.toHaveTextContent("$fake6529");
  });
});
