import { act, renderHook, waitFor } from "@testing-library/react";
import { useProxyTdhWrite } from "@/components/user/proxy-tdh/useProxyTdhWrite";
import { ptdhRevokeRequest } from "@/lib/chain-ptdh/ops";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  identityRulesOf,
  ptdhSignStop,
  walletRulesOf,
} from "@/lib/chain-ptdh/signRules";
import type { Hex } from "viem";

const mockWallet: Hex = ("0x" + "11".repeat(20)) as Hex;
const principal: Hex = ("0x" + "22".repeat(32)) as Hex;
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
  useChainSigner: () => () => mockWallet,
}));
jest.mock("@/components/user/proxy-tdh/useProxyTdhSigner", () => ({
  useProxyTdhSigner: () => ({ wallet: mockWallet }),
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
  expect(build).toHaveBeenCalledTimes(2);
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
