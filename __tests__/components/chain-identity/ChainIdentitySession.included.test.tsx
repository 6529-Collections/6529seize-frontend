import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import ChainIdentitySession from "@/components/chain-identity/ChainIdentitySession";
import { canHoldSessionKey } from "@/lib/chain-identity/sessionKey";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";
import {
  dropPendingSessionKey,
  forgetSessionKey,
  keepPendingSessionKey,
  promotePendingSessionKey,
  planSession,
  sessionGrantOperation,
  sessionRevokeOperation,
} from "@/lib/chain-identity/session";
import { writeOutcome } from "@/lib/chain-waves/followWrite";

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => false,
}));
jest.mock("@/lib/chain-identity/sessionKey", () => ({
  ...jest.requireActual("@/lib/chain-identity/sessionKey"),
  canHoldSessionKey: jest.fn().mockResolvedValue(true),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getOps: jest.fn() },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
jest.mock("@/lib/chain-identity/session", () => ({
  ...jest.requireActual("@/lib/chain-identity/session"),
  planSession: jest.fn(),
  sessionGrantOperation: jest.fn(),
  sessionRevokeOperation: jest.fn(),
  keepPendingSessionKey: jest.fn(async () => undefined),
  promotePendingSessionKey: jest.fn(async () => undefined),
  dropPendingSessionKey: jest.fn(async () => undefined),
  forgetSessionKey: jest.fn(async () => undefined),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: jest.fn(() => () => undefined),
}));

const mockSign = jest.fn(async () => "0x5151");
const PRINCIPAL: Hex = `0x${"aa".repeat(32)}`;
const WALLET: Hex = `0x${"11".repeat(20)}`;
const KEY_ID: Hex = `0x${"01".repeat(32)}`;
const draft = {
  txId: `0x${"77".repeat(32)}`,
  unsigned: "0x02",
  fee: { maxFee: "1000000000000" },
};
const plan = {
  pair: { keyId: KEY_ID },
  expiresAtMs: Date.UTC(2027, 0, 5),
  feeBudget: 1_000_000_000_000n,
  ops: [],
};
const storedKey = {
  principalId: PRINCIPAL,
  keyId: KEY_ID,
  publicKeyHex: `0x${"02".repeat(32)}`,
  keyPair: {} as CryptoKeyPair,
  grantId: `0x${"03".repeat(32)}`,
  expiresAtMs: Date.UTC(2027, 0, 5),
} as const;
/** Resolves where the followed grant or revoke ends. */
let settle: (outcome: "final" | "failed" | "lapsed" | null) => void;

const renderSession = (
  sessionKey: typeof storedKey | null,
  profileControl = false
) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const onChanged = jest.fn();
  render(
    <ChainIdentitySession
      wallet={WALLET}
      config={{} as never}
      principalId={PRINCIPAL}
      sessionKey={sessionKey}
      profileControl={profileControl}
      onChanged={onChanged}
    />,
    { wrapper }
  );
  return onChanged;
};

beforeEach(() => {
  jest.clearAllMocks();
  (chainGateway.getOps as jest.Mock).mockResolvedValue({
    ruleVersion: 6,
    currencyAsset: `0x${"00".repeat(32)}`,
    ops: [],
  });
  (planSession as jest.Mock).mockResolvedValue(plan);
  (sessionGrantOperation as jest.Mock).mockReturnValue({
    request: {},
    primaryType: "CapabilityGrant",
  });
  (sessionRevokeOperation as jest.Mock).mockResolvedValue({
    request: {},
    primaryType: "CapabilityRevoke",
  });
  (draftOperation as jest.Mock).mockResolvedValue(draft);
  (submitAndAwait as jest.Mock).mockResolvedValue({
    status: "in_block",
    final: false,
    height: 3,
  });
  (writeOutcome as jest.Mock).mockImplementation(
    () =>
      new Promise((resolve) => {
        settle = resolve;
      })
  );
});

/** Clicks "Give this browser a key" once the browser's support is read. */
async function enableKey() {
  const button = await screen.findByRole("button", {
    name: "Give this browser a key",
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe("ChainIdentitySession: done once a block holds the grant", () => {
  it("keeps the key as pending before it says done, and makes it the key once final", async () => {
    const onChanged = renderSession(null);
    await enableKey();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    expect(
      await screen.findByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    // No second key is offered while the grant may still go in.
    expect(
      screen.queryByRole("button", { name: "Give this browser a key" })
    ).not.toBeInTheDocument();
    expect(submitAndAwait).toHaveBeenCalledWith(
      draft,
      [{ role: 0, keyType: 1, sig: "0x5151" }],
      undefined,
      "included"
    );
    // Kept (pending) before done, so a page closed before final keeps it;
    // it signs nothing until then.
    expect(keepPendingSessionKey).toHaveBeenCalledWith(PRINCIPAL, plan, draft);
    expect(
      (keepPendingSessionKey as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan(onChanged.mock.invocationCallOrder[0]!);
    await waitFor(() => expect(writeOutcome).toHaveBeenCalledWith(draft.txId));
    expect(promotePendingSessionKey).not.toHaveBeenCalled();
    const changes = onChanged.mock.calls.length;
    await act(async () => {
      settle("final");
    });
    expect(promotePendingSessionKey).toHaveBeenCalledWith(PRINCIPAL, KEY_ID);
    expect(dropPendingSessionKey).not.toHaveBeenCalled();
    // The page reads the key again.
    expect(onChanged.mock.calls.length).toBeGreaterThan(changes);
  });

  it("drops that key once a final block refuses the grant after all", async () => {
    renderSession(null);
    await enableKey();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    await screen.findByText("Done. Final in a few minutes.");
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    expect(dropPendingSessionKey).not.toHaveBeenCalled();
    await act(async () => {
      settle("failed");
    });
    expect(dropPendingSessionKey).toHaveBeenCalledWith(PRINCIPAL, KEY_ID);
    expect(promotePendingSessionKey).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "shows a pending grant without a second key offer (profile Control %s)",
    async (profileControl) => {
      const pendingKey = {
        ...storedKey,
        keyId: KEY_ID,
        grantTxId: draft.txId,
        pendingUntilMs: Date.UTC(2026, 11, 7),
      };
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={client}>
          <ChainIdentitySession
            wallet={WALLET}
            config={{} as never}
            principalId={PRINCIPAL}
            sessionKey={null}
            pendingKey={pendingKey as never}
            profileControl={profileControl}
            onChanged={jest.fn()}
          />
        </QueryClientProvider>
      );
      expect(
        await screen.findByText(
          "This browser's new key works once the change is final, in a few minutes."
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Give this browser a key" })
      ).not.toBeInTheDocument();
    }
  );

  it("forgets the key as soon as a block holds the revoke", async () => {
    const onChanged = renderSession(storedKey);
    fireEvent.click(await screen.findByRole("button", { name: "Turn off" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    expect(
      await screen.findByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    expect(forgetSessionKey).toHaveBeenCalledWith(PRINCIPAL);
    expect(
      (forgetSessionKey as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan(onChanged.mock.invocationCallOrder[0]!);
  });
});

describe("ChainIdentitySession on the profile Control tab", () => {
  it("keeps the existing text and asks for confirmation before granting a key", async () => {
    renderSession(null, true);
    expect(
      screen.getByText(
        "Your wallet signs once to give this browser a key for 30 days."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^With it, this browser signs your REP and NIC ratings/)
    ).toBeInTheDocument();
    await enableKey();
    expect(
      await screen.findByRole("button", { name: "Sign with wallet" })
    ).toBeEnabled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it.each(["draft", "submission"] as const)(
    "keeps the browser key off after SIGNER_THRESHOLD during %s and asks again before retrying",
    async (stage) => {
      const refusal = new ChainGatewayError(
        422,
        "inadmissible",
        "0x0212 SIGNER_THRESHOLD, detail 0"
      );
      if (stage === "draft") {
        jest.mocked(draftOperation).mockRejectedValueOnce(refusal);
      } else {
        jest.mocked(submitAndAwait).mockRejectedValueOnce(refusal);
      }

      const onChanged = renderSession(null, true);
      await enableKey();
      const sign = { name: "Sign with wallet" };
      if (stage === "submission") {
        const confirm = await screen.findByRole("button", sign);
        expect(mockSign).not.toHaveBeenCalled();
        fireEvent.click(confirm);
      }

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(/^Nothing changed\./);
      expect(alert).toHaveTextContent(
        "The wallets that signed don't meet the signing rules for this. Its reason code is SIGNER_THRESHOLD."
      );
      expect(alert).not.toHaveTextContent(/reload the page/i);
      expect(alert).not.toHaveTextContent(/detail 0|fee was still charged/);
      expect(screen.queryByRole("button", sign)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Turn off" })).toBeNull();
      expect(keepPendingSessionKey).not.toHaveBeenCalled();
      expect(promotePendingSessionKey).not.toHaveBeenCalled();
      expect(writeOutcome).not.toHaveBeenCalled();
      expect(onChanged).not.toHaveBeenCalled();

      await enableKey();
      expect(await screen.findByRole("button", sign)).toBeEnabled();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(planSession).toHaveBeenCalledTimes(2);
      const attempts = stage === "draft" ? 0 : 1;
      expect(mockSign).toHaveBeenCalledTimes(attempts);
      expect(submitAndAwait).toHaveBeenCalledTimes(attempts);
    }
  );

  it("shows the expiry and the existing Turn off action with a key", async () => {
    renderSession(storedKey, true);
    expect(screen.getByText(/^On until [^.]+\.$/)).toBeInTheDocument();
    expect(
      screen.getByText(/^This browser signs your REP and NIC ratings/)
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Turn off" }));
    expect(
      await screen.findByRole("button", { name: "Sign with wallet" })
    ).toBeEnabled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it("shows only the support message if this browser cannot keep a key", async () => {
    jest.mocked(canHoldSessionKey).mockResolvedValueOnce(false);
    renderSession(null, true);
    expect(
      await screen.findByText(/This browser can't keep a key safely/)
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
