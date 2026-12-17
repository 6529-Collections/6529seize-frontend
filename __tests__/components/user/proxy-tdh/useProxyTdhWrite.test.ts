import { act, renderHook, waitFor } from "@testing-library/react";
import { useProxyTdhWrite } from "@/components/user/proxy-tdh/useProxyTdhWrite";
import {
  ptdhEndSetRequest,
  ptdhGrantRequest,
  ptdhRevokeRequest,
} from "@/lib/chain-ptdh/ops";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  type PtdhWriteOp,
  identityRulesOf,
  ptdhSignStop,
  walletRulesOf,
} from "@/lib/chain-ptdh/signRules";
import { ptdhRateRequest } from "@/lib/chain-ptdh/rate";
import { GRANT_SCOPE_FLAG } from "@/lib/chain/codec/ops";
import type { Hex } from "viem";

const mockWallet: Hex = ("0x" + "11".repeat(20)) as Hex;
const principal: Hex = ("0x" + "22".repeat(32)) as Hex;
let mockAccount: Hex = mockWallet;
let mockProfile = "me";
let mockDirect = true;
const mockSign = jest.fn();
const mockInvalidate = jest.fn();
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}));
jest.mock("wagmi", () => ({
  WagmiContext: jest.requireActual("react").createContext({}),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => mockAccount,
}));
jest.mock("@/components/user/proxy-tdh/useProxyTdhSigner", () => ({
  useProxyTdhSigner: () => ({
    wallet: mockDirect ? mockWallet : null,
    identity: { id: mockProfile },
  }),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { getStatus: jest.fn(), getIdentityByWallet: jest.fn() },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  mockDirect = true;
  mockAccount = mockWallet;
  mockProfile = "me";
  (chainGateway.getStatus as jest.Mock).mockResolvedValue({
    ready: true,
    ruleVersion: 17,
  });
  (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue({
    principalId: principal,
  });
  (chainGatewayGet as jest.Mock).mockImplementation(async (path: string) =>
    path.startsWith("/v1/policy/") ? { account: principal, policy: null } : null
  );
  (draftOperation as jest.Mock).mockResolvedValue({ fee: { maxFee: "42" } });
  mockSign.mockResolvedValue("0x1234");
  (submitAndAwait as jest.Mock).mockResolvedValue(undefined);
});

function begin() {
  const { result } = renderHook(() => useProxyTdhWrite(principal));
  const build = jest.fn((address: Hex) => ({
    operation: ptdhRevokeRequest(
      { principal, signer: { kind: "wallet", address } },
      { grantIds: [principal] }
    ),
    note: ["End"],
  }));
  act(() => result.current.start({ op: "PTDH_REVOKE", key: principal }, build));
  return { result, build };
}

test("a stale gateway stops before drafting", async () => {
  (chainGateway.getStatus as jest.Mock).mockRejectedValueOnce(new Error("503"));
  const { result } = begin();
  await waitFor(() => expect(result.current.state.kind).toBe("failed"));
  expect(draftOperation).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
});

test.each(["offline", "rebound", "grant"] as const)(
  "confirm rechecks before prompting for a signature (%s)",
  async (change) => {
    const { result, build } = begin();
    await waitFor(() => expect(result.current.state.kind).toBe("confirm"));
    if (change === "offline")
      (chainGateway.getStatus as jest.Mock).mockResolvedValue({
        ruleVersion: 17,
        ready: false,
      });
    if (change === "rebound")
      (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue(null);
    if (change === "grant")
      build.mockImplementationOnce(() => {
        throw new Error("grant ended");
      });
    await act(async () => result.current.confirm());
    expect(result.current.state.kind).toBe("failed");
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  }
);

test("only confirm signs, then inclusion refreshes the lists", async () => {
  const { result, build } = begin();
  await waitFor(() =>
    expect(result.current.state).toMatchObject({ kind: "confirm", maxFee: 42n })
  );
  expect(mockSign).not.toHaveBeenCalled();
  await act(async () => result.current.confirm());
  expect(build).toHaveBeenCalledTimes(3);
  expect(mockSign).toHaveBeenCalledTimes(1);
  expect(submitAndAwait).toHaveBeenCalledTimes(1);
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["PROXY_TDH"] });
});

test("a helper cannot end a grant and everyday permission cannot extend one", () => {
  const rules = (kind: number) => ({
    ruleVersion: 17,
    identityRules: null,
    walletRules: walletRulesOf(
      {
        lock: null,
        policy: {
          members: [{ address: mockWallet, kind }],
          rules: {
            everyday: { member: 0 },
            policy: { all: [{ member: 0 }, { member: 1 }] },
          },
        },
      },
      mockWallet
    ),
  });
  expect(ptdhSignStop("PTDH_REVOKE", rules(3), mockWallet)).toEqual({
    kind: "walletRules",
  });
  expect(ptdhSignStop("PTDH_REVOKE", rules(1), mockWallet)).toBeNull();
  expect(ptdhSignStop("PTDH_RATE", rules(1), mockWallet)).toBeNull();
  expect(ptdhSignStop("PTDH_END_SET", rules(1), mockWallet)).toEqual({
    kind: "walletRules",
  });
});

test("money policy stops missing rules and respects bound membership", () => {
  const member = { address: mockWallet, index: 1, bound: true };
  const another = { address: "0x" + "ff".repeat(20), index: 2, bound: true };
  const stop = (rules: unknown[], bound = true) =>
    ptdhSignStop(
      "PTDH_GRANT",
      {
        walletRules: null,
        ruleVersion: 17,
        identityRules: identityRulesOf({
          policy: { members: [{ ...member, bound }, another], rules },
        }),
      },
      mockWallet
    );
  expect(stop([])).toEqual({ kind: "identityNoRule" });
  expect(stop([{ class: "money", alone: [2] }])).toEqual({
    kind: "identityRules",
    alone: [another.address],
  });
  expect(stop([{ class: "money", alone: [1] }], false)).toEqual({
    kind: "identityRules",
    alone: [],
  });
  expect(
    stop([
      {
        class: "money",
        tree: { op: "any", of: [{ op: "member", member: 1 }] },
      },
    ])
  ).toBeNull();
});

// Use each genuine operation builder. Only the gateway and wallet are fake.
function operation(op: PtdhWriteOp, address: Hex) {
  const actor = { principal, signer: { kind: "wallet", address } } as const;
  const grantId: Hex = `0x${"33".repeat(32)}`;
  const target: Hex = `0x${"44".repeat(32)}`;
  const grantee = {
    kind: "identity",
    principalId: target,
    wallet: null,
  } as const;
  switch (op) {
    case "PTDH_GRANT":
      return ptdhGrantRequest(actor, {
        scope: {
          flags: GRANT_SCOPE_FLAG.NIC,
          categories: [],
          repWaves: [],
          waves: [],
          decisions: [],
        },
        tdhDay: 20800,
        endDay: 20830,
        grantorWallets: [address],
        grantees: [grantee],
        amounts: [5n],
      });
    case "PTDH_REVOKE":
      return ptdhRevokeRequest(actor, { grantIds: [grantId] });
    case "PTDH_END_SET":
      return ptdhEndSetRequest(actor, {
        grant: {
          grantId,
          grantor: principal,
          grantee,
          endDay: 20830,
          status: "active",
        },
        tdhDay: 20800,
        endDay: 20820,
      });
    case "PTDH_RATE":
      return ptdhRateRequest(actor, {
        grantId,
        target,
        matter: "rep",
        category: "Art",
        value: 3n,
        priorVersion: 1n,
      });
  }
}

describe.each([
  "PTDH_GRANT",
  "PTDH_REVOKE",
  "PTDH_END_SET",
  "PTDH_RATE",
] as const)("%s wallet prompt", (op) => {
  test.each([
    "same",
    "wallet",
    "profile",
    "proxy then back",
    "rebound",
    "authority",
    "unavailable",
    "new details",
    "unmount",
  ] as const)("checks again after the prompt (%s)", async (change) => {
    let release!: (sig: string) => void;
    const signature = new Promise<string>((resolve) => {
      release = resolve;
    });
    mockSign.mockReturnValueOnce(signature);
    const { result, rerender, unmount } = renderHook(() =>
      useProxyTdhWrite(principal)
    );
    let detail = "reviewed";
    act(() => {
      result.current.start(
        { op, key: op === "PTDH_GRANT" ? "grant" : principal },
        (address) => ({
          operation: operation(op, address),
          note: [detail],
        })
      );
    });
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: "confirm",
        maxFee: 42n,
      })
    );
    expect(mockSign).not.toHaveBeenCalled();
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.confirm();
    });
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    expect(submitAndAwait).not.toHaveBeenCalled();
    if (change === "wallet") mockAccount = `0x${"55".repeat(20)}`;
    if (change === "profile") {
      mockProfile = "another";
      rerender();
    }
    if (change === "proxy then back") {
      mockDirect = false;
      rerender();
      mockDirect = true;
      rerender();
    }
    if (change === "rebound")
      (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue(null);
    if (change === "authority")
      (chainGateway.getStatus as jest.Mock).mockResolvedValue({
        ready: true,
        ruleVersion: 18,
      });
    if (change === "unavailable")
      (chainGateway.getStatus as jest.Mock).mockRejectedValue(new Error("503"));
    if (change === "new details") detail = "changed";
    if (change === "unmount") unmount();
    await act(async () => {
      release("0x1234");
      await pending;
    });
    expect(draftOperation).toHaveBeenCalledTimes(1);
    expect(mockSign).toHaveBeenCalledTimes(1);
    if (change === "same") {
      expect(submitAndAwait).toHaveBeenCalledTimes(1);
      expect(submitAndAwait).toHaveBeenCalledWith(
        { fee: { maxFee: "42" } },
        [{ role: 0, keyType: 1, sig: "0x1234" }],
        undefined,
        "included",
        undefined,
        expect.any(Function)
      );
      expect(result.current.state.kind).toBe("done");
    } else {
      expect(submitAndAwait).not.toHaveBeenCalled();
      expect(mockInvalidate).not.toHaveBeenCalled();
      if (change !== "unmount") {
        expect(result.current.state).toMatchObject({
          kind: "failed",
          error: { reason: "stated" },
        });
        expect(result.current.locked).toBe(false);
      }
    }
  });
});

test.each(["unchanged", "wallet", "profile", "draft", "unmount"] as const)(
  "checks the sender at gateway handoff after loading nonce state (%s)",
  async (change) => {
    let release!: () => void;
    const loading = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handoff = jest.fn();
    (submitAndAwait as jest.Mock).mockImplementationOnce(
      async (
        draft: { fee: { maxFee: string } },
        _signatures: unknown,
        _signal: unknown,
        _until: unknown,
        _onSubmitted: unknown,
        beforeSubmit: () => undefined
      ) => {
        await loading;
        if (change === "draft") draft.fee.maxFee = "43";
        beforeSubmit();
        handoff();
      }
    );
    const { result, rerender, unmount } = renderHook(() =>
      useProxyTdhWrite(principal)
    );
    act(() => {
      result.current.start(
        { op: "PTDH_REVOKE", key: principal },
        (address) => ({
          operation: operation("PTDH_REVOKE", address),
          note: ["End"],
        })
      );
    });
    await waitFor(() => expect(result.current.state.kind).toBe("confirm"));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.confirm();
    });
    await waitFor(() => expect(submitAndAwait).toHaveBeenCalledTimes(1));
    expect(handoff).not.toHaveBeenCalled();
    if (change === "wallet") mockAccount = `0x${"55".repeat(20)}`;
    if (change === "profile") {
      mockProfile = "another";
      rerender();
    }
    if (change === "unmount") unmount();
    await act(async () => {
      release();
      await pending;
    });
    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(submitAndAwait).toHaveBeenCalledTimes(1);
    expect(handoff).toHaveBeenCalledTimes(change === "unchanged" ? 1 : 0);
    if (change !== "unchanged" && change !== "unmount") {
      expect(result.current.state).toMatchObject({
        kind: "failed",
        error: { reason: "stated" },
      });
      expect(mockInvalidate).not.toHaveBeenCalled();
    }
  }
);
