// Runs in the default jsdom environment, for DOMParser.
// Each museum standard written from a release 3 work's verified records:
// non-empty, and a document its format's parser reads.
import { exportLinkedArt } from "@/lib/provenance-core/linkedArt";
import {
  exportStandard,
  exportStandards,
  iiifManifest,
  STANDARD_KINDS,
} from "@/lib/museum/catalogue/standardsExport";
import {
  artist,
  artistInput,
  IMAGE_CID,
  WORK_HREF,
  workInput,
} from "./standardsFixture";

// The real exporter, counted.
jest.mock("@/lib/provenance-core/linkedArt", () => {
  const actual = jest.requireActual("@/lib/provenance-core/linkedArt");
  return { ...actual, exportLinkedArt: jest.fn(actual.exportLinkedArt) };
});

const ORIGIN = "https://6529.io";

/** Every `id` a JSON-LD document names, its own included. */
function idsIn(text: string): string[] {
  const ids: string[] = [];
  JSON.parse(text, (key, value: unknown) => {
    if (key === "id" && typeof value === "string") ids.push(value);
    return value;
  });
  return ids;
}

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  return doc;
}

describe("exportStandard", () => {
  it("writes a release 3 work in each standard as a document that parses", async () => {
    const [linkedArt, iiif, lido, premis] = await Promise.all(
      STANDARD_KINDS.map((kind) => exportStandard(kind, workInput(), ORIGIN))
    );

    const art = JSON.parse(linkedArt?.text ?? "");
    expect(art.type).toBe("VisualItem");
    expect(art._label).toBe("Children of Europe");
    expect(linkedArt?.fileName).toBe("6529NM-W-0901.linked-art.json");
    expect(linkedArt?.summary).toEqual({
      kind: "linkedArt",
      type: "VisualItem",
      // The profile's kind term and the record's Getty AAT term.
      classifications: 2,
      identifiers: 1,
    });

    const manifest = JSON.parse(iiif?.text ?? "");
    expect(manifest.type).toBe("Manifest");
    expect(manifest.id).toBe(`${ORIGIN}${WORK_HREF}/manifest.json`);
    expect(manifest.partOf).toBeUndefined();
    expect(manifest.items[0].items[0].items[0].body.id).toContain(IMAGE_CID);
    expect(iiif?.fileName).toBe("6529NM-W-0901.iiif.json");

    const lidoDoc = parseXml(lido?.text ?? "");
    expect(lidoDoc.documentElement.nodeName).toBe("lido:lidoWrap");
    expect(lidoDoc.getElementsByTagName("lido:lido")).toHaveLength(1);
    expect(lido?.fileName).toBe("6529NM-W-0901.lido.xml");

    const premisDoc = parseXml(premis?.text ?? "");
    expect(premisDoc.documentElement.nodeName).toBe("premis:premis");
    expect(
      premisDoc.getElementsByTagName("premis:object").length
    ).toBeGreaterThan(1);
    expect(premis?.summary.kind).toBe("premis");
    expect(premis?.fileName).toBe("6529NM-W-0901.premis.xml");
  });

  it("writes IIIF and PREMIS only for a work whose records name image files", async () => {
    const input = workInput(false);
    expect(await exportStandard("iiif", input, ORIGIN)).toBeNull();
    expect(await exportStandard("premis", input, ORIGIN)).toBeNull();
    expect(await iiifManifest(input, ORIGIN)).toBeNull();
    expect(await exportStandard("lido", input, ORIGIN)).not.toBeNull();
  });

  it("writes another subject in Linked Art only", async () => {
    const written = await Promise.all(
      STANDARD_KINDS.map((kind) => exportStandard(kind, artistInput(), ORIGIN))
    );
    expect(written.map((doc) => doc?.kind ?? null)).toEqual([
      "linkedArt",
      null,
      null,
      null,
    ]);
    const person = JSON.parse(written[0]?.text ?? "");
    expect(person.type).toBe("Person");
    expect(person.id).toBe(`${ORIGIN}/museum/network/artists/david-seymour`);
  });

  it("names the subject by its page and every other node by a fragment on it", async () => {
    const page = `${ORIGIN}${WORK_HREF}`;
    const doc = await exportStandard("linkedArt", workInput(), ORIGIN);
    const text = doc?.text ?? "";
    expect(JSON.parse(text).id).toBe(page);
    const terms = `${ORIGIN}/provenance/terms/`;
    const ids = idsIn(text);
    // The profile's vocabulary terms have their own pages on 6529.io.
    expect(ids.some((id) => id.startsWith(terms))).toBe(true);
    const local = ids.filter(
      (id) => id.startsWith(`${ORIGIN}/`) && !id.startsWith(terms)
    );
    // The work's maker is a node on the page, not an address of its own.
    expect(local).toContain(`${page}#person/${artist.subjectId.toLowerCase()}`);
    for (const id of local)
      expect(id === page || id.startsWith(`${page}#`)).toBe(true);
    expect(text).not.toContain("/linked-art/");
  });

  it("leaves a standard out when the exporter writes nothing or throws", async () => {
    const empty = { ...workInput(), records: [] };
    expect(await exportStandard("linkedArt", empty, ORIGIN)).toBeNull();
    expect(await exportStandard("lido", empty, ORIGIN)).toBeNull();
    expect(await exportStandard("premis", empty, ORIGIN)).toBeNull();
    // The IIIF exporter throws on an address that is not http(s).
    expect(
      await exportStandard("iiif", workInput(), "ftp://6529.io")
    ).toBeNull();
  });
});

describe("exportStandards", () => {
  it("writes each standards input's documents once per origin", async () => {
    const count = jest.mocked(exportLinkedArt);
    count.mockClear();
    const input = workInput();
    const first = await exportStandards(input, ORIGIN);
    expect(first.map((doc) => doc?.kind ?? null)).toEqual(STANDARD_KINDS);
    expect(first[0]?.text).toBe(
      (await exportStandard("linkedArt", input, ORIGIN))?.text
    );
    count.mockClear();

    expect(await exportStandards(input, ORIGIN)).toBe(first);
    expect(count).not.toHaveBeenCalled();

    // Another snapshot's input, or another origin, is written afresh.
    expect(await exportStandards(workInput(), ORIGIN)).not.toBe(first);
    expect(await exportStandards(input, "https://staging.6529.io")).not.toBe(
      first
    );
    expect(count).toHaveBeenCalledTimes(2);
  });
});
