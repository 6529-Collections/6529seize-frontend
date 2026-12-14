import { deserialize, serialize } from "node:v8";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { keccak256, stringToBytes, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import GovernanceConsole from "@/app/provenance/governance/_components/GovernanceConsole";
import SafeTxCard from "@/app/provenance/governance/_components/SafeTxCard";
import { makeClient } from "@/lib/provenance-governance/browserClient";
import { registryPins } from "@/lib/provenance-core/config/registries";
import { buildGovernanceSafeTxs } from "@/lib/provenance-core/governance";

const SAFE = registryPins[0]!.safe;
// A key made for these tests: the package recovers the wallet's signature, so it signs for real.
const signerAccount = privateKeyToAccount(
  keccak256(stringToBytes("6529.io provenance governance test signer"))
);
const OWNERS: Address[] = [
  signerAccount.address,
  "0xd4957eFe0D658A945D33e2D285D7ef103C3669de",
  "0xe98BA252eA2f4cF9a4F16De84930b9E7Ec205553",
];
const ZERO = "0x0000000000000000000000000000000000000000";

// jsdom lacks structuredClone, which the package uses to copy a SafeTx before checking it and
// every browser the site supports has. Node's serializer is the same structured clone algorithm.
globalThis.structuredClone ??= <T,>(value: T): T =>
  deserialize(serialize(value)) as T;

let connected: Address | undefined = OWNERS[0];
// "0x6001" stands for the v1.0.0 build the Museum registry runs; any other code is unknown.
let registryCode = "0x6001";
const walletCalls: { method: string; params?: unknown }[] = [];
const provider = {
  request: jest.fn(
    async ({ method, params }: { method: string; params?: unknown }) => {
      walletCalls.push({ method, params });
      // The default pin is the Museum's registry on Ethereum mainnet.
      if (method === "eth_chainId") return "0x1";
      if (method === "eth_signTypedData_v4") {
        const typed = JSON.parse((params as [string, string])[1]);
        const { EIP712Domain: _domain, ...types } = typed.types;
        return signerAccount.signTypedData({
          domain: typed.domain,
          types,
          primaryType: typed.primaryType,
          message: typed.message,
        });
      }
      throw new Error(method);
    }
  ),
};

jest.mock("wagmi", () => ({
  useAccount: () => ({ connector: { getProvider: async () => provider } }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: connected,
    seizeConnect: jest.fn(),
  }),
}));
jest.mock("@/lib/provenance-core/config/builds", () => {
  const actual = jest.requireActual("@/lib/provenance-core/config/builds");
  const { keccak256 } = jest.requireActual("viem");
  return {
    ...actual,
    buildForCodeHash: (hash: string | undefined) =>
      hash === keccak256("0x6001")
        ? actual.knownBuilds.find((b: { name: string }) => b.name === "v1.0.0")
        : undefined,
  };
});
// The chain, as the test Safe and Museum registry stand: owner is the Safe, nonce 19.
jest.mock("@/lib/provenance-governance/browserClient", () => ({
  pinnedRpcUrl: (chainId: number) => `https://rpc.test/${chainId}`,
  makeClient: jest.fn((chainId: number) => ({
    getChainId: async () => chainId,
    getBlockNumber: async () => 100n,
    getCode: async () => registryCode,
    readContract: async ({ functionName }: { functionName: string }) => {
      switch (functionName) {
        case "owner":
          return SAFE;
        case "pendingOwner":
          return ZERO;
        case "getOwners":
          return OWNERS;
        case "nonce":
          return 19n;
        case "VERSION":
          return "1.4.1";
        default:
          throw new Error(functionName);
      }
    },
  })),
}));
jest.mock("@/lib/provenance-core/safeInfo", () => ({
  readSafe: async () => ({
    address: SAFE,
    owners: OWNERS,
    threshold: 2,
    nonce: 19n,
    version: "1.4.1",
  }),
}));

// jsdom has no Response; the core reads only ok, status, the location header and text().
const fetchMock = jest.fn(async () => ({
  ok: true,
  status: 201,
  headers: { get: () => null },
  text: async () => "",
}));

beforeEach(() => {
  connected = OWNERS[0];
  registryCode = "0x6001";
  walletCalls.length = 0;
  fetchMock.mockClear();
  global.fetch = fetchMock as unknown as typeof fetch;
});

async function buildFreeze() {
  const user = userEvent.setup();
  render(<GovernanceConsole />);
  expect(
    await screen.findByText("Matches the pinned Safe")
  ).toBeInTheDocument();
  expect(screen.getByText("2 of 3 signers, next nonce 19")).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Call"), "freeze");
  await user.click(screen.getByRole("button", { name: "Add call" }));
  await user.click(
    screen.getByRole("button", { name: "Build Safe transactions" })
  );
  return { user, card: await screen.findByTestId("governance-safetx") };
}

describe("GovernanceConsole", () => {
  // The endpoint is mocked here; browserClient.test.ts checks the real one for each pinned chain.
  it("reads the default registry, the Museum's on Ethereum mainnet, through the endpoint pinned for its chain", async () => {
    render(<GovernanceConsole />);
    await screen.findByText("Matches the pinned Safe");
    expect(registryPins[0]!.chainId).toBe(1);
    expect(makeClient).toHaveBeenCalledWith(1, "https://rpc.test/1");
    expect(makeClient).not.toHaveBeenCalledWith(11155111, expect.anything());
  });

  it("marks the listed registries on Sepolia as test registries, and the Museum's mainnet registry as none", async () => {
    render(<GovernanceConsole />);
    await screen.findByText("Matches the pinned Safe");
    const radioOf = (name: string) =>
      screen.getByRole("radio", {
        name: new RegExp(name.replaceAll(/[().]/gu, String.raw`\$&`), "u"),
      });
    expect(registryPins.map((pin) => pin.chainId)).toEqual([
      1, 11155111, 11155111,
    ]);
    expect(radioOf(registryPins[0]!.name)).not.toHaveAccessibleName(
      /Test registry/u
    );
    for (const pin of registryPins.slice(1))
      expect(radioOf(pin.name)).toHaveAccessibleName(
        /Test registry on Sepolia/u
      );
  });

  it("builds a freeze as its own high-impact SafeTx with its decoded call and warning", async () => {
    const { card } = await buildFreeze();
    const c = within(card);
    expect(c.getByText("High impact")).toBeInTheDocument();
    expect(c.getByText(/Freezing cannot be undone/)).toBeInTheDocument();
    expect(c.getByText("freeze")).toBeInTheDocument();
    expect(c.getByText("One call to the registry")).toBeInTheDocument();
    expect(c.getByText("Nonce 19")).toBeInTheDocument();
    expect(c.getByText(/^0x[0-9a-f]{64}$/)).toBeInTheDocument();
  });

  it("batches registrations and shows each call's named arguments", async () => {
    const user = userEvent.setup();
    render(<GovernanceConsole />);
    await screen.findByText("Matches the pinned Safe");
    for (const literal of ["TYPE_A", "TYPE_B"]) {
      await user.clear(screen.getByLabelText("Literal"));
      await user.type(screen.getByLabelText("Literal"), literal);
      await user.click(screen.getByRole("button", { name: "Add call" }));
    }
    await user.click(
      screen.getByRole("button", { name: "Build Safe transactions" })
    );
    const card = within(await screen.findByTestId("governance-safetx"));
    expect(card.getByText("Routine")).toBeInTheDocument();
    expect(
      card.getByText("2 calls in one batch through MultiSendCallOnly")
    ).toBeInTheDocument();
    expect(card.getAllByText("registerRecordType")).toHaveLength(2);
    expect(card.getByText("TYPE_B")).toBeInTheDocument();
  });

  it("batches a publisher grant with a registration and warns for the grant", async () => {
    const user = userEvent.setup();
    render(<GovernanceConsole />);
    await screen.findByText("Matches the pinned Safe");
    await user.type(screen.getByLabelText("Literal"), "TYPE_A");
    await user.click(screen.getByRole("button", { name: "Add call" }));
    await user.selectOptions(screen.getByLabelText("Call"), "setPublisher");
    await user.type(screen.getByLabelText("Publisher key address"), OWNERS[1]!);
    await user.click(screen.getByRole("button", { name: "Add call" }));
    await user.click(
      screen.getByRole("button", { name: "Build Safe transactions" })
    );
    const cards = await screen.findAllByTestId("governance-safetx");
    expect(cards).toHaveLength(1);
    const card = within(cards[0]!);
    expect(card.getByText("High impact")).toBeInTheDocument();
    expect(
      card.getByText("2 calls in one batch through MultiSendCallOnly")
    ).toBeInTheDocument();
    expect(
      card.getByText(/A publisher key can open releases/)
    ).toBeInTheDocument();
  });

  it("shows why a form field is refused", async () => {
    const user = userEvent.setup();
    render(<GovernanceConsole />);
    await screen.findByText("Matches the pinned Safe");
    await user.type(screen.getByLabelText("Literal"), "HAS SPACE");
    await user.click(screen.getByRole("button", { name: "Add call" }));
    expect(screen.getByLabelText("Literal")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(screen.getByText(/Enter a valid literal/)).toBeInTheDocument();
  });

  it("signs, then posts to the service only after the signer confirms", async () => {
    const { user, card } = await buildFreeze();
    const c = within(card);
    await user.click(c.getByRole("button", { name: "Check and sign" }));
    expect(
      await c.findByText(/^Signed safeTxHash 0x[0-9a-f]{64}\.$/)
    ).toBeInTheDocument();
    expect(walletCalls.some((w) => w.method === "eth_signTypedData_v4")).toBe(
      true
    );

    const propose = c.getByRole("button", { name: "Propose" });
    expect(propose).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(c.getByRole("checkbox"));
    await user.click(propose);
    expect(await c.findByText(/Proposed\./)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      `https://api.safe.global/tx-service/eth/api/v1/safes/${SAFE}/multisig-transactions/`
    );
    // The service's old host answers with a redirect, which the post refuses to follow.
    expect(init.redirect).toBe("manual");
    expect(JSON.parse(init.body as string)).toMatchObject({
      nonce: "19",
      sender: OWNERS[0],
      signature: expect.stringMatching(/^0x[0-9a-f]{130}$/),
    });
  });

  it("blocks signing for an account that is not a signer of the Safe", async () => {
    connected = "0x000000000000000000000000000000000000bEEF";
    const { user, card } = await buildFreeze();
    const c = within(card);
    await user.click(c.getByRole("button", { name: "Check and sign" }));
    expect(
      await c.findByText("You are not a signer of this Safe.")
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(walletCalls.some((w) => w.method === "eth_signTypedData_v4")).toBe(
        false
      )
    );
    expect(
      c.queryByRole("button", { name: "Propose" })
    ).not.toBeInTheDocument();
  });

  it("shows calldata that does not decode as high impact and blocks signing it", async () => {
    const pin = registryPins[0]!;
    const [g] = buildGovernanceSafeTxs(pin, [{ kind: "freeze" }], 19n);
    // The same freeze calldata sent to another address than the pinned registry.
    const tampered = { ...g!, tx: { ...g!.tx, to: OWNERS[1]! } };
    const user = userEvent.setup();
    render(
      <SafeTxCard
        pin={pin}
        g={tampered}
        index={0}
        count={1}
        client={makeClient(pin.chainId, "")}
      />
    );
    expect(
      screen.getByText(/does not decode as governance calls for this registry/)
    ).toBeInTheDocument();
    expect(screen.getByText("High impact")).toBeInTheDocument();
    expect(screen.queryByText("freeze")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Check and sign" }));
    expect(
      await screen.findByText("operation 0 must call the pinned registry")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The safeTxHash shown is not the hash of this Safe transaction."
      )
    ).toBeInTheDocument();
    expect(walletCalls).toEqual([]);
  });

  it("blocks signing when the registry's code matches no known build", async () => {
    registryCode = "0x6002";
    const { user, card } = await buildFreeze();
    const c = within(card);
    await user.click(c.getByRole("button", { name: "Check and sign" }));
    expect(
      await c.findByText(
        "The registry's code matches no known ProvenanceRegistry build."
      )
    ).toBeInTheDocument();
    expect(walletCalls).toEqual([]);
  });
});

describe("GovernanceConsole with a registry from a link", () => {
  it("reads the linked registry's owner as its Safe and marks it as not listed", async () => {
    render(
      <GovernanceConsole
        requested={{
          chainId: 11155111,
          registry: "0x1111111111111111111111111111111111111111",
        }}
      />
    );
    expect(
      await screen.findByText("Registry opened from a link")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/6529 does not list this registry/u)
    ).toBeInTheDocument();
    // The page reads through its own endpoint for the network.
    expect(
      screen.getByText("Read through ethereum-sepolia-rpc.publicnode.com")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /Registry opened from a link/u })
    ).toBeChecked();
    expect(
      await screen.findByText("Matches the pinned Safe")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add the profile registrations" })
    ).toBeInTheDocument();
  });

  it("refuses a registry on a chain the page names no endpoint for", () => {
    render(
      <GovernanceConsole
        requested={{
          chainId: 100,
          registry: "0x1111111111111111111111111111111111111111",
        }}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /chain 100 is not one of them/u
    );
    expect(screen.queryByText("Registry opened from a link")).toBeNull();
  });

  it("selects a listed registry when the link names one", async () => {
    render(
      <GovernanceConsole
        requested={{
          chainId: 11155111,
          registry: registryPins[1]!.registry,
        }}
      />
    );
    expect(
      screen.getByRole("radio", {
        name: new RegExp(
          registryPins[1]!.name.replaceAll(/[().]/gu, String.raw`\$&`),
          "u"
        ),
      })
    ).toBeChecked();
    expect(screen.queryByText("Registry opened from a link")).toBeNull();
  });
});
