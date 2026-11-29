/**
 * @jest-environment node
 */
import {
  gatewayPageUrl,
  isPinataHost,
  pinataIpfsTarget,
  retainedHtmlDocument,
} from "@/lib/museum/catalogue/retainedHtml";
import { playableFromMedia } from "@/lib/museum/catalogue/media";

const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const GATEWAY = "https://media.6529.io/ipfs/";

describe("pinataIpfsTarget", () => {
  it("reads the CID and path from Pinata gateway addresses", () => {
    expect(isPinataHost("theendings.mypinata.cloud")).toBe(true);
    expect(isPinataHost("gateway.pinata.cloud")).toBe(true);
    expect(isPinataHost("mypinata.cloud.example.com")).toBe(false);
    expect(
      pinataIpfsTarget(
        `https://theendings.mypinata.cloud/ipfs/${CID}/book/index.html`
      )
    ).toEqual({ cid: CID, path: "book/index.html" });
    expect(
      pinataIpfsTarget(`https://gateway.pinata.cloud/ipfs/${CID}`)
    ).toEqual({
      cid: CID,
      path: "",
    });
  });

  it("refuses other hosts, schemes, paths and non-CIDs", () => {
    expect(pinataIpfsTarget(`https://ipfs.io/ipfs/${CID}`)).toBeNull();
    expect(
      pinataIpfsTarget(`http://theendings.mypinata.cloud/ipfs/${CID}`)
    ).toBeNull();
    expect(
      pinataIpfsTarget(`https://theendings.mypinata.cloud/files/${CID}`)
    ).toBeNull();
    expect(
      pinataIpfsTarget("https://theendings.mypinata.cloud/ipfs/not-a-cid")
    ).toBeNull();
    expect(
      pinataIpfsTarget(`https://theendings.mypinata.cloud/ipfs/${CID}/%2e%2e/x`)
    ).toBeNull();
    expect(pinataIpfsTarget("not a url")).toBeNull();
  });
});

describe("retainedHtmlDocument", () => {
  const target = { cid: CID, path: "index.html" };

  it("points every Pinata gateway at the working gateway and adds a base", () => {
    const html = [
      '<!doctype html><html lang="en"><head><title>The Endings</title></head><body>',
      `<img src="https://theendings.mypinata.cloud/ipfs/${CID}/p1.jpg">`,
      `<video src="https://gateway.pinata.cloud/ipfs/bafkreiabc/clip.mp4"></video>`,
      `<a href="//other.mypinata.cloud/ipfs/${CID}/p2.html">Next</a>`,
      `<img src="images/p3.jpg">`,
      `<a href="https://example.com/mypinata.cloud/ipfs/x">Elsewhere</a>`,
      `<img src="https://ipfs.io/ipfs/${CID}/p4.jpg">`,
      "</body></html>",
    ].join("");
    const result = retainedHtmlDocument(html, GATEWAY, target);
    expect(result).toContain(
      `<head><base href="https://media.6529.io/ipfs/${CID}/"><title>`
    );
    expect(result).toContain(
      `<img src="https://media.6529.io/ipfs/${CID}/p1.jpg">`
    );
    expect(result).toContain(
      `src="https://media.6529.io/ipfs/bafkreiabc/clip.mp4"`
    );
    expect(result).toContain(
      `href="https://media.6529.io/ipfs/${CID}/p2.html"`
    );
    expect(result).not.toMatch(
      /\/\/(?:gateway\.pinata|[a-z0-9-]+\.mypinata)\.cloud/u
    );
    // Relative paths, other hosts and other gateways are left as written.
    expect(result).toContain(`<img src="images/p3.jpg">`);
    expect(result).toContain(
      `href="https://example.com/mypinata.cloud/ipfs/x"`
    );
    expect(result).toContain(`<img src="https://ipfs.io/ipfs/${CID}/p4.jpg">`);
  });

  it("bases a nested entry on its folder, and adds a head when there is none", () => {
    expect(
      retainedHtmlDocument("<html><body>Hi</body></html>", GATEWAY, {
        cid: CID,
        path: "book/chapter one/index.html",
      })
    ).toBe(
      `<html><head><base href="https://media.6529.io/ipfs/${CID}/book/chapter%20one/"></head><body>Hi</body></html>`
    );
    expect(
      retainedHtmlDocument("<p>Hi</p>", GATEWAY, { cid: CID, path: "" })
    ).toBe(`<base href="https://media.6529.io/ipfs/${CID}/"><p>Hi</p>`);
  });

  it("gives the entry's address on the gateway", () => {
    expect(gatewayPageUrl(GATEWAY, target)).toBe(
      `https://media.6529.io/ipfs/${CID}/index.html`
    );
  });
});

describe("Pinata HTML playables", () => {
  it("keeps an HTML work on a Pinata gateway, but not a video", () => {
    const media = {
      media_role: "token_linked_source_media",
      media_type: "text/html",
      source_locator: {
        uri: `https://theendings.mypinata.cloud/ipfs/${CID}/index.html`,
      },
    };
    expect(playableFromMedia(media)?.src).toBe(
      `https://theendings.mypinata.cloud/ipfs/${CID}/index.html`
    );
    expect(playableFromMedia({ ...media, media_type: "video/mp4" })).toBeNull();
  });
});
