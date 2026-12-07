import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ChainDelegations from "@/components/chain-identity/ChainDelegations";
import { MEMES_COLLECTION } from "@/components/delegation/delegation-constants";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { draftOperation } from "@/lib/chain-identity/operation";

const WALLET = "0x00000000000000000000000000000000000000aa";
const DELEGATE = "0x00000000000000000000000000000000000000bb";
const PRINCIPAL = `0x${"0a".repeat(32)}`;
/** A fixed clock: noon UTC, 10 March 2027. */
const NOW = Date.parse("2027-03-10T12:00:00Z");
const DAY_MS = 86_400_000;
const END_DATE = "2027-06-01";
const secondsAt = (date: string) =>
  String(Date.parse(`${date}T00:00:00Z`) / 1000);
/** A draft whose signed header can run until `expiresAtMs`. */
const draftUntil = (expiresAtMs: number) => ({
  fee: { maxFee: "1" },
  typedData: { message: { header: { expiresAt: String(expiresAtMs) } } },
});
const RANGE_HINT =
  "Pick a day from Mar 12, 2027 to Mar 9, 2028. The delegation ends at 00:00 UTC that day.";
const OUT_OF_RANGE_HINT =
  "That day is out of range. Pick a day from Mar 12, 2027 to Mar 9, 2028. The delegation ends at 00:00 UTC that day.";
const TERM_REFUSED =
  'Nothing changed. This delegation needs an end date after tomorrow (UTC) and within the next year. Only Primary Address can be set to "Never".';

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
  draftOperation: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: jest.fn() }),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  // The gateway's draft runs for ten minutes.
  (draftOperation as jest.Mock).mockImplementation(async () =>
    draftUntil(NOW + 10 * 60_000)
  );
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

afterEach(() => {
  clock.mockRestore();
});

const fillDelegate = async () => {
  await screen.findByText("For your identity (every wallet in it)");
  fireEvent.change(screen.getByLabelText("Delegate wallet"), {
    target: { value: DELEGATE },
  });
};
const chooseUseCase = (useCase: number) =>
  fireEvent.change(screen.getByLabelText("Use case"), {
    target: { value: String(useCase) },
  });
const chooseDate = (date: string) =>
  fireEvent.change(screen.getByLabelText("Expiry date"), {
    target: { value: date },
  });
const registerButton = () =>
  screen.getByRole("button", { name: "Register delegation" });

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

it("registers a delegation for the whole identity by default, with an end date", async () => {
  render(<ChainDelegations />);
  await fillDelegate();
  // Use case 1 needs an end date: there is no "Never", and no date yet.
  expect(
    screen.queryByRole("radio", { name: "Never" })
  ).not.toBeInTheDocument();
  expect(registerButton()).toBeDisabled();
  chooseDate(END_DATE);
  fireEvent.click(registerButton());
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    opType: "DELEGATION_SET",
    principal: PRINCIPAL,
    body: {
      delegate: DELEGATE,
      useCase: 1,
      allTokens: 1,
      expiry: secondsAt(END_DATE),
    },
  });
  expect(
    await screen.findByText(
      "Fee: at most 0.000001 $fake6529, from your identity's balance."
    )
  ).toBeInTheDocument();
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
  await fillDelegate();
  chooseDate(END_DATE);
  fireEvent.click(registerButton());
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

describe("the end date the 6529 Network takes", () => {
  it("offers Never for Primary Address alone, and sends 0 for it", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    chooseUseCase(997);
    expect(screen.getByRole("radio", { name: "Never" })).toBeChecked();
    expect(screen.queryByLabelText("Expiry date")).not.toBeInTheDocument();
    fireEvent.click(registerButton());
    await waitFor(() => expect(draftOperation).toHaveBeenCalled());
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      opType: "DELEGATION_SET",
      body: { useCase: 997, expiry: "0" },
    });
  });

  it("stops sending never once the use case changes from Primary Address", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    chooseUseCase(997);
    expect(screen.getByRole("radio", { name: "Never" })).toBeChecked();
    chooseUseCase(2);
    expect(
      screen.queryByRole("radio", { name: "Never" })
    ).not.toBeInTheDocument();
    expect(registerButton()).toBeDisabled();
    fireEvent.click(registerButton());
    expect(draftOperation).not.toHaveBeenCalled();
    chooseDate(END_DATE);
    fireEvent.click(registerButton());
    await waitFor(() => expect(draftOperation).toHaveBeenCalled());
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      body: { useCase: 2, expiry: secondsAt(END_DATE) },
    });
  });

  it("keeps a typed date when the use case changes to Primary Address", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    chooseDate(END_DATE);
    chooseUseCase(997);
    // Typing the date chose "On a date": the switch doesn't pick "Never".
    expect(screen.getByRole("radio", { name: "On a date" })).toBeChecked();
    expect(screen.getByLabelText("Expiry date")).toHaveValue(END_DATE);
    fireEvent.click(registerButton());
    await waitFor(() => expect(draftOperation).toHaveBeenCalled());
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      body: { useCase: 997, expiry: secondsAt(END_DATE) },
    });
  });

  it("bounds the date picker by the rule, with its margins", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    const input = screen.getByLabelText("Expiry date");
    // Later than a day from now, and a day inside the 366 days.
    expect(input).toHaveAttribute("min", "2027-03-12");
    expect(input).toHaveAttribute("max", "2028-03-09");
    expect(input).toHaveAccessibleDescription(RANGE_HINT);
  });

  it("won't sign a typed date outside the bounds", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    for (const date of ["2027-03-11", "2028-03-10", "2030-01-01"]) {
      chooseDate(date);
      expect(registerButton()).toBeDisabled();
      fireEvent.click(registerButton());
    }
    expect(draftOperation).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Enter a delegate wallet, and a token ID and date where needed."
      )
    ).toBeInTheDocument();
    for (const date of ["2027-03-12", "2028-03-09"]) {
      chooseDate(date);
      expect(registerButton()).toBeEnabled();
    }
  });

  it("marks a filled date outside the bounds invalid, its range hint saying what to pick", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    const input = screen.getByLabelText("Expiry date");
    // Empty is not an error yet.
    expect(input).not.toHaveAttribute("aria-invalid");
    for (const date of ["2027-03-11", "2028-03-10"]) {
      chooseDate(date);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveAccessibleDescription(OUT_OF_RANGE_HINT);
    }
    chooseDate("2027-03-12");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveAccessibleDescription(RANGE_HINT);
  });

  it("says in words that a date is out of range before any delegate is entered", async () => {
    render(<ChainDelegations />);
    await screen.findByText("For your identity (every wallet in it)");
    chooseDate("2028-03-10");
    // Not the colour alone: the hint's words change, and they describe the field.
    expect(screen.getByText(OUT_OF_RANGE_HINT)).toBeInTheDocument();
    expect(screen.getByLabelText("Expiry date")).toHaveAccessibleDescription(
      OUT_OF_RANGE_HINT
    );
    // The form's general hint waits for a delegate.
    expect(
      screen.queryByText(
        "Enter a delegate wallet, and a token ID and date where needed."
      )
    ).not.toBeInTheDocument();
  });

  it("refuses a date that stopped fitting while the page was open, before any draft", async () => {
    render(<ChainDelegations />);
    await fillDelegate();
    chooseDate("2027-03-12");
    expect(registerButton()).toBeEnabled();
    // A day later, before the page's clock moved on.
    clock.mockReturnValue(NOW + DAY_MS);
    fireEvent.click(registerButton());
    expect(await screen.findByText(TERM_REFUSED)).toBeInTheDocument();
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("refuses before signing when the draft can still run at the end date", async () => {
    (draftOperation as jest.Mock).mockImplementationOnce(async () =>
      draftUntil(Date.parse("2027-03-12T00:00:00Z"))
    );
    render(<ChainDelegations />);
    await fillDelegate();
    chooseDate("2027-03-12");
    fireEvent.click(registerButton());
    expect(await screen.findByText(TERM_REFUSED)).toBeInTheDocument();
    expect(draftOperation).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
  });
});
