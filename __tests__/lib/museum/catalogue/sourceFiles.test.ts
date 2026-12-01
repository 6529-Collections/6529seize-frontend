import index from "@/__tests__/fixtures/museum-source-file-index.json";
import {
  ipfsUriHref,
  isMuseumRepositoryUrl,
  recordLinkHref,
  repositoryPathOfUrl,
  sourceFileResolver,
} from "@/lib/museum/catalogue/sourceFiles";

const GATEWAY = "https://media.6529.io/ipfs/";
const STANDARD_CID =
  "bafkreig6lngsf3fanmd47bffvg6pd7hqgsfimnbdt3ltcmqqeqck3whcwu";
const OBJECT_CID =
  "bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me";
const REPOSITORY = "https://github.com/6529-Collections/6529networkmuseum";

const fileCids = Object.fromEntries(
  Object.entries(index.files).map(([path, file]) => [path, file.cid])
);
const resolve = sourceFileResolver(fileCids);

describe("source file links", () => {
  it("sends a repository path in the file index to its IPFS copy", () => {
    expect(resolve("docs/curatorial-publication-standard.md")).toBe(
      `${GATEWAY}${STANDARD_CID}`
    );
    expect(
      resolve(
        "records/accessions/6529NM.2026.001/objects/6529NM.2026.001.01.json"
      )
    ).toBe(`${GATEWAY}${OBJECT_CID}`);
  });

  it("sends a GitHub blob or tree address to the same IPFS copy", () => {
    expect(
      resolve(
        `${REPOSITORY}/blob/main/docs/curatorial-publication-standard.md#L10`
      )
    ).toBe(`${GATEWAY}${STANDARD_CID}`);
    expect(
      resolve(
        `${REPOSITORY}/tree/${"b".repeat(40)}/records/accessions/6529NM.2026.001/objects/6529NM.2026.001.01.json/`
      )
    ).toBe(`${GATEWAY}${OBJECT_CID}`);
  });

  it("gives no link for a path the file index does not list", () => {
    expect(resolve("records/accessions/6529NM.2026.001/missing.md")).toBeNull();
    expect(resolve(`${REPOSITORY}/blob/main/RIGHTS.md`)).toBeNull();
    expect(resolve("../docs/curatorial-publication-standard.md")).toBeNull();
  });

  it("keeps a fragment only where the file type gives it meaning", () => {
    const withPdf = sourceFileResolver({
      ...fileCids,
      "records/report.pdf": STANDARD_CID,
    });
    expect(withPdf("records/report.pdf#page=3")).toBe(
      `${GATEWAY}${STANDARD_CID}#page=3`
    );
    expect(withPdf("docs/curatorial-publication-standard.md#scope")).toBe(
      `${GATEWAY}${STANDARD_CID}`
    );
  });

  it("does not take the issues page or the repository root for a file", () => {
    expect(isMuseumRepositoryUrl(`${REPOSITORY}/issues`)).toBe(true);
    expect(isMuseumRepositoryUrl(REPOSITORY)).toBe(true);
    expect(repositoryPathOfUrl(`${REPOSITORY}/issues`)).toBeNull();
    expect(resolve(`${REPOSITORY}/issues`)).toBeNull();
    expect(resolve(REPOSITORY)).toBeNull();
    expect(
      isMuseumRepositoryUrl("https://github.com/6529-Collections/other")
    ).toBe(false);
  });
});

describe("ipfs addresses in records", () => {
  it("links a file CID to the gateway", () => {
    expect(ipfsUriHref(`ipfs://${OBJECT_CID}`)).toBe(`${GATEWAY}${OBJECT_CID}`);
  });

  it("links a folder CID and a path inside it to the gateway", () => {
    const folder =
      "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
    expect(ipfsUriHref(`ipfs://${folder}`)).toBe(`${GATEWAY}${folder}`);
    expect(ipfsUriHref(`ipfs://${folder}/package/manifest.json`)).toBe(
      `${GATEWAY}${folder}/package/manifest.json`
    );
    expect(ipfsUriHref(`ipfs://${folder}/a%20b/c d.md`)).toBe(
      `${GATEWAY}${folder}/a%20b/c%20d.md`
    );
  });

  it("gives no link for an invalid CID or path", () => {
    expect(ipfsUriHref("ipfs://not-a-cid")).toBeNull();
    expect(ipfsUriHref("ipfs://bafkreinotreallyacidatallbutlongenough")).toBe(
      null
    );
    expect(ipfsUriHref(`ipfs://${OBJECT_CID}/../secret`)).toBeNull();
    expect(ipfsUriHref("ipfs://")).toBeNull();
  });

  it("takes https and ipfs addresses from record fields, never the Museum's GitHub", () => {
    expect(recordLinkHref("https://example.org/a")).toBe(
      "https://example.org/a"
    );
    expect(recordLinkHref(`ipfs://${OBJECT_CID}`)).toBe(
      `${GATEWAY}${OBJECT_CID}`
    );
    expect(
      recordLinkHref(`${REPOSITORY}/blob/main/docs/data-architecture.md`)
    ).toBeNull();
    expect(recordLinkHref("http://example.org/a")).toBeNull();
    expect(recordLinkHref(42)).toBeNull();
  });
});
