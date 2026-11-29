// Runs in the default jsdom environment, for DOMParser.
// Each museum standard written from a release 3 work's verified records:
// non-empty, and a document its format's parser reads.
import {
  exportStandard,
  iiifManifest,
  STANDARD_KINDS,
} from "@/lib/museum/catalogue/standardsExport";
import {
  artistInput,
  IMAGE_CID,
  WORK_HREF,
  workInput,
} from "./standardsFixture";

const ORIGIN = "https://6529.io";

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
    expect(JSON.parse(written[0]?.text ?? "").type).toBe("Person");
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
