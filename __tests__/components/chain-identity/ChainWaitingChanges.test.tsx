import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Config } from "wagmi";
import ChainWaitingChanges from "@/components/chain-identity/ChainWaitingChanges";
import {
  chainGateway,
  type ChainIdentity,
  type ChainIdentityControl,
} from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import {
  CHANGE_ID,
  cancelDraft,
  controlRead,
  lapsedChange,
  OTHER_WALLET,
  waitingChange,
} from "../../lib/chain-identity/controlFixture";
import {
  IDENTITY_WALLET,
  JOIN_PRINCIPAL,
} from "../../lib/chain-identity/joinFixture";

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 11,
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(async () => "final"),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: () => () => undefined,
}));
const mockSign = jest.fn(async () => "0x5151");
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
let mockDesktopWallet = false;
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockDesktopWallet,
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityControl: jest.fn() },
}));
/** 8 December 2026, a week before the fixture's change applies. */
const BEFORE_DUE = Date.UTC(2026, 11, 8);
let mockNow = BEFORE_DUE;
jest.mock("@/components/chain-identity/useChainClock", () => ({
  useChainClock: () => mockNow,
}));
const freshRead = chainGateway.getIdentityControl as jest.Mock;

const identity = {
  principalId: JOIN_PRINCIPAL,
  wallets: [IDENTITY_WALLET, OTHER_WALLET],
} as unknown as ChainIdentity;

function renderList(control: ChainIdentityControl, onChanged = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = render(
    <ChainWaitingChanges
      wallet={IDENTITY_WALLET}
      config={{} as Config}
      identity={identity}
      control={control}
      onChanged={onChanged}
    />,
    { wrapper: Wrapper }
  );
  return { ...view, onChanged };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDesktopWallet = false;
  mockNow = BEFORE_DUE;
  (draftOperation as jest.Mock).mockResolvedValue(cancelDraft());
  // The read just before a cancel: the change still waits.
  freshRead.mockResolvedValue(controlRead({ pending: [waitingChange()] }));
});

it("lists every waiting change from the control read, with its wallet and day", () => {
  renderList(
    controlRead({
      pending: [
        waitingChange(),
        waitingChange({
          changeId: `0x${"c6".repeat(32)}`,
          kind: "remove",
          proposer: IDENTITY_WALLET,
          wallet: OTHER_WALLET,
        }),
        waitingChange({
          changeId: `0x${"c7".repeat(32)}`,
          kind: "firstPolicy",
          wallet: null,
          policyMembers: 2,
        }),
      ],
    })
  );
  expect(
    screen.getByRole("heading", { name: "Waiting changes" })
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      /^Until a change applies, any long-standing wallet of your identity can cancel it\./
    )
  ).toBeInTheDocument();
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent(
    "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
  );
  expect(rows[1]).toHaveTextContent(
    "0x000000…0000cc is removed from your identity on December 15, 2026, after 00:00 UTC. Started by this wallet."
  );
  expect(rows[2]).toHaveTextContent(
    "Your identity's first signing rules apply on December 15, 2026, after 00:00 UTC."
  );
  for (const row of rows) {
    const button = within(row).getByRole("button", { name: "Cancel change" });
    expect(button).toBeEnabled();
    // Each Cancel names the change it cancels.
    expect(button).toHaveAccessibleDescription(
      row.querySelector("span")?.textContent ?? ""
    );
  }
});

it("says it is this wallet when a waiting change removes it", () => {
  renderList(
    controlRead({
      pending: [
        waitingChange({
          kind: "remove",
          proposer: OTHER_WALLET,
          wallet: IDENTITY_WALLET,
        }),
      ],
    })
  );
  expect(screen.getByRole("listitem")).toHaveTextContent(
    "This wallet is removed from your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
  );
});

it("says in plain words that the change no longer waits when the cancel comes too late", async () => {
  (submitAndAwait as jest.Mock).mockRejectedValueOnce(
    new ChainOperationError("failed", "refused", "NOT_FOUND")
  );
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The change didn't go through, and its fee was still charged. That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it."
  );
  expect(document.body.textContent).not.toMatch(/NOT_FOUND/);
  // The list is read again, so the stale row and its Cancel go.
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("reads the list again before a cancel, and signs nothing for a change that no longer waits", async () => {
  freshRead.mockResolvedValue(controlRead({ pending: [] }));
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it\.$/
  );
  expect(freshRead).toHaveBeenCalledWith(JOIN_PRINCIPAL);
  expect(draftOperation).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("offers no Cancel once a listed change came due, and reads the list again", async () => {
  // 00:01 UTC on 15 December: the change applies in the next block.
  mockNow = Date.UTC(2026, 11, 15, 0, 1);
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("in 6529 Desktop's browser wallet, says a cancel needs a browser", () => {
  mockDesktopWallet = true;
  renderList(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      /6529 Desktop's wallet can't sign a cancel yet\. To cancel one, open 6529\.io in a browser with this wallet\.$/
    )
  ).toBeInTheDocument();
});

it("cancels with POLICY_CANCEL kind 4 of that change, signed by this wallet alone", async () => {
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByText(
      "This wallet cancels adding 0x000000…0000bb. It signs alone."
    )
  ).toBeInTheDocument();
  expect(draftOperation).toHaveBeenCalledWith(
    {
      opType: "POLICY_CANCEL",
      principal: JOIN_PRINCIPAL,
      keyType: 1,
      signer: IDENTITY_WALLET,
      body: { kind: 4, proposalId: CHANGE_ID },
    },
    "PolicyCancel",
    undefined
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  await waitFor(() => expect(submitAndAwait).toHaveBeenCalled());
  const [draft, signatures] = (submitAndAwait as jest.Mock).mock.calls[0];
  expect(draft).toEqual(cancelDraft());
  expect(signatures).toEqual([{ role: 0, keyType: 1, sig: "0x5151" }]);
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("signs nothing when the gateway drafts anything but that cancel", async () => {
  (draftOperation as jest.Mock).mockResolvedValue(
    cancelDraft({ body: { kind: 4, proposalId: `0x${"c5".repeat(32)}` } })
  );
  renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Nothing changed."
  );
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  expect(mockSign).not.toHaveBeenCalled();
});

it("offers no Cancel to a wallet that isn't long-standing, and says why", () => {
  renderList(
    controlRead({
      wallets: [
        { wallet: IDENTITY_WALLET, standing: "probation" },
        { wallet: OTHER_WALLET, standing: "senior" },
      ],
      seniors: 1,
      atOnceSigners: 1,
      pending: [waitingChange()],
    })
  );
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/This wallet is too new to cancel one\.$/)
  ).toBeInTheDocument();
});

it("says in words why a change didn't apply, never the node's code", () => {
  renderList(
    controlRead({
      lapsed: [
        lapsedChange(),
        lapsedChange({
          changeId: `0x${"c8".repeat(32)}`,
          kind: "remove",
          wallet: OTHER_WALLET,
          reason: "proposer no longer in the identity",
          reasonCode: 3,
        }),
        lapsedChange({
          changeId: `0x${"c9".repeat(32)}`,
          reason: "unknown",
          reasonCode: 99,
        }),
      ],
    })
  );
  expect(
    screen.getByRole("heading", { name: "Changes that didn't apply" })
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Waiting changes" })
  ).not.toBeInTheDocument();
  const rows = screen.getAllByRole("listitem");
  // The UTC day, as the waiting rows give it.
  expect(rows[0]).toHaveTextContent(
    "Adding 0x000000…0000bb didn't apply on December 15, 2026. The wallet already belonged to an identity."
  );
  expect(rows[1]).toHaveTextContent(
    "Removing 0x000000…0000cc didn't apply on December 15, 2026. The wallet that started it had left your identity."
  );
  expect(rows[2]).toHaveTextContent(/The 6529 Network didn't say why\.$/);
  const text = document.body.textContent ?? "";
  expect(text).not.toMatch(/wallet joined an identity|proposer no longer/);
  expect(text).not.toMatch(/\b99\b|reasonCode/);
});

it("shows nothing for an identity with signing rules", () => {
  const { container } = renderList(
    controlRead({
      decides: false,
      policyInForce: true,
      pending: [waitingChange()],
      lapsed: [lapsedChange()],
    })
  );
  expect(container).toBeEmptyDOMElement();
});
