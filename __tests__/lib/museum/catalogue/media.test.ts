/**
 * @jest-environment node
 */
import {
  isMuseumMediaHost,
  museumMediaUrl,
  playableFromMedia,
  playableOf,
} from "@/lib/museum/catalogue/media";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import {
  isGeneratorPage,
  liveFrameUrl,
} from "@/components/museum/catalogue/liveFrame";

const NS = "6529networkmuseum";

/** A digital object's media profile, as release 3 records it in `ext`. */
function mediaProfile(media: Record<string, unknown>): Record<string, unknown> {
  return {
    media_role: "token_linked_source_media",
    media_type: "video/mp4",
    source_locator: { uri: "https://arweave.net/abc123/work.mp4" },
    ...media,
  };
}

function record(
  localId: string,
  kind: string,
  ext: Record<string, unknown> | null = null
): OnchainMuseumRecord {
  return {
    subjectId: `0x${localId.replace(/\W/gu, "").padStart(64, "0")}`,
    recordType: "PRV_ENTITY",
    profile: { recordType: "PRV_ENTITY", kind, ns: NS, localId, body: {} },
    content: { payload: ext === null ? {} : { ext: { [NS]: ext } } },
  } as unknown as OnchainMuseumRecord;
}

/** A view where each digital object `documents` the work. */
function viewOf(
  work: OnchainMuseumRecord,
  documenting: readonly OnchainMuseumRecord[]
): OnchainMuseumView {
  return {
    edgesOf: (item: OnchainMuseumRecord) =>
      item.subjectId === work.subjectId
        ? documenting.map((other) => ({
            kind: "documents",
            direction: "in",
            other,
          }))
        : [],
  } as unknown as OnchainMuseumView;
}

describe("museumMediaUrl", () => {
  it("accepts https on Art Blocks and the Arweave and IPFS gateways the CSP allows", () => {
    expect(museumMediaUrl("https://arweave.net/tx/work.mp4")).toBe(
      "https://arweave.net/tx/work.mp4"
    );
    expect(museumMediaUrl("https://abc.arweave.net/work.mp4")).not.toBeNull();
    expect(
      museumMediaUrl("https://ipfs.io/ipfs/bafy/book.html")
    ).not.toBeNull();
    expect(
      museumMediaUrl("https://bafy.ipfs.dweb.link/book.html")
    ).not.toBeNull();
    expect(
      museumMediaUrl("https://generator.artblocks.io/1/0xa7d8/31")
    ).not.toBeNull();
    expect(isMuseumMediaHost("GATEWAY.PINATA.CLOUD.")).toBe(true);
  });

  it("refuses other hosts, other schemes and credentials", () => {
    expect(museumMediaUrl("http://arweave.net/tx")).toBeNull();
    expect(museumMediaUrl("https://example.com/work.mp4")).toBeNull();
    expect(museumMediaUrl("https://arweave.net.example.com/x")).toBeNull();
    expect(museumMediaUrl("https://user:pass@arweave.net/x")).toBeNull();
    expect(museumMediaUrl("ipfs://bafy")).toBeNull();
    expect(museumMediaUrl("javascript:alert(1)")).toBeNull();
    expect(museumMediaUrl(42)).toBeNull();
  });

  it("knows a generator page by its Art Blocks host, never a lookalike", () => {
    expect(isGeneratorPage("https://generator.artblocks.io/1/0xa7d8/31")).toBe(
      true
    );
    expect(isGeneratorPage("https://GENERATOR.ARTBLOCKS.IO./1/x")).toBe(true);
    expect(isGeneratorPage("https://evilartblocks.io/1/x")).toBe(false);
    expect(isGeneratorPage("https://artblocks.io.evil.com/1/x")).toBe(false);
    expect(isGeneratorPage("https://ipfs.io/ipfs/bafy/book.html")).toBe(false);
    expect(isGeneratorPage("not a url")).toBe(false);
  });

  it("frames the same hosts", () => {
    expect(liveFrameUrl("https://ipfs.io/ipfs/bafy/book.html")).not.toBeNull();
    expect(liveFrameUrl("https://example.com/book.html")).toBeNull();
    expect(liveFrameUrl(null)).toBeNull();
  });
});

describe("playableFromMedia", () => {
  it("reads a video and an HTML work from the token's source media", () => {
    expect(playableFromMedia(mediaProfile({}))).toEqual({
      kind: "video",
      src: "https://arweave.net/abc123/work.mp4",
      mediaType: "video/mp4",
    });
    expect(
      playableFromMedia(
        mediaProfile({
          media_type: "text/html; charset=utf-8",
          source_locator: { uri: "https://ipfs.io/ipfs/bafybook/index.html" },
        })
      )
    ).toEqual({
      kind: "html",
      src: "https://ipfs.io/ipfs/bafybook/index.html",
      mediaType: "text/html; charset=utf-8",
    });
  });

  it("accepts the play and open_token_source flags in place of the role", () => {
    const flagged = mediaProfile({
      media_role: "documentation",
      allowed_ui_affordances: ["view", "play"],
    });
    expect(playableFromMedia(flagged)?.kind).toBe("video");
    expect(
      playableFromMedia(
        mediaProfile({ media_role: "documentation", open_token_source: true })
      )?.kind
    ).toBe("video");
  });

  it("plays release 3's ipfs:// token media from the Museum's gateway", () => {
    // As release 3 records a video: a CIDv0 folder and the file in it.
    expect(
      playableFromMedia(
        mediaProfile({
          media_type: "video/mp4",
          allowed_ui_affordances: ["alt_text", "play", "open_token_source"],
          source_locator: {
            uri: "ipfs://QmR16AgoRJUaAWKiWudNupKm7JREWEHrocGuxBgYMfB1nq/nft.mp4",
          },
        })
      )
    ).toEqual({
      kind: "video",
      src: "https://media.6529.io/ipfs/QmR16AgoRJUaAWKiWudNupKm7JREWEHrocGuxBgYMfB1nq/nft.mp4",
      mediaType: "video/mp4",
    });
    // An HTML work is never framed from the Museum's own gateway.
    expect(
      playableFromMedia(
        mediaProfile({
          media_type: "text/html",
          source_locator: {
            uri: "ipfs://QmR16AgoRJUaAWKiWudNupKm7JREWEHrocGuxBgYMfB1nq/index.html",
          },
          token_source_locator: null,
        })
      )
    ).toBeNull();
    // An ipfs:// value whose CID does not parse plays nothing.
    expect(
      playableFromMedia(
        mediaProfile({
          source_locator: { uri: "ipfs://not-a-cid/nft.mp4" },
          token_source_locator: null,
        })
      )
    ).toBeNull();
  });

  it("falls back to the token source locator", () => {
    expect(
      playableFromMedia(
        mediaProfile({
          source_locator: null,
          token_source_locator: { uri: "https://arweave.net/tx2" },
        })
      )?.src
    ).toBe("https://arweave.net/tx2");
  });

  it("leaves out stills, unmarked media and addresses the Museum cannot play", () => {
    expect(playableFromMedia(null)).toBeNull();
    expect(
      playableFromMedia(mediaProfile({ media_type: "image/webp" }))
    ).toBeNull();
    expect(
      playableFromMedia(
        mediaProfile({ media_role: "museum_generated_public_derivative" })
      )
    ).toBeNull();
    expect(
      playableFromMedia(
        mediaProfile({
          source_locator: { uri: "https://cdn.example.com/work.mp4" },
        })
      )
    ).toBeNull();
  });
});

describe("playableOf", () => {
  it("finds the digital object that documents the work with its source media", () => {
    const work = record("6529NM-W-0019", "work");
    const still = record("6529NM-MED-0100", "digital_object", {
      profile: {
        media: {
          media_role: "museum_generated_public_derivative",
          media_type: "image/webp",
          source_locator: { uri: "https://arweave.net/still.webp" },
        },
      },
    });
    const source = record("6529NM-MED-0101", "digital_object", {
      profile: { media: mediaProfile({}) },
    });
    const notMedia = record("6529NM-DOC-0001", "document", {
      profile: { media: mediaProfile({}) },
    });
    expect(playableOf(viewOf(work, [notMedia, still, source]), work)).toEqual({
      kind: "video",
      src: "https://arweave.net/abc123/work.mp4",
      mediaType: "video/mp4",
    });
    expect(playableOf(viewOf(work, [still]), work)).toBeNull();
  });
});
