/**
 * @jest-environment node
 */
// Runs the governance flow against an Anvil fork of Sepolia when PROVENANCE_FORK_RPC is set:
//
//   anvil --fork-url <sepolia rpc> --chain-id 31337 --port 8546
//   PROVENANCE_FORK_RPC=http://127.0.0.1:8546 6529 run test __tests__/lib/provenance-governance/fork.test.ts
//
// It builds and checks SafeTxs against the real test Safe and registry state, simulates them with
// eth_simulateV1, signs with a key made for the test and posts to a mock service. That key becomes
// a Safe owner on the fork only; nothing reaches Sepolia or the Safe Transaction Service.
import {
  encodeFunctionData,
  keccak256,
  parseAbi,
  stringToBytes,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { makeClient } from "@/lib/provenance-core/client";
import { registryPins } from "@/lib/provenance-core/config/registries";
import {
  buildGovernanceSafeTxs,
  checkBeforeSigning,
  proposeToTxService,
} from "@/lib/provenance-core/governance";
import { checkRegistry } from "@/lib/provenance-core/registry";
import { readSafe } from "@/lib/provenance-core/safeInfo";
import { simulatePlan } from "@/lib/provenance-core/simulate";
import { signWithWallet } from "@/lib/provenance-governance/wallet";

const RPC = process.env["PROVENANCE_FORK_RPC"];
const run = RPC ? describe : describe.skip;
const SEPOLIA_PINS = registryPins.filter((p) => p.chainId === 11155111);
const pin = { ...SEPOLIA_PINS[0]!, chainId: 31337 };

run("governance flow on a fork", () => {
  jest.setTimeout(120_000);
  const client = makeClient(31337, RPC ?? "");

  it("recognizes every pinned registry's build and passes the checks before signing", async () => {
    // A fork of Sepolia holds the package's two Sepolia pins: the beta.3 registry, whose build
    // the package names v1.0.0 (the same code), and the beta.1 registry that keeps the Sepolia
    // catalog's earlier releases.
    const builds: Readonly<Record<string, string>> = {
      "0xd21b24ae64d82685b0752db11fe6af473999a55c": "v1.0.0",
      "0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03": "v1.0.0-beta.1",
    };
    for (const p of SEPOLIA_PINS.map((x) => ({ ...x, chainId: 31337 }))) {
      const reg = await checkRegistry(client, p.registry, { chainId: 31337 });
      expect([p.name, reg.build?.name]).toEqual([
        p.name,
        builds[p.registry.toLowerCase()],
      ]);
      const safe = (await readSafe(client, p.safe))!;
      const [g] = buildGovernanceSafeTxs(p, [{ kind: "freeze" }], safe.nonce);
      const check = await checkBeforeSigning(
        client,
        p,
        safe.owners[0] as Address,
        g!
      );
      expect([p.name, check.problems]).toEqual([p.name, []]);
      expect(check.decoded.map((c) => c.functionName)).toEqual(["freeze"]);
      expect(check.risk).toBe("high");
    }
  });

  it("checks, simulates, signs and proposes a publisher grant and a registration batch", async () => {
    const safe = (await readSafe(client, pin.safe))!;
    const txs = buildGovernanceSafeTxs(
      pin,
      [
        { kind: "registerRecordType", literal: "FORK_TYPE_A" },
        { kind: "registerRecordType", literal: "FORK_TYPE_B" },
        {
          kind: "setPublisher",
          publisher: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
          authorized: true,
        },
      ],
      safe.nonce
    );
    // A publisher grant is high impact but may share a batch (6529 Desktop's SafeTx schema).
    expect(txs.map((g) => [g.risk, g.tx.operation, g.actions.length])).toEqual([
      ["high", 1, 3],
    ]);

    const signer = safe.owners[0] as Address;
    for (const g of txs) {
      const check = await checkBeforeSigning(client, pin, signer, g);
      expect(check.problems).toEqual([]);
    }
    const sim = await simulatePlan(
      client,
      pin.registry,
      {
        kind: "safe",
        safe: pin.safe,
        owners: safe.owners,
        nonce: safe.nonce,
        chainId: 31337,
      },
      txs.map((g) => ({ actions: g.actions })),
      30_000_000n
    );
    expect(sim.txs.map((t) => t.ok)).toEqual([true]);
    expect(sim.txs.map((t) => t.safeTxHash)).toEqual(txs.map((g) => g.hash));

    // The Safe's owners' keys are not here, and the package recovers every signature, so a key
    // made for the test becomes an owner on the fork only. Safe takes addOwnerWithThreshold from
    // the Safe itself, which Anvil impersonates; the Safe's nonce does not change.
    const account = privateKeyToAccount(
      keccak256(stringToBytes("6529.io provenance governance fork signer"))
    );
    const rpc = (method: string, params: unknown[]) =>
      client.request({ method, params } as never);
    await rpc("anvil_impersonateAccount", [pin.safe]);
    try {
      await rpc("anvil_setBalance", [pin.safe, "0xde0b6b3a7640000"]);
      const added = (await rpc("eth_sendTransaction", [
        {
          from: pin.safe,
          to: pin.safe,
          data: encodeFunctionData({
            abi: parseAbi([
              "function addOwnerWithThreshold(address owner, uint256 _threshold)",
            ]),
            functionName: "addOwnerWithThreshold",
            args: [account.address, BigInt(safe.threshold)],
          }),
        },
      ])) as Hex;
      expect(
        (await client.waitForTransactionReceipt({ hash: added })).status
      ).toBe("success");
    } finally {
      await rpc("anvil_stopImpersonatingAccount", [pin.safe]);
    }

    const wallet = {
      request: async ({
        method,
        params,
      }: {
        method: string;
        params?: unknown;
      }) => {
        if (method === "eth_chainId") return "0x7a69";
        const typed = JSON.parse((params as [string, string])[1]);
        const { EIP712Domain: _domain, ...types } = typed.types;
        return account.signTypedData({
          domain: typed.domain,
          types,
          primaryType: typed.primaryType,
          message: typed.message,
        });
      },
    };
    const { signature, check } = await signWithWallet(
      client,
      wallet,
      account.address,
      pin,
      txs[0]!
    );
    expect(check.checked.safeTxHash).toBe(txs[0]!.hash);
    expect(check.knownBuild).toBe(true);
    expect(check.decoded.map((c) => c.functionName)).toEqual([
      "registerRecordType",
      "registerRecordType",
      "setPublisher",
    ]);
    const posted: string[] = [];
    await proposeToTxService({
      serviceUrl: "https://service.invalid",
      pin: check.checked.pin,
      g: check.checked.safeTx,
      sender: check.checked.signer,
      signature,
      fetchImpl: (async (url: string) => {
        posted.push(url);
        return new Response("", { status: 201 });
      }) as unknown as typeof fetch,
    });
    expect(posted).toEqual([
      `https://service.invalid/api/v1/safes/${pin.safe}/multisig-transactions/`,
    ]);
  });
});
