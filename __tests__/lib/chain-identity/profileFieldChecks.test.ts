import { publicEnv } from "@/config/env";
import {
  isMediaHostUrl,
  isProfileBanner,
  isProfilePicture,
  isProfileWebsite,
  profileFieldProblems,
} from "@/lib/chain-identity/profileFieldChecks";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";

const CID = contentCidOf(new Uint8Array([42])).text;
const CID_V0 = "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";
const CID_V1 = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const STAGING = "https://media.staging.6529.io";

// The accepted and refused values of the backend's own tests
// (profile-write-schemas.test.ts, profile-picture-url.test.ts and
// profile-doc-checks.test.ts), and a few more of each kind.
describe("website", () => {
  it.each([
    "https://example.org",
    "https://example.org/alice?tab=1#top",
    "http://example.org",
    "http://localhost:8080/x",
    "HTTPS://example.org",
    "Https://example.org/alice",
    "hTtP://example.org",
    "HTTP://EXAMPLE.ORG",
    "http://127.0.0.1/",
    "http://[::1]:8080/x",
    "https://example.org/a%20b//c/@d:e",
    "https://[2001:db8::1]:443/a//b?x=1?y=2#item/?part",
    "https://example.org?#",
  ])("accepts %s", (value) => {
    expect(isProfileWebsite(value)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "httpsx://example.org",
    "xhttps://example.org",
    "HTTPX://example.org",
    "data:text/html,<script>alert(1)</script>",
    "mailto:alice@example.org",
    "vbscript:msgbox",
    "file:///etc/passwd",
    "ftp://example.org",
    "not a link",
    "example.org",
    "//example.org/alice",
    "https://exa mple.org",
    "HTTPS:evil.com",
    "https:evil.com",
    "HTTP:/",
    "http:/",
    "HTTPS:///evil.com",
    "https:///evil.com",
    "Https:/evil.com",
    "https:/evil.com",
    "HTTPS://",
    "https://",
    "https:\\\\example.org",
    "https://example.org/a b",
    "https://example.org/é",
    "https://例え.jp",
    "https://example.org/?a[]=1",
    "https://example.org/#a#b",
    "https://example.org:99999",
    "http://[1::2::3]/",
    " https://example.org",
    "https://example.org\n",
    "",
  ])("refuses %j", (value) => {
    expect(isProfileWebsite(value)).toBe(false);
  });

  it("refuses a username or password, which the backend would take", () => {
    expect(isProfileWebsite("https://alice@example.org")).toBe(false);
    expect(isProfileWebsite("https://alice:pw@example.org")).toBe(false);
  });
});

const REFUSED_MEDIA = [
  `${PROD_MEDIA_ORIGIN}.example/pfp.png`,
  "https://d3lqz0a4bldqgf.example.com/pfp.png",
  "https://d3lqz0a4bldqgf-cloudfront.net/pfp.png",
  "https://user@d3lqz0a4bldqgf.cloudfront.net/pfp.png",
  "https://d3lqz0a4bldqgf.cloudfront.net@example.com/pfp.png",
  `${PROD_MEDIA_ORIGIN}:8443/pfp.png`,
  `${PROD_MEDIA_ORIGIN}:443/pfp.png`,
  "http://d3lqz0a4bldqgf.cloudfront.net/pfp.png",
  "HTTPS://d3lqz0a4bldqgf.cloudfront.net/pfp.png",
  PROD_MEDIA_ORIGIN,
  `${PROD_MEDIA_ORIGIN}/`,
  `${PROD_MEDIA_ORIGIN}/a b.png`,
  `${PROD_MEDIA_ORIGIN}/a.png) url(x.png`,
  `${PROD_MEDIA_ORIGIN}/a.png\n`,
  "https://example.com/pfp.png",
  "data:image/png;base64,AAAA",
  "javascript:alert(1)",
  "",
];

describe("picture", () => {
  it.each([
    `${PROD_MEDIA_ORIGIN}/images/scaled_x450/0x33/1.WEBP`,
    `${PROD_MEDIA_ORIGIN}/pfp/production/a.webp?d=1731196800000`,
    `ipfs://${CID_V0}`,
    `ipfs://${CID_V1}`,
    `ipfs://ipfs/${CID_V0}`,
    `ipfs://${CID_V1}/pfp.png`,
    CID,
  ])("accepts %s", (value) => {
    expect(isProfilePicture(value)).toBe(true);
  });

  it.each([
    ...REFUSED_MEDIA,
    "ipfs://",
    "ipfs:/QmX",
    `IPFS://${CID_V0}`,
    `ipns://${CID_V1}`,
    CID_V0,
    CID.toUpperCase(),
    "#fff",
  ])("refuses %j", (value) => {
    expect(isProfilePicture(value)).toBe(false);
  });
});

describe("banner", () => {
  it.each([
    "#fff",
    "#ffff",
    "#0f3BAc",
    "#0f3BAc80",
    `${PROD_MEDIA_ORIGIN}/banners/b.png`,
    `${PROD_MEDIA_ORIGIN}/banners/b.svg`,
  ])("accepts %s", (value) => {
    expect(isProfileBanner(value)).toBe(true);
  });

  it.each([
    ...REFUSED_MEDIA,
    "red",
    "#ff",
    "#fffff",
    "#fffffff",
    "#ggg",
    "#fff\n",
    "red;background:url(https://example.com/t.png)",
    `ipfs://${CID_V1}`,
  ])("refuses %j", (value) => {
    expect(isProfileBanner(value)).toBe(false);
  });
});

describe("media host of this build", () => {
  const original = publicEnv.NEXT_PUBLIC_CLOUDFRONT_DOMAIN;
  const setDomain = (value: string | undefined) => {
    (
      publicEnv as { NEXT_PUBLIC_CLOUDFRONT_DOMAIN?: string | undefined }
    ).NEXT_PUBLIC_CLOUDFRONT_DOMAIN = value;
  };
  beforeEach(() => setDomain(`${STAGING}/`));
  afterEach(() => setDomain(original));

  it("takes the configured host and still the prod one", () => {
    expect(isMediaHostUrl(`${STAGING}/pfp/a.png`)).toBe(true);
    expect(isMediaHostUrl(`${PROD_MEDIA_ORIGIN}/pfp/a.png`)).toBe(true);
  });

  it.each([
    `${STAGING}.example/pfp.png`,
    "https://x@media.staging.6529.io/pfp.png",
    `${STAGING}:8443/pfp.png`,
    `${STAGING}/`,
  ])("refuses %s", (value) => {
    expect(isMediaHostUrl(value)).toBe(false);
  });
});

describe("profileFieldProblems", () => {
  const bad = new Map([
    ["website", "example.org"],
    ["avatar", "https://example.com/a.png"],
    ["banner1", "red"],
    ["banner2", "blue"],
  ]);

  it("names each refused field", () => {
    expect([...profileFieldProblems(null, bad)]).toEqual([...bad.keys()]);
  });

  it("skips values carried over from the current document", () => {
    expect(profileFieldProblems(bad, new Map(bad)).size).toBe(0);
    const next = new Map(bad).set("banner2", "green");
    expect([...profileFieldProblems(bad, next)]).toEqual(["banner2"]);
  });

  it("allows an empty or missing field", () => {
    const empty = new Map([...bad.keys()].map((key) => [key, ""]));
    expect(profileFieldProblems(bad, empty).size).toBe(0);
    expect(profileFieldProblems(bad, new Map()).size).toBe(0);
  });

  it.each(["banner1", "banner2"])("takes %s alone", (field) => {
    const next = new Map([[field, "#112233"]]);
    expect(profileFieldProblems(null, next).size).toBe(0);
  });

  it("takes an uploaded image's CID only in banner1", () => {
    const uploaded = new Map([["banner1", CID]]);
    expect(profileFieldProblems(null, uploaded).size).toBe(0);
    const misplaced = new Map([["banner2", CID]]);
    expect([...profileFieldProblems(null, misplaced)]).toEqual(["banner2"]);
  });

  it("leaves other fields alone", () => {
    const next = new Map([
      ["bio", "gm"],
      ["statement.CONTACT.WEBSITE.0", "nope"],
    ]);
    expect(profileFieldProblems(null, next).size).toBe(0);
  });
});
