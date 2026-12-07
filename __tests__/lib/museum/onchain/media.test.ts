/**
 * @jest-environment node
 */
import { bytesToHex, keccak256, sha256, toBytes, type Hex } from "viem";
import vectors from "@/__tests__/fixtures/provenance-museum-vectors.json";
import {
  cidFromText,
  cidToText,
  rawCidFromSha256,
} from "@/lib/museum/onchain/cid";
import type { CidFetcher } from "@/lib/museum/onchain/ipfs";
import { canonicalizeJsonBytes } from "@/lib/museum/onchain/jcs";
import { loadOnchainMedia } from "@/lib/museum/onchain/media";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { unixfsFileCidV1 } from "@/lib/provenance-core/cid";
import type { RegistryRelease } from "@/lib/museum/onchain/registry";
import { workImage } from "@/lib/museum/onchain/works";
import {
  maxPainAnimation,
  maxPainAnimationReference,
  maxPainConstraints,
  maxPainSource,
  MAX_PAIN_CID,
  type SizeStatus,
} from "@/__tests__/fixtures/museum-animation/maxPain";
import {
  SQUIGGLE_HOW_TO,
  squiggleLiveView,
} from "@/__tests__/fixtures/museum-live-view";

const encoder = new TextEncoder();
const hex = (value: Hex) => value.slice(2);

function file(bytes: Uint8Array) {
  const digest = sha256(bytes);
  return { bytes, digest: hex(digest), cid: rawCidFromSha256(digest) };
}

const image640 = file(encoder.encode("webp-640"));
const image1280 = file(encoder.encode("webp-1280-bytes"));
const imagePath = (width: number) =>
  `media/accessions/6529NM.2026.003/6529NM-W-0029/abc/webp-v2-q82-m6-fixed-icc/${width}.webp`;
const manifestPath =
  "records/accessions/6529NM.2026.003/public/presentation-manifest.json";
const manifest = file(
  encoder.encode(
    JSON.stringify({
      record_type: "ACCESSION_MEDIA_PRESENTATION",
      delivery: { status: "approved_for_contextual_museum_display" },
      rights_boundary: {
        status: "CC BY-NC 4.0",
        no_general_reuse: "No permission is asserted beyond CC BY-NC 4.0.",
      },
      items: [
        {
          work_entity_id: "6529NM-W-0029",
          media_reference_entity_id: "6529NM-MED-0052",
          presentation: {
            alt_text: "A square generative composition.",
            derivatives: [
              {
                width: 1280,
                height: 1280,
                mime_type: "image/webp",
                sha256: `sha256:${image1280.digest}`,
                repository_path: imagePath(1280),
              },
              {
                width: 640,
                height: 640,
                mime_type: "image/webp",
                sha256: `sha256:${image640.digest}`,
                repository_path: imagePath(640),
              },
              {
                width: 2400,
                height: 2400,
                mime_type: "image/webp",
                sha256: `sha256:${"0".repeat(64)}`,
                repository_path: imagePath(2400),
              },
            ],
          },
        },
      ],
    })
  )
);

const CATALOG_ID = "6529NM-PUBCAT-test";
function indexOf(
  files: Record<string, { sha256: string; bytes: number; cid: string }>
) {
  const bytes = canonicalizeJsonBytes({
    kind: "6529-provenance file index v1",
    catalog: CATALOG_ID,
    files,
  });
  return file(bytes);
}

const goodIndex = indexOf({
  [manifestPath]: {
    sha256: manifest.digest,
    bytes: manifest.bytes.length,
    cid: cidToText(manifest.cid),
  },
  [imagePath(640)]: {
    sha256: image640.digest,
    bytes: image640.bytes.length,
    cid: cidToText(image640.cid),
  },
  [imagePath(1280)]: {
    sha256: image1280.digest,
    bytes: image1280.bytes.length,
    cid: cidToText(image1280.cid),
  },
});

function release(id: number, rootCid: Hex): RegistryRelease {
  return {
    releaseId: id,
    isSealed: true,
    openedAt: 1,
    sealedAt: 2,
    firstSequence: 1,
    recordCount: 0,
    openedBy: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68",
    manifestCid: "0x",
    manifestHash: {
      algorithm: 1,
      digest: keccak256(toBytes("catalog")),
      canonicalizationId: keccak256(toBytes("RFC8785_JCS")),
    },
    rootCid,
    sourceCommit: "0x92966f2836ebf2af06edfe0fe2cff25041307c92",
    label: "",
  };
}

function fetcher(store: Record<string, Uint8Array>): CidFetcher {
  return async (cid, accept) => {
    const bytes = store[cid.toLowerCase()];
    if (bytes === undefined) return null;
    return { bytes, host: "media.6529.io", accepted: accept?.(bytes) ?? true };
  };
}

describe("works whose IDs name members every object inherits", () => {
  const oddManifest = file(
    encoder.encode(
      JSON.stringify({
        delivery: { status: "approved_for_contextual_museum_display" },
        items: ["__proto__", "constructor"].map((id) => ({
          work_entity_id: id,
          presentation: {
            alt_text: `A work keyed ${id}.`,
            derivatives: [
              {
                width: 640,
                height: 640,
                mime_type: "image/webp",
                sha256: `sha256:${image640.digest}`,
                repository_path: imagePath(640),
              },
            ],
          },
        })),
      })
    )
  );
  const oddIndex = indexOf({
    [manifestPath]: {
      sha256: oddManifest.digest,
      bytes: oddManifest.bytes.length,
      cid: cidToText(oddManifest.cid),
    },
    [imagePath(640)]: {
      sha256: image640.digest,
      bytes: image640.bytes.length,
      cid: cidToText(image640.cid),
    },
  });

  it("keeps each such ID as an own key of a plain object", async () => {
    const media = await loadOnchainMedia(
      [release(3, oddIndex.cid)],
      fetcher({
        [oddIndex.cid.toLowerCase()]: oddIndex.bytes,
        [oddManifest.cid.toLowerCase()]: oddManifest.bytes,
      })
    );
    expect(Object.getPrototypeOf(media.images)).toBe(Object.prototype);
    expect(Object.keys(media.images).sort()).toEqual([
      "__proto__",
      "constructor",
    ]);
    expect(Object.hasOwn(media.images, "__proto__")).toBe(true);
    expect(media.images["constructor"]?.altText).toBe(
      "A work keyed constructor."
    );
  });

  it.each(["constructor", "toString", "__proto__"])(
    "finds no image for a work with the local ID %s and none in the manifests",
    (localId) => {
      const view = {
        snapshot: { media: { images: {} } },
        edgesOf: () => [],
      } as unknown as OnchainMuseumView;
      const work = {
        subjectId: keccak256(toBytes(localId)),
        recordType: "PRV_ENTITY",
        state: "verified",
        profile: { recordType: "PRV_ENTITY", kind: "work", localId, body: {} },
      } as unknown as OnchainMuseumRecord;
      expect(workImage(view, work)).toBeNull();
    }
  );
});

describe("cidFromText", () => {
  it.each(vectors.records)("reads the CID text of $path", (record) => {
    expect(cidFromText(record.cidText)).toBe(record.cid);
  });

  it("refuses text that is not multibase base32", () => {
    expect(cidFromText("Qm123")).toBeNull();
    expect(cidFromText("b0")).toBeNull();
  });
});

describe("loadOnchainMedia", () => {
  it("verifies the index against its CID and reads the manifest", async () => {
    const media = await loadOnchainMedia(
      [release(1, "0x"), release(3, goodIndex.cid)],
      fetcher({
        [goodIndex.cid.toLowerCase()]: goodIndex.bytes,
        [manifest.cid.toLowerCase()]: manifest.bytes,
      })
    );
    expect(media.index).toMatchObject({
      state: "verified",
      releaseId: 3,
      fileCount: 3,
      cidMismatches: [],
    });
    expect(media.manifests).toEqual([
      { path: manifestPath, state: "verified", items: 1 },
    ]);
    const image = media.images["6529NM-W-0029"];
    expect(image).toMatchObject({
      mediaEntityId: "6529NM-MED-0052",
      altText: "A square generative composition.",
      rightsStatus: "CC BY-NC 4.0",
      rightsTerms: ["No permission is asserted beyond CC BY-NC 4.0."],
    });
    // The 2400 px derivative is not in the index, so it is left out; the
    // others are sorted by width and carry the index's CID and hash.
    expect(image?.derivatives).toEqual([
      {
        width: 640,
        height: 640,
        cid: cidToText(image640.cid),
        sha256: image640.digest,
        byteSize: image640.bytes.length,
      },
      {
        width: 1280,
        height: 1280,
        cid: cidToText(image1280.cid),
        sha256: image1280.digest,
        byteSize: image1280.bytes.length,
      },
    ]);
  });

  it("refuses an index whose bytes do not match its CID", async () => {
    const media = await loadOnchainMedia(
      [release(3, goodIndex.cid)],
      fetcher({ [goodIndex.cid.toLowerCase()]: encoder.encode("{}") })
    );
    expect(media.index.state).toBe("mismatch");
    expect(media.images).toEqual({});
  });

  it("refuses an index with an entry whose raw CID names other bytes, as the toolkit does", async () => {
    const forged = indexOf({
      [manifestPath]: {
        sha256: manifest.digest,
        bytes: manifest.bytes.length,
        cid: cidToText(manifest.cid),
      },
      [imagePath(640)]: {
        sha256: "f".repeat(64),
        bytes: image640.bytes.length,
        cid: cidToText(rawCidFromSha256(`0x${"f".repeat(64)}`)),
      },
      [imagePath(1280)]: {
        sha256: image1280.digest,
        bytes: image1280.bytes.length,
        cid: cidToText(image640.cid),
      },
    });
    const media = await loadOnchainMedia(
      [release(3, forged.cid)],
      fetcher({
        [forged.cid.toLowerCase()]: forged.bytes,
        [manifest.cid.toLowerCase()]: manifest.bytes,
      })
    );
    // verifyFileIndex (toolkit v0.4.2) treats any such entry as an invalid
    // index, so none of it is used.
    expect(media.index.state).toBe("mismatch");
    expect(media.fileCids).toEqual({});
    expect(media.images).toEqual({});
  });

  it("refuses an index with an entry whose CID does not decode", async () => {
    const forged = indexOf({
      [manifestPath]: {
        sha256: manifest.digest,
        bytes: manifest.bytes.length,
        cid: cidToText(manifest.cid),
      },
      [imagePath(640)]: {
        sha256: image640.digest,
        bytes: image640.bytes.length,
        cid: cidToText(image640.cid).toUpperCase(),
      },
    });
    const media = await loadOnchainMedia(
      [release(3, forged.cid)],
      fetcher({
        [forged.cid.toLowerCase()]: forged.bytes,
        [manifest.cid.toLowerCase()]: manifest.bytes,
      })
    );
    expect(media.index.state).toBe("mismatch");
    expect(media.images).toEqual({});
  });

  it("refuses an index that is not in RFC 8785 form", async () => {
    const pretty = file(
      encoder.encode(
        JSON.stringify(
          JSON.parse(new TextDecoder().decode(goodIndex.bytes)),
          null,
          2
        )
      )
    );
    const media = await loadOnchainMedia(
      [release(3, pretty.cid)],
      fetcher({ [pretty.cid.toLowerCase()]: pretty.bytes })
    );
    expect(media.index.state).toBe("mismatch");
  });

  it("resolves source files across every sealed release's index, the later one winning", async () => {
    const essay = file(encoder.encode("# An essay"));
    const essayRevised = file(encoder.encode("# An essay, revised"));
    const note = file(encoder.encode("a note"));
    const entry = (f: ReturnType<typeof file>) => ({
      sha256: f.digest,
      bytes: f.bytes.length,
      cid: cidToText(f.cid),
    });
    const first = indexOf({
      "docs/essay.md": entry(essay),
      "notes/a.md": entry(note),
    });
    const second = indexOf({ "docs/essay.md": entry(essayRevised) });
    const broken = rawCidFromSha256(sha256(encoder.encode("missing")));
    const media = await loadOnchainMedia(
      [release(1, first.cid), release(2, broken), release(3, second.cid)],
      fetcher({
        [first.cid.toLowerCase()]: first.bytes,
        [second.cid.toLowerCase()]: second.bytes,
      })
    );
    // The latest index is the one the media layer reports.
    expect(media.index.releaseId).toBe(3);
    expect(media.fileCids).toEqual({
      "docs/essay.md": cidToText(essayRevised.cid),
      "notes/a.md": cidToText(note.cid),
    });
  });

  it("reads an index over 1 MiB stored as a UnixFS file under a dag-pb root", async () => {
    const files: Record<
      string,
      { sha256: string; bytes: number; cid: string }
    > = {};
    for (let n = 0; n < 7500; n += 1) {
      const item = file(encoder.encode(`file ${n}`));
      files[`records/large/file-${String(n).padStart(5, "0")}.json`] = {
        sha256: item.digest,
        bytes: item.bytes.length,
        cid: cidToText(item.cid),
      };
    }
    const bytes = canonicalizeJsonBytes({
      kind: "6529-provenance file index v1",
      catalog: CATALOG_ID,
      files,
    });
    expect(bytes.length).toBeGreaterThan(1024 * 1024);
    const root = bytesToHex(unixfsFileCidV1(bytes));
    const media = await loadOnchainMedia(
      [release(2, goodIndex.cid), release(3, root)],
      fetcher({
        [goodIndex.cid.toLowerCase()]: goodIndex.bytes,
        [root.toLowerCase()]: bytes,
        [manifest.cid.toLowerCase()]: manifest.bytes,
      })
    );
    expect(media.index).toMatchObject({
      state: "verified",
      releaseId: 3,
      fileCount: 7500,
    });
    // Release 2's files still resolve; release 3's are added.
    expect(media.fileCids[manifestPath]).toBe(cidToText(manifest.cid));
    expect(media.fileCids["records/large/file-07499.json"]).toBe(
      files["records/large/file-07499.json"]?.cid
    );
  });

  it("refuses UnixFS bytes that do not rebuild the dag-pb root", async () => {
    const bytes = canonicalizeJsonBytes({
      kind: "6529-provenance file index v1",
      catalog: CATALOG_ID,
      files: {},
    });
    const root = bytesToHex(unixfsFileCidV1(new Uint8Array(1024 * 1024 + 7)));
    const media = await loadOnchainMedia(
      [release(3, root)],
      fetcher({ [root.toLowerCase()]: bytes })
    );
    expect(media.index.state).toBe("mismatch");
    expect(media.fileCids).toEqual({});
  });

  it("reports no index when no release names one", async () => {
    const media = await loadOnchainMedia([release(1, "0x")], fetcher({}));
    expect(media.index.state).toBe("absent");
  });
});

describe("loadOnchainMedia: a flashing animation", () => {
  const posterPath = (width: number) =>
    `media/accessions/6529NM.2026.004/6529NM-W-0036/abc/webp-v2-q82-m6-fixed-icc/${width}.webp`;
  const animationManifestPath =
    "records/accessions/6529NM.2026.004/public/presentation-manifest.json";

  /** Loads a manifest holding one MAX PAIN item, changed as the case needs. */
  async function animationOf(item: Record<string, unknown>) {
    const manifestFile = file(
      encoder.encode(
        JSON.stringify({
          record_type: "ACCESSION_MEDIA_PRESENTATION",
          delivery: { status: "approved_for_contextual_museum_display" },
          items: [
            {
              work_entity_id: "6529NM-W-0036",
              media_reference_entity_id: "6529NM-MED-0061",
              source: maxPainSource,
              presentation: {
                alt_text: "Still from a looping animation.",
                derivatives: [
                  {
                    width: 640,
                    height: 640,
                    mime_type: "image/webp",
                    sha256: `sha256:${image640.digest}`,
                    repository_path: posterPath(640),
                  },
                ],
              },
              ...item,
            },
          ],
        })
      )
    );
    const index = indexOf({
      [animationManifestPath]: {
        sha256: manifestFile.digest,
        bytes: manifestFile.bytes.length,
        cid: cidToText(manifestFile.cid),
      },
      [posterPath(640)]: {
        sha256: image640.digest,
        bytes: image640.bytes.length,
        cid: cidToText(image640.cid),
      },
    });
    const media = await loadOnchainMedia(
      [release(4, index.cid)],
      fetcher({
        [index.cid.toLowerCase()]: index.bytes,
        [manifestFile.cid.toLowerCase()]: manifestFile.bytes,
      })
    );
    const image = media.images["6529NM-W-0036"];
    expect(image?.derivatives).toHaveLength(1);
    return image?.animation;
  }

  /** The same manifest item, read for its live view's instructions. */
  async function instructionsOf(item: Record<string, unknown>) {
    const manifestFile = file(
      encoder.encode(
        JSON.stringify({
          record_type: "ACCESSION_MEDIA_PRESENTATION",
          delivery: { status: "approved_for_contextual_museum_display" },
          items: [
            {
              work_entity_id: "6529NM-W-0060",
              presentation: {
                alt_text: "A squiggle on white.",
                derivatives: [
                  {
                    width: 640,
                    height: 640,
                    mime_type: "image/webp",
                    sha256: `sha256:${image640.digest}`,
                    repository_path: posterPath(640),
                  },
                ],
              },
              ...item,
            },
          ],
        })
      )
    );
    const index = indexOf({
      [animationManifestPath]: {
        sha256: manifestFile.digest,
        bytes: manifestFile.bytes.length,
        cid: cidToText(manifestFile.cid),
      },
      [posterPath(640)]: {
        sha256: image640.digest,
        bytes: image640.bytes.length,
        cid: cidToText(image640.cid),
      },
    });
    const media = await loadOnchainMedia(
      [release(4, index.cid)],
      fetcher({
        [index.cid.toLowerCase()]: index.bytes,
        [manifestFile.cid.toLowerCase()]: manifestFile.bytes,
      })
    );
    return media.images["6529NM-W-0060"]?.liveViewInstructions;
  }

  it("reads how a visitor uses a live work from the item's live_view", async () => {
    expect(await instructionsOf({ live_view: squiggleLiveView() })).toBe(
      SQUIGGLE_HOW_TO
    );
    expect(await instructionsOf({})).toBeNull();
    expect(
      await instructionsOf({ live_view: squiggleLiveView("  ") })
    ).toBeNull();
    expect(await instructionsOf({ live_view: squiggleLiveView(42) })).toBeNull();
    expect(await instructionsOf({ live_view: SQUIGGLE_HOW_TO })).toBeNull();
  });

  const reference = (status: SizeStatus) => ({
    animation_reference: maxPainAnimationReference(status),
  });

  it.each([
    "provisional_pending_flash_review",
    "confirmed_by_flash_review",
  ] as const)(
    "reads the GIF, its frame count and its rules (%s)",
    async (status) => {
      expect(await animationOf(reference(status))).toEqual(
        maxPainAnimation(status)
      );
    }
  );

  it("names no animation for a still that is not a first-frame poster", async () => {
    expect(await animationOf({})).toBeNull();
    expect(
      await animationOf({
        ...reference("confirmed_by_flash_review"),
        source: { ...maxPainSource, frame_policy: "full_image" },
      })
    ).toBeNull();
    expect(
      await animationOf({
        ...reference("confirmed_by_flash_review"),
        source: { ...maxPainSource, animation: { frame_count: 1 } },
      })
    ).toBeNull();
  });

  it("names no animation whose binding and address disagree, or that is not a GIF", async () => {
    const confirmed = maxPainAnimationReference("confirmed_by_flash_review");
    expect(
      await animationOf({
        animation_reference: {
          ...confirmed,
          binding: { kind: "ipfs_cidv0", cid: `${MAX_PAIN_CID.slice(0, -1)}H` },
        },
      })
    ).toBeNull();
    expect(
      await animationOf({
        animation_reference: { ...confirmed, mime_type: "video/mp4" },
      })
    ).toBeNull();
    expect(
      await animationOf({
        animation_reference: { ...confirmed, sha256: "sha256:abc" },
      })
    ).toBeNull();
  });

  it.each([
    ["autoplay", true],
    ["initial_state", "animation"],
    ["activation", "on_load"],
    ["reduced_motion", "ignored"],
    ["warning_required", false],
    ["stop_control", "none"],
    ["playback_source", "any"],
    ["fullscreen_or_enlarged_animation", "permitted"],
    ["css_size", "min(1024px, 100%)"],
    ["max_css_width_px", "512"],
    ["warning_text", " "],
    ["play_control_accessible_name", null],
  ])(
    "gives no rules when %s is %p, so the animation is not played",
    async (field, value) => {
      const constraints = {
        ...maxPainConstraints("confirmed_by_flash_review"),
        [field]: value,
      };
      const animation = await animationOf({
        animation_reference: maxPainAnimationReference(
          "confirmed_by_flash_review",
          constraints
        ),
      });
      expect(animation?.frameCount).toBe(8);
      expect(animation?.rules).toBeNull();
    }
  );

  it("takes a lower size limit from the record", async () => {
    const constraints = {
      ...maxPainConstraints("confirmed_by_flash_review"),
      css_size: "min(384px, 100%)",
      max_css_width_px: 384,
    };
    const animation = await animationOf({
      animation_reference: maxPainAnimationReference(
        "confirmed_by_flash_review",
        constraints
      ),
    });
    expect(animation?.rules).toMatchObject({
      maxCssWidthPx: 384,
      sizeConfirmed: true,
    });
  });
});
