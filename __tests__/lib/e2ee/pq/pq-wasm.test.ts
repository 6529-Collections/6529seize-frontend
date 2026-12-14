/**
 * @jest-environment node
 *
 * Loads the committed SLH-DSA-SHAKE-128s WebAssembly module from public/e2ee
 * in this thread (Jest has no Worker) and checks it against a NIST ACVP
 * vector, a round trip, the root-seed regression vector and viem's keccak256.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { bytesToHex, hexToBytes, keccak256 } from "viem";

import { PqSigner } from "@/lib/e2ee/pq/signer";
import { loadPqWasm, PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";

interface SigVerCase {
  tcId: number;
  pk: string;
  message: string;
  context: string;
  signature: string;
  testPassed: boolean;
  reason: string;
}

interface SigVerFixture {
  parameterSet: string;
  testGroups: { preHash: string; tests: SigVerCase[] }[];
}

const wasmBytes = (): Uint8Array =>
  new Uint8Array(
    readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
  );

const sigVer = JSON.parse(
  readFileSync(
    join(process.cwd(), "native/pq-wasm/tests/vectors/sigver.json"),
    "utf8"
  )
) as SigVerFixture;

const fromAcvpHex = (hex: string): Uint8Array => hexToBytes(`0x${hex}`);
const toHex = (bytes: Uint8Array): string => bytesToHex(bytes).slice(2);

// SHAKE256("6529 pq root v1" || 0x01 * 32), first 48 bytes, and its public
// key; native/pq-wasm/tests/api.rs records the same values.
const ROOT_SEED_0X01 =
  "59a6791cfc298841e619eecd70389a7db358455dcf36fb28b54384b9bdb3f2c79228c809ea372b09dccca8557ad068c0";
const PUBLIC_KEY_0X01 =
  "9228c809ea372b09dccca8557ad068c001d360b398f565c36507b0276f5e6c5f";

describe("pq-wasm (SLH-DSA-SHAKE-128s)", () => {
  const signer = new PqSigner({ wasmBytes: wasmBytes(), useWorker: false });

  it("loads the hash-checked module", async () => {
    const wasm = await loadPqWasm({ bytes: wasmBytes() });
    expect(JSON.parse(wasm.moduleInfo())).toEqual({
      algorithm: "SLH-DSA-SHAKE-128s",
      crate: "slh-dsa 0.2.0",
    });
  });

  it("refuses changed bytes even when the module size matches", async () => {
    // A successful load is cached. Exercise the check on a fresh loader.
    await jest.isolateModulesAsync(async () => {
      const { loadPqWasm: freshLoad } = await import("@/lib/e2ee/pq/wasm");
      const bytes = wasmBytes();
      bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 0xff;
      expect(bytes).toHaveLength(PQ_WASM_MANIFEST.bytes);
      await expect(freshLoad({ bytes })).rejects.toThrow(
        /^E2EE_PQ:INTEGRITY: module hash/u
      );
    });
  });

  it("checks NIST ACVP sigVer vectors", async () => {
    expect(sigVer.parameterSet).toBe("SLH-DSA-SHAKE-128s");
    const cases = sigVer.testGroups.flatMap((group) => {
      expect(group.preHash).toBe("pure");
      return group.tests;
    });
    const pick = (match: (c: SigVerCase) => boolean): SigVerCase => {
      const found = cases.find(match);
      if (found === undefined) {
        throw new Error("sigver.json lacks a needed case");
      }
      return found;
    };
    const valid = pick((c) => c.testPassed);
    const modified = pick((c) => c.reason === "modified message");
    expect(modified.testPassed).toBe(false);
    for (const c of [valid, modified]) {
      await expect(
        signer.verify(
          fromAcvpHex(c.pk),
          fromAcvpHex(c.message),
          fromAcvpHex(c.context),
          fromAcvpHex(c.signature)
        )
      ).resolves.toBe(c.testPassed);
    }
  });

  it("derives the root-seed regression vector", async () => {
    const seed = await signer.rootSeedFromRecoverySecret(
      new Uint8Array(32).fill(1)
    );
    expect(toHex(seed)).toBe(ROOT_SEED_0X01);
    expect(toHex(await signer.publicKeyFromSeed(seed))).toBe(PUBLIC_KEY_0X01);
  });

  it("signs and verifies a round trip", async () => {
    const seed = await signer.rootSeedFromRecoverySecret(
      new Uint8Array(32).fill(1)
    );
    const publicKey = await signer.publicKeyFromSeed(seed);
    const message = new TextEncoder().encode("approve device");
    const context = new TextEncoder().encode("6529 device approval");
    const signature = await signer.sign(seed, message, context);
    expect(signature).toHaveLength(7856);
    await expect(
      signer.verify(publicKey, message, context, signature)
    ).resolves.toBe(true);
    await expect(
      signer.verify(publicKey, message, new Uint8Array(), signature)
    ).resolves.toBe(false);
    await expect(
      signer.verify(publicKey, message, context, signature.subarray(1))
    ).resolves.toBe(false);
  }, 30_000);

  it("rejects a seed of the wrong length without echoing it", async () => {
    await expect(
      signer.publicKeyFromSeed(new Uint8Array(47).fill(0xab))
    ).rejects.toThrow(/^E2EE_PQ:BAD_INPUT: seed must be 48 bytes$/);
  });

  it("matches viem's keccak256", async () => {
    const empty = new Uint8Array();
    expect(toHex(await signer.keccak256(empty))).toBe(
      keccak256(empty).slice(2)
    );
  });
});
