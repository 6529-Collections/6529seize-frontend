import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { keccak256, type Address, type Hex } from "viem";
import DeployWizard from "@/app/provenance/deploy/wizard/_components/DeployWizard";
import {
  ownerInputError,
  settle,
} from "@/app/provenance/deploy/wizard/_components/flow";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { CREATE2_DEPLOYER } from "@/lib/provenance-deploy/create2";

// "0x6001" stands for the release's runtime code, whose hash test bytes cannot reproduce.
jest.mock("@/lib/provenance-deploy/build", () => {
  const actual = jest.requireActual("@/lib/provenance-deploy/build");
  const { keccak256: hash } = jest.requireActual("viem");
  return {
    ...actual,
    REGISTRY_RELEASE: {
      ...actual.REGISTRY_RELEASE,
      runtimeCodeHash: hash("0x6001"),
    },
  };
});

const WALLET: Address = "0x56ec02E81f5Cd36E49cA5382A5f55a00A4906F94";
const TX: Hex = `0x${"ab".repeat(32)}`;
const DEPLOYER_CODE =
  "0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3";

let deployed = false;
let sent: { to: string; data: Hex; gas: string } | undefined;

const provider = {
  request: jest.fn(
    async ({ method, params }: { method: string; params?: unknown }) => {
      if (method === "eth_chainId") return "0xaa36a7";
      if (method === "eth_sendTransaction") {
        sent = (params as [typeof sent])[0];
        deployed = true;
        return TX;
      }
      // Reads through the wallet fail here, so the page falls back to the endpoint's reading.
      throw new Error(method);
    }
  ),
  on: jest.fn(),
  removeListener: jest.fn(),
};

const client = {
  getChainId: async () => 11155111,
  getBlockNumber: async () => 100n,
  getCode: async ({ address }: { address: Address }) => {
    if (address.toLowerCase() === CREATE2_DEPLOYER.toLowerCase())
      return DEPLOYER_CODE;
    if (address.toLowerCase() === WALLET.toLowerCase()) return undefined;
    return deployed ? "0x6001" : undefined;
  },
  readContract: async ({
    functionName,
    args,
  }: {
    functionName: string;
    args?: readonly unknown[];
  }) => {
    if (functionName === "owner") return WALLET;
    if (functionName === "pendingOwner")
      return "0x0000000000000000000000000000000000000000";
    if (functionName === "supportsInterface") return args?.[0] !== "0xffffffff";
    throw new Error(functionName);
  },
  estimateGas: async () => 5_000_000n,
  estimateFeesPerGas: async () => ({ maxFeePerGas: 1_000_000_000n }),
  getGasPrice: async () => 1_000_000_000n,
  getBalance: async () => 10n ** 18n,
  waitForTransactionReceipt: async () => ({
    status: "success",
    blockNumber: 101n,
    gasUsed: 4_900_000n,
  }),
};

jest.mock("@/lib/provenance-governance/browserClient", () => ({
  makeClient: () => client,
}));
jest.mock("wagmi", () => ({
  useAccount: () => ({ connector: { getProvider: async () => provider } }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: WALLET, seizeConnect: jest.fn() }),
}));

beforeEach(() => {
  deployed = false;
  sent = undefined;
  provider.request.mockClear();
});

it("walks a practice deployment on Sepolia from network to checked registry", async () => {
  const user = userEvent.setup();
  render(<DeployWizard />);

  await user.click(screen.getByRole("button", { name: "Check the network" }));
  expect(
    await screen.findByText(
      "Sepolia answered, and the standard deployment contract is in place."
    )
  ).toBeInTheDocument();
  expect(
    await screen.findByText("Your wallet is on Sepolia.")
  ).toBeInTheDocument();

  await user.click(
    screen.getByRole("button", {
      name: "Use my connected wallet for this practice run",
    })
  );
  expect(
    await screen.findByText(/This address is a plain wallet: one key controls/u)
  ).toBeInTheDocument();

  await user.type(screen.getByLabelText("Registry name"), "Test Archive");
  expect(screen.getByText("test-archive.sepolia.v1.0.0")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Check the address" }));
  expect(
    await screen.findByText("No contract is at this address yet.")
  ).toBeInTheDocument();
  expect(
    await screen.findByText("The contract code matches release v1.0.0.")
  ).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Estimate the cost" }));
  expect(
    await screen.findByText(/The deployment needs about 5,000,000 gas/u)
  ).toBeInTheDocument();

  await user.click(
    screen.getByRole("button", {
      name: "Deploy on Sepolia, estimated at most 0.0055 ETH",
    })
  );
  expect(
    await screen.findByText("Sepolia included the transaction in block 101.")
  ).toBeInTheDocument();
  expect(sent?.to).toBe(CREATE2_DEPLOYER);
  expect(sent?.gas).toBe("0x53ec60");
  expect(sent?.data.endsWith(WALLET.slice(2).toLowerCase())).toBe(true);

  expect(
    // The read through the wallet fails here, and the page falls back to the endpoint.
    await screen.findByText(
      /Your wallet did not read the registry/u,
      undefined,
      {
        timeout: 5_000,
      }
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Download the release record" })
  ).toBeInTheDocument();
  const explore = screen.getByRole("link", {
    name: "Open the registry in the registry explorer",
  });
  expect(explore.getAttribute("href")).toMatch(
    /^\/provenance\/explore\?chain=11155111&registry=0x/u
  );
});

it("stops a plain-wallet owner on a network with real money", async () => {
  const user = userEvent.setup();
  render(<DeployWizard />);
  await user.click(screen.getByRole("radio", { name: /^Base/u }));
  // The endpoint serves Sepolia in this test, so the page names the mismatch.
  await user.click(screen.getByRole("button", { name: "Check the network" }));
  expect(
    await screen.findByText(
      "The endpoint or the wallet is on chain 11155111, and the network you chose is chain 8453. Check the endpoint's address and the wallet's network."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", {
      name: "Use my connected wallet for this practice run",
    })
  ).toBeNull();
  await waitFor(() =>
    expect(provider.request).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "eth_sendTransaction" })
    )
  );
});

it("hashes the real creation code to the release's hash", () => {
  // Guards the mock above: only the runtime hash is replaced.
  const creation = jest.requireActual(
    "@/lib/provenance-deploy/ProvenanceRegistry.creation.json"
  ) as { creationCode: Hex };
  expect(keccak256(creation.creationCode)).toBe(
    "0x8122d59ae0291703e9dedcd72b949a77145bc68e56cad8e16f5f69a8344441ed"
  );
});

it("uses the selected language for owner validation and failed reads", async () => {
  const locale = "fr-FR";
  await loadLocaleMessages(locale);
  const invalid = t(locale, "provenance.wizard.owner.invalid");
  expect(invalid).not.toBe(t("en-US", "provenance.wizard.owner.invalid"));
  expect(ownerInputError("invalid", locale)).toBe(invalid);
  const key = "provenance.wizard.owner.error";
  const result = await settle(
    () => Promise.reject(new Error("RPC.")),
    key,
    () => locale
  );
  expect(result).toEqual({
    status: "error",
    message: t(locale, key, { reason: "RPC" }),
  });
});
