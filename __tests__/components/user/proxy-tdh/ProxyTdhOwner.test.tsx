import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProxyTdhOwnWrites from "@/components/user/proxy-tdh/ProxyTdhOwnWrites";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  readRecipient,
  readScopeObject,
  readGrantFacts,
  readIdentityFacts,
} from "@/lib/chain-ptdh/grantReads";
import { readPtdhRate } from "@/lib/chain-ptdh/rateReads";
import { ptdhGateway, type PtdhGrant } from "@/lib/chain-ptdh/gateway";
import {
  scopeViewOf,
  scopeOfKind,
  dateOfDay,
} from "@/lib/chain-ptdh/grantRules";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import type { Hex } from "viem";

const mockWallet: Hex = ("0x" + "11".repeat(20)) as Hex;
const principal: Hex = ("0x" + "22".repeat(32)) as Hex;
const mockSign = jest.fn();

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  useChainRuleVersion: () => 17,
}));
jest.mock("@/lib/chain-ptdh/grantReads", () => ({
  ...jest.requireActual("@/lib/chain-ptdh/grantReads"),
  readRecipient: jest.fn(),
  readScopeObject: jest.fn(),
  readGrantFacts: jest.fn(),
  readIdentityFacts: jest.fn(),
}));
jest.mock("@/lib/chain-ptdh/rateReads", () => ({
  ...jest.requireActual("@/lib/chain-ptdh/rateReads"),
  readPtdhRate: jest.fn(),
}));
jest.mock("@/lib/chain-ptdh/gateway", () => ({
  ptdhGateway: { grantsByHolder: jest.fn() },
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
  ...jest.requireActual("@/lib/chain-identity/gateway"),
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

const other: Hex = ("0x" + "44".repeat(32)) as Hex;
const target: Hex = ("0x" + "88".repeat(32)) as Hex;
const scope = scopeOfKind("nic");
if (!scope) throw new Error("Missing scope");
const grant: PtdhGrant = {
  grantor: other,
  grantId: ("0x" + "55".repeat(32)) as Hex,
  index: 1,
  grantee: { kind: "identity", principalId: principal, wallet: null },
  status: "active",
  amount: "40",
  held: "0",
  used: { rep: "0", nic: "0", waveRep: "0" },
  endDay: 20820,
  settleDay: 0,
  cutDay: 0,
  votesEnded: false,
  scope: scopeViewOf(scope),
};
const facts = {
  principalId: principal,
  tdhDay: 20800,
  tdh: 1000n,
  wallets: [mockWallet],
  status: "active",
  granted: [],
  holder: { gave: { grants: 0, nic: "0", used: { nic: "0" } } },
  spent: { nic: 0n },
};
const rating = { current: 0n, maxMagnitude: 40n, priorVersion: 0n };
function owner(held = grant) {
  (readIdentityFacts as jest.Mock).mockResolvedValue(facts);
  (readGrantFacts as jest.Mock).mockResolvedValue(facts);
  (readRecipient as jest.Mock).mockResolvedValue({
    kind: "identity",
    identity: {
      principalId: target,
      handle: "alice",
      kind: "person",
      status: "active",
    },
  });
  (ptdhGateway.grantsByHolder as jest.Mock).mockResolvedValue([held]);
  (readPtdhRate as jest.Mock).mockResolvedValue(rating);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <ProxyTdhOwnWrites
        locale="en-US"
        wallet={mockWallet}
        principalId={principal}
        lists={{ gave: [], holds: [held], handles: { [other]: "simo" } }}
      >
        {(actions) => actions("held")(held)}
      </ProxyTdhOwnWrites>
    </QueryClientProvider>
  );
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function confirmChanged(change: () => void) {
  const sign = await screen.findByRole("button", { name: "Sign with wallet" });
  expect(document.activeElement).toBe(
    screen.getByRole("group", { name: "Review the change and network fee" })
  );
  expect(draftOperation).toHaveBeenCalledTimes(1);
  change();
  fireEvent.click(sign);
  await screen.findByRole("alert");
  expect(mockSign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
}
test("grant rechecks the recipient after review", async () => {
  owner();
  fireEvent.click(button("Grant proxy TDH"));
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Grant proxy TDH" })
  );
  await screen.findByLabelText("To");
  fill("To", "alice");
  fireEvent.click(screen.getByLabelText("NIC"));
  fill("Amount", "10");
  await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled(), {
    timeout: 3000,
  });
  fireEvent.click(button("Grant proxy TDH"));
  await confirmChanged(() =>
    (readRecipient as jest.Mock).mockResolvedValue({
      kind: "noHandle",
      handle: "alice",
    })
  );
});
test("change of end date rechecks the TDH day", async () => {
  owner();
  fireEvent.click(button(/Change when/));
  fill("Ends on", dateOfDay(20804));
  await waitFor(() => expect(button("Set this end date")).toBeEnabled());
  fireEvent.click(button("Set this end date"));
  await confirmChanged(() =>
    (readIdentityFacts as jest.Mock).mockResolvedValue({
      ...facts,
      tdhDay: 20803,
    })
  );
});
test("revoke rechecks that the grant is still active", async () => {
  owner();
  fireEvent.click(button(/End a proxy/));
  await confirmChanged(() =>
    (ptdhGateway.grantsByHolder as jest.Mock).mockResolvedValue([
      { ...grant, status: "ended" },
    ])
  );
});
test("can clear wave REP on a closed wave", async () => {
  const waveScope = scopeOfKind("waveRep");
  if (!waveScope) throw new Error("Missing scope");
  owner({ ...grant, scope: scopeViewOf(waveScope) });
  (readScopeObject as jest.Mock).mockResolvedValue({
    found: true,
    id: target,
    open: false,
  });
  (readPtdhRate as jest.Mock).mockResolvedValue({ ...rating, current: 9n });
  fireEvent.click(button(/Rate on behalf/));
  fill("Wave link or ID", target);
  fireEvent.click(button("Check rating"));
  expect(await screen.findByLabelText("New rating")).toHaveFocus();
  fill("New rating", "0");
  fireEvent.click(button("Review rating"));
  await screen.findByRole("button", { name: "Sign with wallet" });
  expect(draftOperation).toHaveBeenCalledWith(
    expect.objectContaining({
      opType: "PTDH_RATE",
      body: expect.objectContaining({ value: "0" }),
    }),
    expect.any(String)
  );
  expect(mockSign).not.toHaveBeenCalled();
});

test("rates an identity through a linked wallet", async () => {
  owner();
  (readRecipient as jest.Mock).mockResolvedValue({
    kind: "wallet",
    wallet: mockWallet,
    of: { principalId: target },
  });
  fireEvent.click(button(/Rate on behalf/));
  fill("Identity handle or wallet address", mockWallet);
  fireEvent.click(button("Check rating"));
  expect(await screen.findByLabelText("New rating")).toHaveFocus();
  expect(readPtdhRate).toHaveBeenCalledWith(
    expect.anything(),
    grant,
    expect.objectContaining({ target }),
    expect.anything()
  );
});

test("rate accepts localized minus and refuses a changed rating version", async () => {
  owner();
  fireEvent.click(button(/Rate on behalf/));
  fill("Identity handle or wallet address", "alice");
  fireEvent.click(button("Check rating"));
  expect(await screen.findByLabelText("New rating")).toHaveFocus();
  fill("New rating", "−10");
  fireEvent.click(button("Review rating"));
  await confirmChanged(() =>
    (readPtdhRate as jest.Mock).mockResolvedValue({
      ...rating,
      priorVersion: 1n,
    })
  );
});
