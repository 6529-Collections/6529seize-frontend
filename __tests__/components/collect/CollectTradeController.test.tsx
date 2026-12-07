import CollectTradeController from "@/components/collect/CollectTradeController";
import { CollectTradeDialog } from "@/components/collect/CollectTradeSheet";
import { ApiMarketKind } from "@/generated/models/ApiMarketKind";
import {
  type ApiMarketOperation,
  ApiMarketOperationStateEnum,
} from "@/generated/models/ApiMarketOperation";
import {
  ApiMarketSendAttemptPurposeEnum,
  ApiMarketSendAttemptStatusEnum,
} from "@/generated/models/ApiMarketSendAttempt";
import { ApiMarketTransactionPurposeEnum } from "@/generated/models/ApiMarketTransaction";
import type {
  CollectTradeDraft,
  CollectTradeReview,
} from "@/components/collect/collect.types";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as desktopBrowserWallet from "@/services/desktop/desktopBrowserWallet";
import type { ReactNode } from "react";
import type { readMarketIntent } from "@/components/collect/market-operation-storage";

let mockSavedIntent: ReturnType<typeof readMarketIntent> = null;

const mockRecover = jest.fn();
const mockConfirm = jest.fn();
const mockFetchRecover = jest.fn();
interface RecoveryQuery {
  queryKey: readonly unknown[];
  queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
  enabled?: boolean;
}
const mockQueries: RecoveryQuery[] = [];
let mockPayingWallet = "0x1111111111111111111111111111111111111111";
const mockAuth = {
  connectedProfile: {
    id: "new-profile",
    primary_wallet: "0x1111111111111111111111111111111111111111",
    wallets: [
      { wallet: "0x1111111111111111111111111111111111111111" },
      { wallet: "0x2222222222222222222222222222222222222222" },
    ],
  },
  activeProfileProxy: null as object | null,
  isAuthenticated: true,
};
jest.mock("@/components/auth/Auth", () => ({ useAuth: () => mockAuth }));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: mockPayingWallet,
    seizeConnect: jest.fn(),
  }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: { MARKET_OPERATION: "market-operation" },
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: (query: RecoveryQuery) => {
    mockQueries.push(query);
    return {
      data: undefined,
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
let mockForwarding = false;
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockForwarding,
}));
const mockContinueInBrowser = jest.fn(() => true);
jest.mock("@/services/desktop/continueInBrowser", () => ({
  continueInBrowser: () => mockContinueInBrowser(),
  getWebsiteHost: () => "6529.io",
}));
jest.mock("@/components/collect/useMarketExecution", () => ({
  useMarketExecution: () => ({
    ready: true,
    confirm: mockConfirm,
    recoverTransaction: mockRecover,
    clearMessage: jest.fn(),
    stage: null,
    message: undefined,
  }),
}));
jest.mock("@/components/collect/useMarketSettlement", () => ({
  useMarketSettlement: jest.fn(),
}));
jest.mock("@/components/collect/market-operation-storage", () => ({
  readMarketIntent: () => mockSavedIntent,
}));
jest.mock("@/components/collect/market-recovery", () => ({
  fetchRecoverableMarketOperation: (...args: unknown[]) =>
    mockFetchRecover(...args),
  marketOperationHasUnresolvedSend: (operation: ApiMarketOperation) =>
    operation.send_attempt?.status === "ACTIVE",
  marketOperationNeedsPolling: () => false,
}));
jest.mock("@/components/collect/collect-trade.helpers", () => ({
  marketConnectionReason: () => "collect.trade.unavailable",
}));
jest.mock("@/components/collect/market.adapters", () => ({
  marketOperationStage: () => "review",
  marketOperationReview: (): CollectTradeReview => ({
    id: "operation",
    revision: "revision",
    action: "buy",
    title: "Reviewed artwork",
    facts: [],
    technicalFacts: [],
    totalLabel: "1 ETH",
    totalDescription: "Purchase amount",
    warnings: [],
    expiresAt: null,
    disabledReason: "Trading is unavailable",
  }),
}));
jest.mock("@/components/collect/CollectTradeForm", () => ({
  __esModule: true,
  default: ({ draft }: { draft: CollectTradeDraft }) => (
    <output aria-label="Trade recipient">{draft.recipient}</output>
  ),
}));
jest.mock("@/components/collect/CollectOrderPicker", () => ({
  CollectOrderBook: () => null,
}));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({ children, title }: { children: ReactNode; title: string }) => (
    <div role="dialog" aria-label={title}>
      {children}
    </div>
  ),
}));

const operation: ApiMarketOperation = {
  id: "operation",
  profile_id: "original-profile",
  revision: "revision",
  state: ApiMarketOperationStateEnum.Review,
  kind: ApiMarketKind.Buy,
  asset_key: "1:0x33fd426905f149f8376e227d0c9d3340aad17af1:545",
  quantity: "1",
  wallet: "0x1111111111111111111111111111111111111111",
  recipient: "0x1111111111111111111111111111111111111111",
  recipient_in_profile: true,
  currency: "0x0000000000000000000000000000000000000000",
  total_wei: "1000000000000000000",
  net_wei: "1000000000000000000",
  fees: [],
  approval_transactions: [],
  potential_liability_wei: "0",
  expires_at: 0,
  updated_at: 0,
  send_attempt: {
    attempt_id: "00000000-0000-4000-8000-000000000001",
    purpose: ApiMarketSendAttemptPurposeEnum.Transaction,
    transaction_digest: `0x${"a".repeat(64)}`,
    snapshot_block: 1,
    status: ApiMarketSendAttemptStatusEnum.Active,
    transaction: {
      chain_id: 1,
      to: "0x0000000000000068F116a894984e2DB1123eB395",
      value: "1000000000000000000",
      data: "0x1234",
      purpose: ApiMarketTransactionPurposeEnum.Fulfill,
      sender: "0x1111111111111111111111111111111111111111",
    },
    transaction_hash: null,
  },
};
beforeEach(() => {
  jest.clearAllMocks();
  mockForwarding = false;
  mockQueries.length = 0;
  mockRecover.mockResolvedValue(undefined);
  mockSavedIntent = null;
  mockAuth.isAuthenticated = true;
  mockAuth.activeProfileProxy = null;
  mockPayingWallet = mockAuth.connectedProfile.primary_wallet;
});
it("sends 6529 Desktop's browser forwarding to the website to trade", () => {
  mockForwarding = true;
  render(
    <CollectTradeController
      action="buy"
      initialOperation={operation}
      onClose={jest.fn()}
    />
  );
  // The sheet's own action is unavailable; the notice is the way forward.
  for (const button of screen.queryAllByRole("button", {
    name: /Continue in wallet|Confirm|Buy|Review/,
  })) {
    expect(button).toBeDisabled();
  }
  fireEvent.click(
    screen.getByRole("button", { name: "Continue in your browser" })
  );
  expect(mockContinueInBrowser).toHaveBeenCalledTimes(1);
  expect(mockConfirm).not.toHaveBeenCalled();
});
it("lets 6529 Desktop's browser forwarding trade what its market table lists", () => {
  mockForwarding = true;
  const trades = jest
    .spyOn(desktopBrowserWallet, "desktopWalletTrades")
    .mockImplementation((action) => action === "buy");
  render(
    <CollectTradeController
      action="buy"
      initialOperation={operation}
      onClose={jest.fn()}
    />
  );
  expect(
    screen.queryByRole("button", { name: "Continue in your browser" })
  ).not.toBeInTheDocument();
  expect(trades).toHaveBeenCalledWith("buy");
  trades.mockRestore();
});
it("keeps the website notice for a trade the market table does not list", () => {
  mockForwarding = true;
  const trades = jest
    .spyOn(desktopBrowserWallet, "desktopWalletTrades")
    .mockImplementation((action) => action === "buy");
  render(
    <CollectTradeController
      action="accept"
      initialOperation={{ ...operation, kind: ApiMarketKind.Accept }}
      onClose={jest.fn()}
    />
  );
  expect(
    screen.getByRole("button", { name: "Continue in your browser" })
  ).toBeInTheDocument();
  trades.mockRestore();
});
it("keeps recovery bound to the original operation after the funding wallet changes profiles", async () => {
  render(
    <CollectTradeController
      action="buy"
      initialOperation={operation}
      onClose={jest.fn()}
    />
  );
  const query = mockQueries.find(
    (item) => item.queryKey[0] === "market-operation"
  );
  expect(query?.enabled).toBe(true);
  const signal = new AbortController().signal;
  await query!.queryFn({ signal });
  expect(mockFetchRecover).toHaveBeenCalledWith(
    operation.id,
    "original-profile",
    signal
  );
  expect(mockConfirm).not.toHaveBeenCalled();
});
it("offers hash recovery with no local intent after profile migration and disabled trading", async () => {
  render(
    <CollectTradeController
      action="buy"
      initialOperation={operation}
      onClose={jest.fn()}
    />
  );
  expect(screen.getByText(/Checking the outcome/)).toHaveTextContent(
    "Checking the outcome"
  );
  expect(
    screen.queryByRole("button", { name: "Continue in wallet" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Refresh review" })
  ).not.toBeInTheDocument();
  const hash = `0x${"c".repeat(64)}`;
  fireEvent.change(
    screen.getByRole("textbox", { name: "Transaction hash from your wallet" }),
    { target: { value: hash } }
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Check this transaction" })
  );
  await waitFor(() =>
    expect(mockRecover).toHaveBeenCalledWith(operation, hash)
  );
  expect(mockConfirm).not.toHaveBeenCalled();
});

it.each(["approval", "later fulfillment", "server hash"])(
  "shows manual recovery only when the active %s has no matching known hash",
  (scenario) => {
    const hash = `0x${"c".repeat(64)}` as const;
    const active = {
      ...operation,
      send_attempt: {
        ...operation.send_attempt!,
        purpose:
          scenario === "approval"
            ? ApiMarketSendAttemptPurposeEnum.Approval
            : ApiMarketSendAttemptPurposeEnum.Transaction,
        transaction_hash: scenario === "server hash" ? hash : null,
      },
    };
    mockSavedIntent = {
      request: {
        profile_id: operation.profile_id,
        wallet: operation.wallet,
        recipient: operation.recipient,
        asset_key: operation.asset_key,
        kind: operation.kind,
        quantity: operation.quantity,
        currency: operation.currency,
        amount_wei: operation.total_wei,
        acknowledge_external_recipient: false,
      },
      approvalHash: hash,
      sendAttempt: {
        id: active.send_attempt.attempt_id,
        purpose: "APPROVAL",
        digest: active.send_attempt.transaction_digest,
        snapshotBlock: active.send_attempt.snapshot_block,
        walletRequested: true,
        expectedRevision: "revision",
      },
    };
    render(
      <CollectTradeController
        action="buy"
        initialOperation={active}
        onClose={jest.fn()}
      />
    );
    const input = screen.queryByRole("textbox", {
      name: "Transaction hash from your wallet",
    });
    if (scenario === "later fulfillment") expect(input).toBeInTheDocument();
    else expect(input).not.toBeInTheDocument();
    expect(mockConfirm).not.toHaveBeenCalled();
  }
);
it.each(["unauthenticated", "proxy"])(
  "disables the recovery callback for an %s session",
  (mode) => {
    mockAuth.isAuthenticated = mode !== "unauthenticated";
    mockAuth.activeProfileProxy = mode === "proxy" ? {} : null;
    render(
      <CollectTradeController
        action="buy"
        initialOperation={operation}
        onClose={jest.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Check this transaction" })
    ).toBeDisabled();
    expect(mockRecover).not.toHaveBeenCalled();
  }
);

it("defaults a new purchase to the confirmed paying wallet", () => {
  mockPayingWallet = "0x2222222222222222222222222222222222222222";
  render(<CollectTradeController action="buy" onClose={jest.fn()} />);
  expect(screen.getByLabelText("Trade recipient")).toHaveTextContent(
    mockPayingWallet
  );
});

it("keeps an explicitly selected plan recipient instead of the paying wallet", () => {
  mockPayingWallet = "0x2222222222222222222222222222222222222222";
  render(
    <CollectTradeController
      action="buy"
      initialRecipient="0x3333333333333333333333333333333333333333"
      onClose={jest.fn()}
    />
  );
  expect(screen.getByLabelText("Trade recipient")).toHaveTextContent(
    "0x3333333333333333333333333333333333333333"
  );
});

it("keeps embedded recovery in the existing dialog without creating a second modal", async () => {
  render(
    <CollectTradeDialog open title="Meme card" onClose={jest.fn()}>
      <CollectTradeController
        action="buy"
        initialOperation={operation}
        presentation="contents"
        onClose={jest.fn()}
      />
    </CollectTradeDialog>
  );
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(screen.getByRole("dialog", { name: "Meme card" })).toContainElement(
    screen.getByText(/Checking the outcome/)
  );
  expect(screen.getByText(/Checking the outcome/)).toHaveTextContent(
    "Checking the outcome"
  );
  expect(
    screen.queryByRole("button", { name: "Continue in wallet" })
  ).not.toBeInTheDocument();
  const hash = `0x${"d".repeat(64)}`;
  fireEvent.change(
    screen.getByRole("textbox", { name: "Transaction hash from your wallet" }),
    { target: { value: hash } }
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Check this transaction" })
  );
  await waitFor(() =>
    expect(mockRecover).toHaveBeenCalledWith(operation, hash)
  );
  expect(mockConfirm).not.toHaveBeenCalled();
});
