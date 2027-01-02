import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import ProxyTdhGrantEntry from "@/components/user/proxy-tdh/ProxyTdhGrantEntry";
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
let mockAccount = mockWallet;
let mockDirect = true;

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
  useChainSigner: () => () => mockAccount,
}));
jest.mock("@/components/user/proxy-tdh/useProxyTdhSigner", () => ({
  useProxyTdhSigner: () => ({ wallet: mockDirect ? mockWallet : null }),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getStatus: jest.fn(),
    getIdentityByWallet: jest.fn(),
    getIdentityByHandle: jest.fn(),
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  mockAccount = mockWallet;
  mockDirect = true;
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
function mockOwner(held: PtdhGrant, handle = "alice") {
  (readIdentityFacts as jest.Mock).mockResolvedValue(facts);
  (readGrantFacts as jest.Mock).mockResolvedValue(facts);
  (readRecipient as jest.Mock).mockResolvedValue({
    kind: "identity",
    identity: {
      principalId: target,
      handle,
      kind: "person",
      status: "active",
    },
  });
  (ptdhGateway.grantsByHolder as jest.Mock).mockResolvedValue([held]);
  (readPtdhRate as jest.Mock).mockResolvedValue(rating);
}
function owner(held = grant) {
  mockOwner(held);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <ProxyTdhOwnWrites
        renderHeader={(trigger) => <header>{trigger}</header>}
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
async function reviewGrant(endDay?: number) {
  owner();
  fireEvent.click(button("Grant proxy TDH"));
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Grant proxy TDH" })
  );
  await screen.findByLabelText("To");
  fill("To", "alice");
  fireEvent.click(screen.getByLabelText("NIC"));
  fill("Amount", "10");
  if (endDay !== undefined) {
    fireEvent.click(screen.getByLabelText("A date"));
    fill("End date", dateOfDay(endDay));
  }
  await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled(), {
    timeout: 3000,
  });
  fireEvent.click(button("Grant proxy TDH"));
}
test("the grant review stays usable outside the locked inputs", async () => {
  await reviewGrant();
  const sign = await screen.findByRole("button", { name: "Sign with wallet" });
  expect(screen.getByLabelText("To")).toBeDisabled();
  expect(button("Close")).toBeDisabled();
  expect(sign).toBeEnabled();
  expect(sign.closest("fieldset")).toBeNull();
  const cancel = button("Cancel");
  expect(cancel).toBeEnabled();
  fireEvent.click(cancel);
  await waitFor(() => expect(button("Close")).toBeEnabled());
  expect(screen.getByLabelText("To")).toHaveValue("alice");
  fireEvent.click(button("Close"));
  expect(button("Grant proxy TDH")).toHaveFocus();
  expect(mockSign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
});
test("grant rechecks the recipient after review", async () => {
  await reviewGrant();
  await confirmChanged(() =>
    (readRecipient as jest.Mock).mockResolvedValue({
      kind: "noHandle",
      handle: "alice",
    })
  );
});
test.each([
  [20801, "It can end from Dec 17, 2026 to Dec 15, 2027."],
  [null, "no end date can be checked"],
] as const)("grant rechecks TDH day %s", async (tdhDay, message) => {
  await reviewGrant(20803);
  await confirmChanged(() =>
    (readGrantFacts as jest.Mock).mockResolvedValue({ ...facts, tdhDay })
  );
  expect(screen.getByRole("alert")).toHaveTextContent(message);
});
function renderRecipient(name = "alice") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const entry = (name: string) => (
    <QueryClientProvider client={client}>
      <ProxyTdhGrantEntry
        key={name}
        recipient={{ handle: name, principalId: target }}
      />
    </QueryClientProvider>
  );
  const { rerender, unmount } = render(entry(name));
  return {
    client,
    visit: (handle: string) => rerender(entry(handle)),
    unmount,
  };
}

function expectManageOnly() {
  const link = screen.getByRole("link", { name: /Manage grants/ });
  expect(link).toHaveAttribute("href", `/${mockWallet}/proxy`);
  expect(screen.getAllByRole("listitem")).toEqual([link.closest("li")]);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText(/To revoke a grant/)).not.toBeInTheDocument();
}

test("the management link stands alone while the identity loads and after a failed read", async () => {
  (chainGateway.getIdentityByWallet as jest.Mock).mockRejectedValue(
    new Error("offline")
  );
  renderRecipient();
  expectManageOnly();
  await screen.findByRole("alert");
  expectManageOnly();
});

test.each([null, { principalId: principal, primary: other, wallets: [] }])(
  "the link stays available without a matching identity (%p)",
  async (identity) => {
    (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue(identity);
    renderRecipient();
    await screen.findByText(/You have no identity/);
    expectManageOnly();
  }
);

test("the same network identity can only follow the management link", async () => {
  (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue({
    principalId: target,
    primary: mockWallet,
    wallets: [],
  });
  const { client } = renderRecipient();
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expectManageOnly();
});

test("an invalid recipient or missing signer hides the whole entry", () => {
  const { visit } = renderRecipient("!");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  mockDirect = false;
  visit("alice");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  expect(chainGateway.getIdentityByWallet).not.toHaveBeenCalled();
});

async function openRecipient(handle = "alice", display = handle) {
  mockOwner(grant, handle);
  (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue({
    principalId: principal,
    primary: mockWallet,
    wallets: [mockWallet],
  });
  (chainGateway.getIdentityByHandle as jest.Mock).mockResolvedValue({
    principalId: target,
    handle,
    kind: "person",
    status: "active",
  });
  const page = renderRecipient(handle);
  fireEvent.click(
    await screen.findByRole("button", { name: "Grant proxy TDH" })
  );
  const input = await screen.findByLabelText("To");
  expect(input).toHaveValue(display);
  expect(input).toHaveAttribute("readonly");
  return page;
}

test("the mobile grant sheet stays open until the user finishes reviewing", async () => {
  const width = jest.replaceProperty(window, "innerWidth", 390);
  try {
    await openRecipient();
    const sheet = await screen.findByRole("dialog", {
      name: "Grant proxy TDH",
    });
    const controls = within(sheet);
    fireEvent.click(controls.getByLabelText("NIC"));
    fill("Amount", "10");
    const submit = controls.getByRole("button", { name: "Grant proxy TDH" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    const cancel = await controls.findByRole("button", { name: "Cancel" });
    const close = controls.getByRole("button", { name: "Close" });
    expect(close).toBeDisabled();
    fireEvent.keyDown(cancel, { key: "Escape" });
    expect(cancel).toBeEnabled();
    fireEvent.click(cancel);
    await waitFor(() => expect(close).toBeEnabled());
    expect(controls.getByLabelText("Amount")).toHaveValue("10");
    fireEvent.click(close);
    await waitFor(() => expect(sheet).not.toBeInTheDocument());
    expect(button("Grant proxy TDH")).toHaveFocus();
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  } finally {
    width.restore();
  }
});

test("review names the visited recipient and refuses a moved handle before signing", async () => {
  await openRecipient();
  fireEvent.click(screen.getByLabelText("NIC"));
  fill("Amount", "10");
  await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled());
  fireEvent.click(button("Grant proxy TDH"));
  await confirmChanged(() => {
    expect(screen.getByText(new RegExp("alice.*" + target))).toBeVisible();
    expect(chainGateway.getIdentityByHandle).toHaveBeenCalledWith(
      "alice",
      undefined,
      "head"
    );
    (chainGateway.getIdentityByHandle as jest.Mock).mockResolvedValue({
      principalId: other,
      handle: "alice",
    });
  });
});

test("profile grants keep T- through review and reject a changed handle before signing", async () => {
  await openRecipient("t-northlight", "T-northlight");
  fireEvent.click(screen.getByLabelText("NIC"));
  fill("Amount", "10");
  await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled());
  fireEvent.click(button("Grant proxy TDH"));
  await confirmChanged(() => {
    expect(
      screen.getByText(new RegExp("T-northlight.*" + target))
    ).toBeVisible();
    expect(readRecipient).toHaveBeenCalledWith({
      kind: "handle",
      handle: "t-northlight",
    });
    expect(chainGateway.getIdentityByHandle).toHaveBeenCalledWith(
      "t-northlight",
      undefined,
      "head"
    );
    (chainGateway.getIdentityByHandle as jest.Mock).mockResolvedValue({
      principalId: target,
      handle: "northlight",
      kind: "person",
      status: "active",
    });
  });
});

test("a visited profile cannot silently prefill another identity", async () => {
  await openRecipient();
  (chainGateway.getIdentityByHandle as jest.Mock).mockResolvedValue(null);
  fireEvent.click(screen.getByLabelText("NIC"));
  fill("Amount", "10");
  await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled());
  fireEvent.click(button("Grant proxy TDH"));
  await screen.findByRole("alert");
  expect(draftOperation).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
});

test.each([
  "same",
  "wallet",
  "sender",
  "rule",
  "head",
  "final",
  "offline",
  "payload",
  "reroute",
  "proxy",
  "unmount",
] as const)(
  "checks a late profile grant signature once (%s)",
  async (change) => {
    const page = await openRecipient();
    let release!: (signature: Hex) => void;
    const pending = new Promise<Hex>((resolve) => {
      release = resolve;
    });
    mockSign.mockReturnValueOnce(pending);
    fireEvent.click(screen.getByLabelText("NIC"));
    fill("Amount", "10");
    await waitFor(() => expect(button("Grant proxy TDH")).toBeEnabled());
    fireEvent.click(button("Grant proxy TDH"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    expect(submitAndAwait).not.toHaveBeenCalled();

    if (change === "wallet") mockAccount = target.slice(0, 42) as Hex;
    if (change === "sender")
      (chainGateway.getIdentityByWallet as jest.Mock).mockResolvedValue({
        principalId: other,
      });
    if (change === "rule")
      (chainGateway.getStatus as jest.Mock).mockResolvedValue({
        ready: true,
        ruleVersion: 18,
      });
    if (change === "head")
      (chainGateway.getIdentityByHandle as jest.Mock).mockResolvedValue(null);
    if (change === "final")
      (readRecipient as jest.Mock).mockResolvedValue({
        kind: "noHandle",
        handle: "alice",
      });
    if (change === "offline")
      (chainGateway.getStatus as jest.Mock).mockRejectedValue(
        new Error("offline")
      );
    if (change === "payload") {
      const [draft] = mockSign.mock.calls[0] as [{ fee: { maxFee: string } }];
      draft.fee.maxFee = "99";
    }
    if (change === "reroute") page.visit("bob");
    if (change === "proxy") {
      mockDirect = false;
      page.visit("alice");
      mockDirect = true;
      page.visit("alice");
    }
    if (change === "unmount") page.unmount();

    await act(async () => {
      release("0x1234");
      await pending;
    });
    if (change === "same") {
      await waitFor(() => expect(submitAndAwait).toHaveBeenCalledTimes(1));
    } else {
      if (!["reroute", "proxy", "unmount"].includes(change)) {
        expect(await screen.findByRole("alert")).toHaveTextContent(
          "Signature discarded"
        );
      }
      expect(submitAndAwait).not.toHaveBeenCalled();
    }
    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(draftOperation).toHaveBeenCalledTimes(1);
  }
);

test.each([
  [20803, "Pick a day from Dec 18, 2026 to Jan 1, 2027."],
  [20818, "It ends within 2 days, so it can't end any sooner."],
] as const)("end date rechecks TDH day %i", async (tdhDay, message) => {
  owner();
  fireEvent.click(button(/Change when/));
  fill("Ends on", dateOfDay(20804));
  await waitFor(() => expect(button("Set this end date")).toBeEnabled());
  fireEvent.click(button("Set this end date"));
  await confirmChanged(() =>
    (readIdentityFacts as jest.Mock).mockResolvedValue({
      ...facts,
      tdhDay,
    })
  );
  expect(screen.getByRole("alert")).toHaveTextContent(message);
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
