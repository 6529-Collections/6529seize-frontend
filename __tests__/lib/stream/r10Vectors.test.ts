import { isPackageItem, packageTree, vaultAddressOf } from "@6529-collections/stream-sdk";
import { decodeAbiParameters, getAbiItem, hashTypedData, keccak256, recoverTypedDataAddress, toBytes, type Address, type Hex } from "viem";

import vectors from "@/__tests__/fixtures/stream/sepolia-r10-vectors.json";
import { workFactsAbi } from "@/lib/stream/abis";
import { identityChangeTypedData } from "@/lib/stream/accountChange";
import { consentTypedData } from "@/lib/stream/independent";
import { independentConsentWhat } from "@/lib/stream/independentConsentRead";
import { getStreamInstance, streamProtocol } from "@/lib/stream/instances";
import { releaseAuthorizationTypedData, type ReleaseAuthorization } from "@/lib/stream/release";
import { itemHashOf, mediaHashOf, oneItemPackageRoot, type MediaFile, type PackageItem } from "@/lib/stream/item";

// The default instance (r11, which keeps r10's "6529 Stream" names: no signing domain or hash
// label changed between the two source commits) must hash exactly as the r10 contracts do:
// the vectors come from 6529-stream-sdk's SdkVectors.t.sol, run against the 6529-stream contracts
// at r10's source commit.
const open = getAbiItem({ abi: workFactsAbi, name: "open" });
const ITEM = open.inputs[2];
const MEDIA = open.inputs[3];

describe("r10 names and hashes", () => {
  it("uses r10's hash labels and signing domain names", () => {
    const protocol = streamProtocol();
    expect(getStreamInstance().name).toBe("r11");
    expect(keccak256(toBytes(protocol.labels.packageItem))).toBe(vectors.constants.PACKAGE_ITEM_DOMAIN);
    expect(keccak256(toBytes(protocol.labels.media))).toBe(vectors.constants.MEDIA_DOMAIN);
    expect(protocol.domainNames.packageRegistry).toBe(vectors.domains.packageRegistry);
    expect(protocol.domainNames.accounts).toBe(vectors.domains.accounts);
  });

  it.each(vectors.items.map((entry, index) => [index, entry] as const))("hashes item %i as the contract does", (_index, entry) => {
    const [item] = decodeAbiParameters([ITEM], entry.encoded as Hex) as unknown as [PackageItem];
    expect(itemHashOf(item)).toBe(entry.itemHash);
    expect(oneItemPackageRoot(entry.itemHash as Hex)).toBe(entry.leaf);
  });

  it.each(vectors.media.map((entry, index) => [index, entry] as const))("hashes media list %i as the contract does", (_index, entry) => {
    const [media] = decodeAbiParameters([MEDIA], entry.encoded as Hex) as unknown as [MediaFile[]];
    expect(mediaHashOf(media)).toBe(entry.mediaHash);
  });

  it("computes an Independent collaborator's consent as the contract does", () => {
    expect(independentConsentWhat(vectors.ids.independentConsentItem as Hex, vectors.ids.independentConsentRate)).toBe(vectors.ids.independentConsent);
  });

  it("builds the consent's EIP-712 message as the Accounts contract does", async () => {
    // The vector was signed on a local chain at another Accounts address; name, version, type and message are what is pinned.
    const consent = vectors.accounts.consent;
    const typedData = consentTypedData(consent.what as Hex, consent.subject as Address);
    const domain = { ...typedData.domain, chainId: vectors.accounts.chainId, verifyingContract: vectors.accounts.verifyingContract as Address };
    const local = { ...typedData, domain };
    expect(hashTypedData(local)).toBe(consent.digest);
    const signer = await recoverTypedDataAddress({ ...local, signature: consent.signature as Hex });
    expect(signer.toLowerCase()).toBe(vectors.accounts.signer);
  });

  it.each(vectors.vaults.cases.map((entry, index) => [index, entry] as const))("derives vault %i's address as the ledger does", (_index, entry) => {
    const [payees] = decodeAbiParameters(
      [{ type: "tuple[]", components: [{ name: "artistId", type: "uint256" }, { name: "account", type: "address" }, { name: "share", type: "uint32" }] }],
      entry.payees as Hex
    );
    const salt = ("salt" in entry ? entry.salt : undefined) as Hex | undefined;
    expect(vaultAddressOf(vectors.vaults.ledger as Address, vectors.vaults.initCodeHash as Hex, payees, salt)).toBe(entry.wallet);
  });

  it("uses r10's vault init code hash", () => {
    expect(streamProtocol().vaultInitCodeHash).toBe(vectors.vaults.initCodeHash);
  });

  it("builds a payee's signed release as the ledger does", async () => {
    const [authorization] = decodeAbiParameters(
      [
        {
          type: "tuple",
          components: ["wallet", "asset", "payee", "account", "recipient", "amount", "nonce", "deadline"].map((name) => ({
            name,
            type: ["wallet", "asset", "account", "recipient"].includes(name) ? "address" : "uint256",
          })),
        },
      ],
      vectors.release.authorization as Hex
    ) as unknown as [ReleaseAuthorization];
    const typedData = releaseAuthorizationTypedData(authorization);
    const local = { ...typedData, domain: { ...typedData.domain, chainId: vectors.accounts.chainId, verifyingContract: vectors.release.verifyingContract as Address } };
    expect(hashTypedData(local)).toBe(vectors.release.digest);
    const signer = await recoverTypedDataAddress({ ...local, signature: vectors.release.signature as Hex });
    expect(signer.toLowerCase()).toBe(vectors.accounts.signer);
    expect(signer.toLowerCase()).toBe(authorization.account.toLowerCase());
  });

  it("builds an account's own identity change as Accounts does", async () => {
    const change = vectors.identityChange;
    const typedData = identityChangeTypedData({
      artistId: BigInt(change.artistId),
      next: change.next as never,
      nonce: BigInt(change.nonce),
      deadline: BigInt(change.deadline),
    });
    const local = { ...typedData, domain: { ...typedData.domain, chainId: vectors.accounts.chainId, verifyingContract: vectors.accounts.verifyingContract as Address } };
    expect(hashTypedData(local)).toBe(change.digest);
    const signer = await recoverTypedDataAddress({ ...local, signature: change.signature as Hex });
    expect(signer.toLowerCase()).toBe(vectors.accounts.signer);
  });

  it.each(vectors.packages.map((entry) => [entry.itemHashes.length, entry] as const))(
    "builds the package of %i items, with proofs, as the contract does",
    (_count, entry) => {
      const tree = packageTree(entry.itemHashes as Hex[]);
      expect(tree.root).toBe(entry.root);
      entry.itemHashes.forEach((hash, index) => {
        expect(tree.proofOf(hash as Hex)).toEqual(entry.proofs[index]);
        expect(isPackageItem(entry.proofs[index] as Hex[], entry.root as Hex, hash as Hex)).toBe(true);
      });
    }
  );
});
