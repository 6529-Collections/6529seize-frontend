import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import ChainDelegations from "@/components/chain-identity/ChainDelegations";
import {
  ANY_COLLECTION,
  MEMES_COLLECTION,
} from "@/components/delegation/delegation-constants";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { deliveryProfile } from "@/lib/chain-identity/deliveryProfile";
import { commonApiFetch } from "@/services/api/common-api";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";

const WALLET = "0x00000000000000000000000000000000000000aa";
const DELEGATE = "0x00000000000000000000000000000000000000bb";
const PRINCIPAL = `0x${"0a".repeat(32)}`;
// A second wallet of the same identity.
const OWN = "0x00000000000000000000000000000000000000cc";

const mockSearchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  useSearchParams: () => mockSearchParams,
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn(),
}));
jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useAccount: () => ({ address: WALLET }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getStatus: jest.fn(),
    getIdentityByWallet: jest.fn(),
    getIdentityByWalletFinalized: jest.fn(),
    getDelegationsOfWallet: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
  draftOperation: jest.fn(async () => ({
    txId: PRINCIPAL,
    fee: { maxFee: "1" },
  })),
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
  expect(screen.getByLabelText("End date")).toHaveValue(dateField(365));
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
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: date },
    });
    expect(screen.getByLabelText("End date")).toHaveAttribute(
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
  fireEvent.change(screen.getByLabelText("End date"), {
    target: { value: dateField(366) },
  });
  expect(screen.getByLabelText("End date")).toHaveAttribute(
    "aria-invalid",
    "false"
  );
  expect(
    screen.getByText(
      /^A delegation lasts up to 366 days\. Pick an end date from .+ to .+\. It ends at 00:00 UTC on that date\.$/
    )
  ).toBeInTheDocument();
});

it("checks the end date again when Register is clicked, by the clock then", async () => {
  // The page's clock moves every 15 s; Register reads the clock itself.
  const now = jest.spyOn(Date, "now");
  try {
    // 22:30 UTC: 00:00 tomorrow is 90 minutes away, after the draft's hour.
    now.mockReturnValue(Date.UTC(2026, 11, 12, 22, 30));
    render(<ChainDelegations />);
    await screen.findByText("For your identity (every wallet in it)");
    fireEvent.change(screen.getByLabelText("Delegate wallet"), {
      target: { value: DELEGATE },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-13" },
    });
    const register = screen.getByRole("button", {
      name: "Register delegation",
    });
    expect(register).toBeEnabled();
    // An hour later, before the page's clock moves on: the button is still
    // enabled, but 00:00 is now 30 minutes away, inside the draft's hour,
    // and the chain would refuse it.
    now.mockReturnValue(Date.UTC(2026, 11, 12, 23, 30));
    fireEvent.click(register);
    await act(async () => {});
    expect(draftOperation).not.toHaveBeenCalled();
    // A date the chain takes then still registers.
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-14" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Register delegation" })
    );
    await waitFor(() => expect(draftOperation).toHaveBeenCalledTimes(1));
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      body: { expiry: String(Date.UTC(2026, 11, 14) / 1000) },
    });
  } finally {
    now.mockRestore();
  }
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
  expect(screen.queryByLabelText("End date")).not.toBeInTheDocument();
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

describe("Meme deliveries", () => {
  const read = jest.mocked(commonApiFetch);
  const active = (address: string) => ({ airdrop_address: { address } });
  beforeEach(() => {
    withWallets();
    gateway["getIdentityByWalletFinalized"]!.mockResolvedValue({
      data: { principalId: PRINCIPAL, wallets: [OWN, WALLET] },
    });
    mockSearchParams.set("delivery_for", deliveryProfile(OWN + "-" + WALLET));
    read.mockReset().mockResolvedValue(active(OWN));
  });

  afterEach(() => mockSearchParams.delete("delivery_for"));

  async function start() {
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText(OWN);
    return screen.getByLabelText("Send my cards to");
  }

  it("shows the signer and effective destination without unrelated settings", async () => {
    const input = await start();
    expect(screen.getByText(WALLET)).toBeInTheDocument();
    expect(screen.queryByLabelText("Use case")).toBeNull();
    expect(screen.queryByLabelText("One token")).toBeNull();
    expect(input).toHaveValue("");
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: `subscriptions/consolidation/${WALLET}-${OWN}/airdrop-address`,
        cache: "no-store",
      })
    );
    const review = screen.getByRole("button", { name: "Review change" });
    for (const value of ["", "broken", "0x" + "0".repeat(40)]) {
      fireEvent.change(input, { target: { value } });
      expect(review).toBeDisabled();
    }
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("blocks an edit after switching to an unrelated profile", async () => {
    mockSearchParams.set("delivery_for", deliveryProfile(WALLET));
    withWallets();
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText(/belongs to a different identity/);
    expect(screen.queryByLabelText("Send my cards to")).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects repeated profile parameters before reading any address", async () => {
    mockSearchParams.append("delivery_for", deliveryProfile(WALLET));
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText(/belongs to a different identity/);
    expect(read).not.toHaveBeenCalled();
  });

  it("does not treat an outstanding address read as an empty address", async () => {
    read.mockImplementationOnce(() => new Promise<never>(() => {}));
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText(/Checking your delivery address/);
    expect(screen.queryByText("No delivery address on file")).toBeNull();
    fireEvent.change(screen.getByLabelText("Send my cards to"), {
      target: { value: DELEGATE },
    });
    expect(
      screen.getByRole("button", { name: "Review change" })
    ).toBeDisabled();
  });

  it("keeps the input available for a first delivery and explains partial addresses on blur", async () => {
    read.mockResolvedValue({ airdrop_address: null });
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText("No delivery address on file");
    const input = screen.getByLabelText("Send my cards to");
    fireEvent.change(input, { target: { value: "0xa" } });
    expect(input).toHaveAttribute("aria-invalid", "false");
    const announcement = input.nextElementSibling;
    expect(announcement).toHaveAttribute("aria-live", "polite");
    expect(announcement).toBeEmptyDOMElement();
    fireEvent.blur(input);
    expect(announcement).toHaveTextContent(/Enter a valid Ethereum address/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/Enter a valid Ethereum address/);
    fireEvent.change(input, { target: { value: DELEGATE } });
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("button", { name: "Review change" })).toBeEnabled();
  });

  it("blocks an expired date, then allows review and cancellation before signing", async () => {
    const input = await start();
    fireEvent.change(input, { target: { value: DELEGATE } });
    const date = screen.getByLabelText("End date");
    fireEvent.change(date, { target: { value: "2000-01-01" } });
    const review = screen.getByRole("button", { name: "Review change" });
    expect(review).toBeDisabled();
    fireEvent.change(date, { target: { value: date.getAttribute("max") } });
    fireEvent.click(review);
    const sign = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    expect(sign.closest('[tabindex="-1"]')).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Review change" })).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).toBeNull();
    expect(input).not.toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Review change" })).toBeEnabled();
  });

  it("can renew the same address only after a separate review", async () => {
    const input = await start();
    fireEvent.change(input, { target: { value: OWN } });
    expect(
      screen.getByRole("button", { name: "Review end date" })
    ).toBeEnabled();
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("submits only a profile-wide Meme airdrop and waits for the subscription service after finality", async () => {
    const input = await start();
    fireEvent.change(input, { target: { value: DELEGATE } });
    fireEvent.click(screen.getByRole("button", { name: "Review change" }));
    const sign = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    expect(input).toHaveAttribute("readonly");
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      opType: "DELEGATION_SET",
      principal: PRINCIPAL,
      signer: WALLET,
      body: {
        collection: MEMES_COLLECTION.contract.toLowerCase(),
        delegate: DELEGATE,
        useCase: 3,
        allTokens: 1,
        expiry: String(daysAheadSeconds(365)),
      },
    });
    let complete!: () => void;
    const waiting = new Promise<void>((resolve) => {
      complete = resolve;
    });
    const submit = jest.mocked(submitAndAwait);
    submit.mockImplementationOnce(async () => {
      await waiting;
      return { status: "final" };
    });
    const before = read.mock.calls.length;
    fireEvent.click(sign);
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ txId: PRINCIPAL });
    expect(read).toHaveBeenCalledTimes(before);
    expect(screen.queryByText(/Future cards go/)).toBeNull();
    await act(async () => {
      complete();
      await waiting;
    });
    await screen.findByText(
      /Your subscription still shows a different address/
    );
    expect(screen.queryByText(/Future cards go/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Change delivery address" })
    ).toBeEnabled();
    read.mockResolvedValue(active(DELEGATE));
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    const success = await screen.findByText(/Future cards go/);
    expect(success.closest('[aria-live="polite"]')).toHaveFocus();
    fireEvent.click(
      screen.getByRole("button", { name: "Change delivery address" })
    );
    await waitFor(() => expect(input).not.toHaveAttribute("readonly"));
    await screen.findByText(DELEGATE, { selector: "bdi" });
    expect(screen.getByText(DELEGATE, { selector: "bdi" })).toBeInTheDocument();
    expect(draftOperation).toHaveBeenCalledTimes(1);
  });

  it("lets the collector start over without repeating a paid change if the final address check fails", async () => {
    const input = await start();
    fireEvent.change(input, { target: { value: DELEGATE } });
    fireEvent.click(screen.getByRole("button", { name: "Review change" }));
    const sign = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    read.mockRejectedValue(new Error("offline"));
    fireEvent.click(sign);
    await screen.findByText(/confirmed your change. We couldn’t check/);
    expect(screen.queryByText(/Future cards go/)).toBeNull();
    read.mockResolvedValue(active(OWN));
    fireEvent.click(
      screen.getByRole("button", { name: "Change delivery address" })
    );
    expect(input).toHaveFocus();
    expect(input).toHaveValue("");
    await screen.findByText(OWN);
    expect(
      screen.getByRole("button", { name: "Review change" })
    ).toBeDisabled();
    expect(submitAndAwait).toHaveBeenCalledTimes(1);
  });

  it("does not prepare a change for a different finalized profile", async () => {
    const input = await start();
    gateway["getIdentityByWalletFinalized"]!.mockResolvedValue(null);
    fireEvent.change(input, { target: { value: DELEGATE } });
    fireEvent.click(screen.getByRole("button", { name: "Review change" }));
    await screen.findByText(/wallet and identity records/);
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("blocks a change while the subscription address is unavailable", async () => {
    read.mockRejectedValue(new Error("offline"));
    render(<ChainDelegations memesAirdrop />);
    await screen.findByText(/couldn’t check your delivery address/);
    fireEvent.change(screen.getByLabelText("Send my cards to"), {
      target: { value: DELEGATE },
    });
    expect(
      screen.getByRole("button", { name: "Review change" })
    ).toBeDisabled();
    expect(draftOperation).not.toHaveBeenCalled();
  });
});

it("holds a primary address to every collection and all tokens", async () => {
  withWallets();
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  // One collection and one token first, as any other use case allows.
  fireEvent.change(screen.getByLabelText("Collection"), {
    target: { value: MEMES_COLLECTION.contract },
  });
  fireEvent.click(screen.getByLabelText("One token"));
  fireEvent.change(screen.getByLabelText("Token ID"), {
    target: { value: "7" },
  });
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  // Readers skip a 997 record of one collection or one token, which the
  // chain still charges for.
  const collection = screen.getByLabelText("Collection");
  expect(collection).toHaveValue(ANY_COLLECTION.contract);
  expect(collection).toBeDisabled();
  expect(screen.getByLabelText("All tokens")).toBeChecked();
  expect(screen.getByLabelText("One token")).toBeDisabled();
  expect(screen.queryByLabelText("Token ID")).not.toBeInTheDocument();
  expect(
    screen.getByText(
      "A primary address covers every collection and all tokens."
    )
  ).toBeInTheDocument();
  // Trying again changes nothing that is drafted.
  fireEvent.change(collection, {
    target: { value: MEMES_COLLECTION.contract },
  });
  fireEvent.click(screen.getByLabelText("One token"));
  // This wallet is marked in the list.
  expect(
    screen.getByRole("option", { name: `${WALLET} (this wallet)` })
  ).toHaveValue(WALLET);
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: OWN },
  });
  fireEvent.click(screen.getByRole("button", { name: "Register delegation" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    body: {
      collection: ANY_COLLECTION.contract,
      delegate: OWN,
      useCase: 997,
      allTokens: 1,
    },
  });
});

it("brings back the earlier collection and token on leaving a primary address", async () => {
  withWallets();
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Collection"), {
    target: { value: MEMES_COLLECTION.contract },
  });
  fireEvent.click(screen.getByLabelText("One token"));
  fireEvent.change(screen.getByLabelText("Token ID"), {
    target: { value: "7" },
  });
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  expect(screen.getByLabelText("Collection")).toHaveValue(
    ANY_COLLECTION.contract
  );
  // Back to another use case: the picks made before are there again.
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "1" },
  });
  const collection = screen.getByLabelText("Collection");
  expect(collection).toBeEnabled();
  expect(collection).toHaveValue(MEMES_COLLECTION.contract);
  expect(screen.getByLabelText("One token")).toBeChecked();
  expect(screen.getByLabelText("Token ID")).toHaveValue("7");
});

it("takes the delegate's identity in any letter case", async () => {
  // The same identity id, written in capitals by the read at click time.
  gateway["getIdentityByWallet"]!.mockImplementation(
    async (wallet: string) => ({
      principalId:
        wallet.toLowerCase() === WALLET ? PRINCIPAL : `0x${"0A".repeat(32)}`,
      wallets: [WALLET, OWN],
    })
  );
  render(<ChainDelegations />);
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: OWN },
  });
  fireEvent.click(screen.getByRole("button", { name: "Register delegation" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    principal: PRINCIPAL,
    body: { delegate: OWN, useCase: 997 },
  });
});

it("goes back to the first use case when the identity read is gone", async () => {
  withWallets();
  let client: QueryClient | null = null;
  const Client = () => {
    client = useQueryClient();
    return null;
  };
  render(
    <>
      <ChainDelegations />
      <Client />
    </>
  );
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: "997" },
  });
  expect(screen.getByLabelText("Use case")).toHaveValue("997");
  // The next read finds no identity for this wallet.
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  await act(async () => {
    await client?.invalidateQueries();
  });
  await waitFor(() =>
    expect(screen.getByLabelText("Use case")).toHaveValue("1")
  );
  expect(screen.queryByLabelText("Never")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Delegate wallet").tagName).toBe("INPUT");
});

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
