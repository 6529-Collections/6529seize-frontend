import { bytesToHex, type Address, type Hex } from "viem";

import { buildItem, itemHashOf, mediaListOf, oneItemPackageRoot } from "@/lib/stream/item";
import { encodePackageFile, findPendingPackages, PACKAGE_FILE_MIME } from "@/lib/stream/packageFile";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const mockScanLogs = jest.fn();
jest.mock("@/lib/stream/reads", () => ({
  scanLogs: (...args: unknown[]) => mockScanLogs(...args),
}));

const LEAD = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as Address;
const COLLAB = "0x625a35f75aB095D331b189B0DF59C46717fA1EA2" as Address;
const draft = {
  artist: LEAD,
  collectionId: 2n,
  contentHash: `0x${"11".repeat(32)}` as Hex,
  primaryFileId: `0x${"22".repeat(32)}` as Hex,
  recordFileId: `0x${"33".repeat(32)}` as Hex,
  cc0TextFileId: `0x${"44".repeat(32)}` as Hex,
  collaborators: [COLLAB],
  payees: [
    { artistId: 0n, account: COLLAB, share: 30_000 },
    { artistId: BigInt(LEAD), account: "0x0000000000000000000000000000000000000000" as Address, share: 70_000 },
  ],
};
const item = buildItem(draft);
const media = mediaListOf(draft);
const root = oneItemPackageRoot(itemHashOf(item));

/** Stored files by file ID, served through the mocked content store. */
function store(files: readonly { id: Hex; bytes: Uint8Array }[], accepted: Record<string, bigint>) {
  mockScanLogs.mockResolvedValue(
    files.map((file) => ({ args: { fileId: file.id, mimeType: PACKAGE_FILE_MIME, length: BigInt(file.bytes.length) } }))
  );
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    switch (functionName) {
      case "read":
        return Promise.resolve(bytesToHex(files.find((file) => file.id === args[0])!.bytes));
      case "packageOf":
        return Promise.resolve([1]);
      case "tokenOfContent":
        return Promise.resolve(0n);
      case "acceptedAs":
        return Promise.resolve(accepted[(args[1] as string).toLowerCase()] ?? 0n);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

describe("findPendingPackages", () => {
  const real = { id: `0x${"aa".repeat(32)}` as Hex, bytes: encodePackageFile(root, item, media) };
  // A file with the same root and another picture is refused, and the refusal must not hide
  // the real file stored after it.
  const junk = {
    id: `0x${"bb".repeat(32)}` as Hex,
    bytes: encodePackageFile(root, item, [{ ...media[0]!, fileId: `0x${"99".repeat(32)}` as Hex }]),
  };

  it("offers a collaborator the real package even when a junk file for the same root was stored first", async () => {
    store([junk, real], { [LEAD.toLowerCase()]: BigInt(LEAD) });
    const { toAccept, toStart } = await findPendingPackages(COLLAB);
    expect(toAccept).toHaveLength(1);
    expect(toAccept[0]!.media).toEqual(media);
    expect(toStart).toHaveLength(0);
  });

  it("offers the lead the start once everyone accepted", async () => {
    store([real], { [LEAD.toLowerCase()]: BigInt(LEAD), [COLLAB.toLowerCase()]: BigInt(COLLAB) });
    const { toAccept, toStart } = await findPendingPackages(LEAD);
    expect(toAccept).toHaveLength(0);
    expect(toStart).toHaveLength(1);
  });

  it("offers a lead that has not accepted its own package the acceptance", async () => {
    store([real], {});
    const { toAccept } = await findPendingPackages(LEAD);
    expect(toAccept).toHaveLength(1);
  });
});
