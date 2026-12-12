import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ChainDelegations from "@/components/chain-identity/ChainDelegations";
import { MEMES_COLLECTION } from "@/components/delegation/delegation-constants";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { draftOperation } from "@/lib/chain-identity/operation";

const WALLET = "0x00000000000000000000000000000000000000aa";
const DELEGATE = "0x00000000000000000000000000000000000000bb";
const PRINCIPAL = `0x${"0a".repeat(32)}`;
// A second wallet of the same identity.
const OWN = "0x00000000000000000000000000000000000000cc";

jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useAccount: () => ({ address: WALLET }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getStatus: jest.fn(),
    getIdentityByWallet: jest.fn(),
    getDelegationsOfWallet: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(async () => ({ fee: { maxFee: "1" } })),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: jest.fn() }),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  jest.clearAllMocks();
  // Rule version 6: an identity pays for the changes signed for it.
  gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 6 });
  gateway["getIdentityByWallet"]!.mockResolvedValue({ principalId: PRINCIPAL });
  gateway["getDelegationsOfWallet"]!.mockResolvedValue([
    {
      scope: "wallet",
      holder: `0x${"00".repeat(12)}${WALLET.slice(2)}`,
      records: [
        {
          scope: "wallet",
          holder: `0x${"00".repeat(12)}${WALLET.slice(2)}`,
          collection: MEMES_COLLECTION.contract.toLowerCase(),
          delegate: DELEGATE,
          useCase: 2,
          allTokens: 1,
          tokenId: `0x${"00".repeat(32)}`,
          expiry: "64060588800",
          expired: false,
          source: "imported",
        },
      ],
      more: false,
    },
    { scope: "identity", holder: PRINCIPAL, records: [], more: false },
  ]);
});

it("lists the wallet's delegations and revokes one from the wallet's account", async () => {
  render(<ChainDelegations />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Revoke the Minting / Allowlist delegation to 0x000000…0000bb",
    })
  );
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    opType: "DELEGATION_REVOKE",
    principal: null,
    signer: WALLET,
    body: {
      scope: 2,
      collection: MEMES_COLLECTION.contract.toLowerCase(),
      delegate: DELEGATE,
      useCase: 2,
      allTokens: 1,
    },
  });
  expect(
    await screen.findByText(
      "Fee: at most 0.000001 $fake6529, from this wallet's balance."
    )
  ).toBeInTheDocument();
});

/** 00:00 UTC `days` days from today, in Unix seconds. */
const daysAheadSeconds = (days: number): number => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return today.getTime() / 1000 + days * 86_400;
};

/** The same day as the form's date field writes it. */
const dateField = (days: number): string =>
  new Date(daysAheadSeconds(days) * 1000).toISOString().slice(0, 10);

it("registers a delegation for the whole identity by default, ending a year from today", async () => {
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: DELEGATE },
  });
  expect(screen.getByLabelText("Expiry date")).toHaveValue(dateField(365));
  fireEvent.click(screen.getByRole("button", { name: "Register delegation" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    opType: "DELEGATION_SET",
    principal: PRINCIPAL,
    body: {
      delegate: DELEGATE,
      useCase: 1,
      allTokens: 1,
      expiry: String(daysAheadSeconds(365)),
    },
  });
  expect(
    await screen.findByText(
      "Fee: at most 0.000001 $fake6529, from your identity's balance."
    )
  ).toBeInTheDocument();
});

it.each([
  ["no end date", ""],
  ["a past date", "2020-01-01"],
  ["a date more than 366 days ahead", dateField(367)],
])(
  "stops %s before anything is signed, for a use case other than the primary address",
  async (_case, date) => {
    render(<ChainDelegations />);
    await screen.findByText("For your identity (every wallet in it)");
    // Only the primary address may have no end: no "Never" here.
    expect(screen.queryByLabelText("Never")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Delegate wallet"), {
      target: { value: DELEGATE },
    });
    fireEvent.change(screen.getByLabelText("Expiry date"), {
      target: { value: date },
    });
    expect(screen.getByLabelText("Expiry date")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(
      screen.getByText(
        /^Pick an end date from .+ to .+\. The 6529 Network refuses any other, and would still charge the fee\.$/
      )
    ).toBeInTheDocument();
    const register = screen.getByRole("button", {
      name: "Register delegation",
    });
    expect(register).toBeDisabled();
    fireEvent.click(register);
    expect(draftOperation).not.toHaveBeenCalled();
  }
);

it("says the 366-day limit beside a date it takes", async () => {
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Expiry date"), {
    target: { value: dateField(366) },
  });
  expect(screen.getByLabelText("Expiry date")).toHaveAttribute(
    "aria-invalid",
    "false"
  );
  expect(
    screen.getByText(
      /^A delegation lasts up to 366 days\. Pick an end date from .+ to .+\.$/
    )
  ).toBeInTheDocument();
});

/** The connected wallet's identity, with its two wallets. */
const withWallets = () =>
  gateway["getIdentityByWallet"]!.mockResolvedValue({
    principalId: PRINCIPAL,
    wallets: [WALLET, OWN],
  });

it("lets a primary address have no end", async () => {
  withWallets();
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  expect(screen.getByLabelText("Never")).toBeChecked();
  expect(screen.queryByLabelText("Expiry date")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: OWN },
  });
  fireEvent.click(screen.getByRole("button", { name: "Register delegation" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    opType: "DELEGATION_SET",
    principal: PRINCIPAL,
    body: { delegate: OWN, useCase: 997, expiry: "0" },
  });
});

it("offers a primary address only to a wallet with an identity", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  render(<ChainDelegations />);
  const useCase = await screen.findByLabelText("Use case");
  expect(
    screen.queryByRole("option", { name: "Primary Address" })
  ).not.toBeInTheDocument();
  expect(useCase).toHaveValue("1");
});

it("sets a primary address only for the whole identity, to one of its own wallets", async () => {
  withWallets();
  render(<ChainDelegations />);
  fireEvent.click(await screen.findByLabelText("For this wallet only"));
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: DELEGATE },
  });
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  // The identity, not this wallet alone: the chain refuses a primary
  // address for one wallet (PRIMARY_NOT_BOUND), and charges the fee.
  expect(
    screen.getByLabelText("For your identity (every wallet in it)")
  ).toBeChecked();
  expect(screen.getByLabelText("For this wallet only")).toBeDisabled();
  // The delegate is one of the identity's wallets, picked from a list; a
  // wallet outside it was typed before and is cleared.
  const delegate = screen.getByLabelText("Delegate wallet");
  expect(delegate.tagName).toBe("SELECT");
  expect(delegate).toHaveValue("");
  expect(
    screen
      .getAllByRole("option")
      .filter((option) => option.closest("select") === delegate)
      .map((option) => option.getAttribute("value"))
  ).toEqual(["", WALLET, OWN]);
  expect(
    screen.getByText(
      "A primary address is for your whole identity, and it must be one of the identity's own wallets."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Register delegation" })
  ).toBeDisabled();
  fireEvent.change(delegate, { target: { value: OWN } });
  expect(
    screen.getByRole("button", { name: "Register delegation" })
  ).toBeEnabled();
});

it.each([
  ["is in no identity", null],
  ["is in another identity", { principalId: `0x${"0b".repeat(32)}` }],
])(
  "stops a primary address before signing when its wallet has left the identity and %s",
  async (_case, now) => {
    // The page read OWN in this wallet's identity; by the click it isn't.
    // The chain takes it only bound to the identity that signs.
    gateway["getIdentityByWallet"]!.mockImplementation(
      async (wallet: string) =>
        wallet.toLowerCase() === WALLET
          ? { principalId: PRINCIPAL, wallets: [WALLET, OWN] }
          : now
    );
    render(<ChainDelegations />);
    await screen.findByText("For your identity (every wallet in it)");
    fireEvent.change(screen.getByLabelText("Use case"), {
      target: { value: "997" },
    });
    fireEvent.change(screen.getByLabelText("Delegate wallet"), {
      target: { value: OWN },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Register delegation" })
    );
    expect(
      await screen.findByText(
        "Nothing changed. That wallet isn't in your identity any more. A primary address must be one of the identity's own wallets."
      )
    ).toBeInTheDocument();
    expect(gateway["getIdentityByWallet"]).toHaveBeenCalledWith(OWN);
    expect(draftOperation).not.toHaveBeenCalled();
  }
);

it("says a failed read, never 'no delegations', and offers no form until it reads", async () => {
  gateway["getDelegationsOfWallet"]!.mockRejectedValue(
    Object.assign(new Error("no answer"), { status: 0 })
  );
  render(<ChainDelegations />);
  expect(
    await screen.findByRole("button", { name: "Try again" })
  ).toBeInTheDocument();
  expect(
    screen.queryByText("No delegations on the 6529 Network for this wallet.")
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Register delegation" })
  ).not.toBeInTheDocument();
});

it("names no payer for an identity's delegation while the rule version is unknown", async () => {
  gateway["getStatus"]!.mockRejectedValue(new Error("status unavailable"));
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: DELEGATE },
  });
  fireEvent.click(screen.getByRole("button", { name: "Register delegation" }));
  expect(
    await screen.findByText("Fee: at most 0.000001 $fake6529.")
  ).toBeInTheDocument();
  expect(
    screen.queryByText(
      "Fee: at most 0.000001 $fake6529, from your identity's balance."
    )
  ).not.toBeInTheDocument();
});

it("still says the wallet pays its own delegation while the rule version is unknown", async () => {
  gateway["getStatus"]!.mockRejectedValue(new Error("status unavailable"));
  render(<ChainDelegations />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Revoke the Minting / Allowlist delegation to 0x000000…0000bb",
    })
  );
  expect(
    await screen.findByText(
      "Fee: at most 0.000001 $fake6529, from this wallet's balance."
    )
  ).toBeInTheDocument();
});
