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

  it("points every Pinata gateway at the working gateway, with no base", () => {
    const html = [
      '<!doctype html><html lang="en"><head><title>The Endings</title></head><body>',
      `<img src="https://theendings.mypinata.cloud/ipfs/${CID}/p1.jpg">`,
      `<video src="https://gateway.pinata.cloud/ipfs/bafkreiabc/clip.mp4"></video>`,
      `<a href="//other.mypinata.cloud/ipfs/${CID}/p2.html">Next</a>`,
      `<a href="https://example.com/mypinata.cloud/ipfs/x">Elsewhere</a>`,
      `<img src="https://ipfs.io/ipfs/${CID}/p4.jpg">`,
      "</body></html>",
    ].join("");
    const result = retainedHtmlDocument(html, GATEWAY, target);
    // The page's CSP (base-uri 'self') refuses a <base> in a srcdoc frame.
    expect(result).not.toMatch(/<base[\s>]/iu);
    expect(result).toContain("<head><title>The Endings</title></head>");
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
    // Other hosts and other gateways are left as written.
    expect(result).toContain(
      `href="https://example.com/mypinata.cloud/ipfs/x"`
    );
    expect(result).toContain(`<img src="https://ipfs.io/ipfs/${CID}/p4.jpg">`);
  });

  it("writes relative src, href, poster and CSS url() out in full on the gateway", () => {
    const html = [
      "<html><head>",
      '<link rel="stylesheet" href="css/book.css">',
      "<style>body { background: url('images/paper.jpg') } .c { background-image: url(img/c.png) }</style>",
      "</head><body>",
      `<img src="images/p3.jpg" alt="Page three">`,
      `<img src='./images/p4.jpg'>`,
      `<img src=images/p5.jpg>`,
      `<video src="media/clip.mp4" poster="images/poster.jpg"></video>`,
      `<a href="../cover.html">Cover</a>`,
      `<a href="/root.jpg">Root</a>`,
      `<div style="background-image: url(&quot;images/bg.jpg&quot;)"></div>`,
      `<img src="images/a&amp;b.jpg">`,
      "</body></html>",
    ].join("");
    const result = retainedHtmlDocument(html, GATEWAY, {
      cid: CID,
      path: "book/index.html",
    });
    const folder = `https://media.6529.io/ipfs/${CID}/book`;
    expect(result).toContain(`<link rel="stylesheet" href="${folder}/css/book.css">`);
    expect(result).toContain(`url("${folder}/images/paper.jpg")`);
    expect(result).toContain(`url("${folder}/img/c.png")`);
    expect(result).toContain(`<img src="${folder}/images/p3.jpg" alt="Page three">`);
    expect(result).toContain(`<img src="${folder}/images/p4.jpg">`);
    expect(result).toContain(`<img src="${folder}/images/p5.jpg">`);
    expect(result).toContain(
      `<video src="${folder}/media/clip.mp4" poster="${folder}/images/poster.jpg">`
    );
    expect(result).toContain(
      `<a href="https://media.6529.io/ipfs/${CID}/cover.html">Cover</a>`
    );
    expect(result).toContain(`<a href="https://media.6529.io/root.jpg">Root</a>`);
    expect(result).toContain(
      `style="background-image: url(&quot;${folder}/images/bg.jpg&quot;)"`
    );
    expect(result).toContain(`<img src="${folder}/images/a&amp;b.jpg">`);
  });

  it("leaves absolute, protocol-relative, anchor, data and empty addresses alone", () => {
    const html = [
      `<a href="#chapter-2">Chapter 2</a>`,
      `<a href="mailto:book@example.com">Write</a>`,
      `<img src="data:image/png;base64,AAAA">`,
      `<img src="https://example.com/p.jpg">`,
      `<img src="//cdn.example.com/p.jpg">`,
      `<a href="">Here</a>`,
      `<img data-src="images/lazy.jpg">`,
      `<p>The src="images/p.jpg" in prose stays.</p>`,
      `<style>.x { background: url(data:image/png;base64,BBBB) }</style>`,
    ].join("");
    expect(retainedHtmlDocument(html, GATEWAY, target)).toBe(html);
  });

  it("resolves a raw CID's relative files under the CID, and a nested entry under its folder", () => {
    expect(
      retainedHtmlDocument('<img src="p.jpg">', GATEWAY, { cid: CID, path: "" })
    ).toBe(`<img src="https://media.6529.io/ipfs/${CID}/p.jpg">`);
    expect(
      retainedHtmlDocument('<img src="p.jpg">', GATEWAY, {
        cid: CID,
        path: "book/chapter one/index.html",
      })
    ).toBe(
      `<img src="https://media.6529.io/ipfs/${CID}/book/chapter%20one/p.jpg">`
    );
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
