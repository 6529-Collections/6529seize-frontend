import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import {
  ChainDecisionDraftPanel,
  useChainDecisionPublisher,
} from "@/components/competitions/ChainDecisionPublish";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { t, type MessageKey } from "@/i18n/messages";
import { shortWallet } from "@/lib/chain-identity/signers";
import {
  openChainDecision,
  writeChainDecision,
} from "@/lib/chain-waves/decisionWriters";

/** What useAuth returns: the signed-in identity, unless a test changes it. */
let mockAuth: Record<string, unknown> = {};

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: "0x1111111111111111111111111111111111111111",
  }),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: jest.fn(),
}));
jest.mock("@/lib/chain-waves/decisionWriters", () => ({
  writeChainDecision: jest.fn(),
  openChainDecision: jest.fn(),
  chainDecisionNow: jest.fn(() => Promise.resolve("draft")),
  sentStepOne: jest.fn(() => Promise.resolve("pending")),
  createdDecisionId: (txId: string) =>
    `0x${txId.slice(2, 10)}${"d2".repeat(28)}`,
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  inBlockOutcome: jest.fn(() => new Promise(() => undefined)),
  followedInBlock: jest.fn(() => []),
  resumeInBlock: jest.fn(),
}));

const WALLET: Hex = "0x1111111111111111111111111111111111111111";
/** One of the identity's listed wallets, which it lists in capitals. */
const LISTED: Hex = "0xabcabcabcabcabcabcabcabcabcabcabcabcabca";
const OTHER: Hex = "0x2222222222222222222222222222222222222222";
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const OPEN_TX: Hex = `0x${"c2".repeat(32)}`;
const OPEN = "Open the decision (step 2 of 2)";

const IDENTITY = {
  handle: "manager",
  display: "manager",
  primary_wallet: WALLET,
  wallets: [{ wallet: "0xABCABCABCABCABCABCABCABCABCABCABCABCABCA" }],
};
const SIGNED_IN = {
  connectedProfile: IDENTITY,
  fetchingProfile: false,
  activeProfileProxy: null,
};

const wave = { id: "wave-uuid", chain_id: `0x${"22".repeat(32)}` } as ApiWave;
const draft = { title: "Pick of the week" } as ApiCompetitionDraftInput;
const write = writeChainDecision as jest.Mock;
const open = openChainDecision as jest.Mock;
const account = jest.mocked(getAccount);

function Harness() {
  const publisher = useChainDecisionPublisher(wave);
  if (publisher === null) {
    return null;
  }
  return (
    <>
      <button type="button" onClick={() => void publisher.publish(draft)}>
        Publish
      </button>
      {publisher.status}
    </>
  );
}

const inWagmi = (page: ReactNode) =>
  render(
    <WagmiContext.Provider value={{ chains: [] } as never}>
      {page}
    </WagmiContext.Provider>
  );
const steps = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent);
const words = (name: string, values?: Readonly<Record<string, string>>) =>
  t("en-US", `chainIdentity.error.${name}` as MessageKey, values);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { ...SIGNED_IN };
  account.mockReturnValue({ address: WALLET } as never);
  localStorage.clear();
});

/** Each refusal, the sign-in or wallet that brings it, and its words' values. */
const REFUSALS: ReadonlyArray<{
  readonly refusal: string;
  readonly auth: Readonly<Record<string, unknown>>;
  readonly wallet: Hex | undefined;
  readonly values?: Readonly<Record<string, string>>;
}> = [
  {
    refusal: "PROXY_ACTIVE",
    auth: { activeProfileProxy: { id: "proxy" } },
    wallet: WALLET,
  },
  { refusal: "NO_WALLET", auth: {}, wallet: undefined },
  {
    refusal: "IDENTITY_LOADING",
    auth: { connectedProfile: null, fetchingProfile: true },
    wallet: WALLET,
  },
  {
    refusal: "NOT_SIGNED_IN",
    auth: { connectedProfile: null, fetchingProfile: false },
    wallet: WALLET,
  },
  {
    refusal: "OTHER_IDENTITY_WALLET",
    auth: {},
    wallet: OTHER,
    values: { wallet: shortWallet(OTHER), handle: "manager" },
  },
];

it.each(REFUSALS)(
  "fails step 1 with the $refusal words and signs nothing",
  async ({ refusal, auth, wallet, values }) => {
    mockAuth = { ...SIGNED_IN, ...auth };
    account.mockReturnValue({ address: wallet } as never);
    inWagmi(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        words(refusal, values)
      )
    );
    expect(steps()[0]).toBe("Step 1 of 2: Create the decision: Didn't go in");
    expect(write).not.toHaveBeenCalled();
  }
);

it("fails step 2, not step 1, when the wallet is another identity's", async () => {
  account.mockReturnValue({ address: OTHER } as never);
  inWagmi(<ChainDecisionDraftPanel wave={wave} decisionId={DECISION} />);

  fireEvent.click(screen.getByRole("button", { name: OPEN }));

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      words("OTHER_IDENTITY_WALLET", {
        wallet: shortWallet(OTHER),
        handle: "manager",
      })
    )
  );
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: Final",
    "Step 2 of 2: Open it: Didn't go in",
  ]);
  expect(open).not.toHaveBeenCalled();
});

it("signs with any of the identity's wallets, in any case", async () => {
  account.mockReturnValue({ address: LISTED } as never);
  open.mockResolvedValue(OPEN_TX);
  inWagmi(<ChainDecisionDraftPanel wave={wave} decisionId={DECISION} />);

  fireEvent.click(screen.getByRole("button", { name: OPEN }));

  await waitFor(() =>
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      LISTED,
      expect.objectContaining({ decisionId: DECISION })
    )
  );
});
