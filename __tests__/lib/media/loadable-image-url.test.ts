import { publicEnv } from "@/config/env";
import { toLoadableImageUrl } from "@/lib/media/loadable-image-url";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

const CID_V0 = EXAMPLE_PICTURE_CID;
const CID_V1 = "bafybeigdyrzt5sfp7udm7hu76mjts3sfb44oixwkw55rmpbc6g6wuigv3i";
const TX_ID = "OI6-rpJ2C3Ab4HiZRWt5A1SumhjnYigmSPBPX0ICBj8";
const RESOLVER = "https://media.6529.io";
const CONTENT_DOMAIN = "https://media.6529usercontent.com";

describe("toLoadableImageUrl", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    [`ipfs://${CID_V0}`, `${RESOLVER}/ipfs/${CID_V0}`],
    [
      `ipfs://ipfs/${CID_V1}/avatar.png`,
      `${RESOLVER}/ipfs/${CID_V1}/avatar.png`,
    ],
    [
      `ipns://example.eth/avatar.png`,
      `${RESOLVER}/ipns/example.eth/avatar.png`,
    ],
    [`ar://${TX_ID}`, `${RESOLVER}/arweave/${TX_ID}`],
    [CID_V0, `${RESOLVER}/ipfs/${CID_V0}`],
    [CID_V1, `${RESOLVER}/ipfs/${CID_V1}`],
    [`https://ipfs.io/ipfs/${CID_V1}`, `${RESOLVER}/ipfs/${CID_V1}`],
    [`https://arweave.net/${TX_ID}`, `${RESOLVER}/arweave/${TX_ID}`],
    [`IPFS://${CID_V0}`, `${RESOLVER}/ipfs/${CID_V0}`],
    [`ipfs://${CID_V0}?size=2#top`, `${RESOLVER}/ipfs/${CID_V0}`],
    [`${CONTENT_DOMAIN}/ipfs/${CID_V0}`, `${RESOLVER}/ipfs/${CID_V0}`],
    [`http://ipfs.io/ipfs/${CID_V1}`, `${RESOLVER}/ipfs/${CID_V1}`],
    [
      `https://${CID_V1}.ipfs.dweb.link/avatar.png`,
      `${RESOLVER}/ipfs/${CID_V1}/avatar.png`,
    ],
  ])("resolves %s through the media resolver", (value, expected) => {
    expect(toLoadableImageUrl(value, RESOLVER)).toBe(expected);
  });

  it("returns other https pictures trimmed and otherwise unchanged", () => {
    expect(
      toLoadableImageUrl(
        "  https://d3lqz0a4bldqgf.cloudfront.net/pfp/user/avatar.gif  ",
        RESOLVER
      )
    ).toBe("https://d3lqz0a4bldqgf.cloudfront.net/pfp/user/avatar.gif");
  });

  it("uses the endpoint it is given", () => {
    expect(toLoadableImageUrl(`ipfs://${CID_V0}`, CONTENT_DOMAIN)).toBe(
      `${CONTENT_DOMAIN}/ipfs/${CID_V0}`
    );
  });

  it("uses the configured media resolver by default", () => {
    jest.replaceProperty(publicEnv, "MEDIA_RESOLVER_ENDPOINT", CONTENT_DOMAIN);
    expect(toLoadableImageUrl(`ipfs://${CID_V0}`)).toBe(
      `${CONTENT_DOMAIN}/ipfs/${CID_V0}`
    );
  });

  it.each([
    null,
    undefined,
    "",
    "   ",
    "ipfs://not-a-cid",
    `ar://not-a-transaction`,
    "http://example.com/avatar.png",
    "data:image/png;base64,AAAA",
    "javascript:alert(1)",
    "blob:https://6529.io/0f0e0d0c",
    "avatar.png",
    "/avatar.png",
  ])("gives null for a value that isn't an https URL: %p", (value) => {
    expect(toLoadableImageUrl(value, RESOLVER)).toBeNull();
  });
});
