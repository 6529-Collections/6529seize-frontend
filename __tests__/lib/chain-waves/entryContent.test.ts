import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docCid } from "@/lib/chain-waves/docs";
import { dropShowsEntry, readEntryFields } from "@/lib/chain-waves/entryContent";
import type { ChainEntry } from "@/lib/chain-waves/gateway";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getDoc: jest.fn() },
}));

const getDoc = chainGateway.getDoc as jest.Mock;

const fields = {
  title: "Title",
  parts: [
    {
      content: "Words",
      media: [{ url: "https://media.example/a.png", mime_type: "image/png" }],
      quoted_drop: { drop_id: "drop-q", drop_part_id: 1 },
      attachments: [{ attachment_id: "file-1" }],
    },
  ],
  metadata: [
    { data_key: "a", data_value: "1" },
    { data_key: "b", data_value: "2" },
  ],
};

/** The drop 6529.io shows for these fields, as its API writes them. */
const drop = (overrides: Record<string, unknown> = {}, part = {}) =>
  ({
    title: "Title",
    parts: [
      {
        part_id: 1,
        content: "Words",
        media: [{ url: "https://media.example/a.png", mime_type: "image/png" }],
        quoted_drop: { drop_id: "drop-q", drop_part_id: 1, drop: {} },
        attachments: [
          { attachment_id: "file-1", file_name: "a.pdf", status: "ready" },
        ],
        ...part,
      },
    ],
    metadata: [
      { data_key: "b", data_value: "2" },
      { data_key: "a", data_value: "1", resolved_profile: null },
    ],
    ...overrides,
  }) as never;

const bytesOf = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));

const entryWith = (contentCid?: Hex) =>
  ({ entryId: `0x${"e1".repeat(32)}`, contentCid }) as unknown as ChainEntry;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("dropShowsEntry", () => {
  it("matches the drop showing the same fields, its metadata in any order", () => {
    expect(dropShowsEntry(drop(), fields)).toBe(true);
  });

  it("takes no text and empty text alike", () => {
    expect(
      dropShowsEntry(drop({ title: null }), { ...fields, title: "" })
    ).toBe(true);
  });

  it("tells another title, words, media, quoted drop or metadata apart", () => {
    expect(dropShowsEntry(drop({ title: "Old" }), fields)).toBe(false);
    expect(dropShowsEntry(drop({}, { content: "Old words" }), fields)).toBe(
      false
    );
    expect(dropShowsEntry(drop({}, { media: [] }), fields)).toBe(false);
    expect(dropShowsEntry(drop({}, { quoted_drop: null }), fields)).toBe(
      false
    );
    expect(
      dropShowsEntry(
        drop({ metadata: [{ data_key: "a", data_value: "1" }] }),
        fields
      )
    ).toBe(false);
    expect(
      dropShowsEntry(
        drop({
          metadata: [
            { data_key: "a", data_value: "1" },
            { data_key: "b", data_value: "3" },
          ],
        }),
        fields
      )
    ).toBe(false);
  });

  // 6529.io lists an entry made on the 6529 Network through its create-drop
  // validation, which trims the title and each metadata key and value, and
  // lists no attached file for it.
  it("matches a padded title as 6529.io stores it, trimmed", () => {
    expect(dropShowsEntry(drop(), { ...fields, title: "  Title \n" })).toBe(
      true
    );
    expect(
      dropShowsEntry(drop({ title: null }), { ...fields, title: "   " })
    ).toBe(true);
  });

  it("matches padded metadata as 6529.io stores it, trimmed", () => {
    expect(
      dropShowsEntry(drop(), {
        ...fields,
        metadata: [
          { data_key: " a", data_value: "1 " },
          { data_key: "b\n", data_value: "\t2" },
        ],
      })
    ).toBe(true);
  });

  it("matches an entry with an attached file on a drop that lists none", () => {
    expect(dropShowsEntry(drop({}, { attachments: [] }), fields)).toBe(true);
  });

  // 6529.io stores a referenced NFT's contract in lowercase and its token
  // and name as given, drops a repeat of all three, and keeps no order.
  const CONTRACT = `0x${"ab".repeat(20)}`;
  const nft = (token: unknown, name = "Card") => ({
    contract: CONTRACT,
    token,
    name,
  });
  const withNfts = (referenced_nfts: unknown[]) => ({
    ...fields,
    referenced_nfts,
  });

  it("tells a drop that differs only in one referenced NFT apart", () => {
    const shown = drop({ referenced_nfts: [nft("1"), nft("2")] });
    expect(dropShowsEntry(shown, withNfts([nft("1"), nft("3")]))).toBe(false);
    expect(dropShowsEntry(shown, withNfts([nft("1"), nft("2", "card")]))).toBe(
      false
    );
    expect(dropShowsEntry(shown, withNfts([nft("1")]))).toBe(false);
    expect(dropShowsEntry(shown, withNfts([nft("1"), nft("02")]))).toBe(false);
    // A token that isn't text never shows on a drop.
    expect(dropShowsEntry(shown, withNfts([nft("1"), nft(2)]))).toBe(false);
  });

  it("matches the same referenced NFTs in another order, a contract in another case, and a repeat", () => {
    const shown = drop({ referenced_nfts: [nft("1"), nft("2")] });
    expect(
      dropShowsEntry(
        shown,
        withNfts([
          nft("2"),
          { ...nft("1"), contract: `0x${"AB".repeat(20)}` },
          nft("2"),
        ])
      )
    ).toBe(true);
    // A drop that lists none, with the field left out.
    expect(dropShowsEntry(drop(), withNfts([]))).toBe(true);
  });
});

describe("readEntryFields", () => {
  const manifest = { ...fields, v: 1, kind: "entry", nonce: "0x01" };

  it("reads a version's fields from bytes that hash to its contentCid", async () => {
    const bytes = bytesOf(manifest);
    getDoc.mockResolvedValue(bytes);
    const read = await readEntryFields(entryWith(docCid(bytes)));
    expect(read).toEqual(fields);
  });

  it("refuses bytes that don't hash to the contentCid", async () => {
    getDoc.mockResolvedValue(bytesOf({ ...manifest, title: "Other" }));
    await expect(
      readEntryFields(entryWith(docCid(bytesOf(manifest))))
    ).rejects.toThrow(
      "This entry's latest version couldn't be read from the 6529 Network."
    );
  });

  it("refuses a version with no contentCid, reading nothing", async () => {
    await expect(readEntryFields(entryWith())).rejects.toBeInstanceOf(
      ChainOperationError
    );
    expect(getDoc).not.toHaveBeenCalled();
  });

  it("refuses bytes that aren't an entry's manifest", async () => {
    const bytes = bytesOf({ v: 1, kind: "profile" });
    getDoc.mockResolvedValue(bytes);
    await expect(readEntryFields(entryWith(docCid(bytes)))).rejects.toThrow(
      "This entry's latest version couldn't be read from the 6529 Network."
    );
  });
});
