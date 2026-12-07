import {
  resolveIpfsUrl,
  resolveIpfsUrlSync,
} from "@/components/ipfs/IPFSContext";
import { publicEnv } from "@/config/env";

const originalEnv = { ...publicEnv };
const CID = "bafybeigdyrzt5sfp7udm7hu76mjts3sfb44oixwkw55rmpbc6g6wuigv3i";

beforeEach(() => {
  Object.assign(publicEnv, originalEnv);
});

describe("IPFS URL resolution", () => {
  it("resolves ipfs urls to gateway", () => {
    const url = resolveIpfsUrl(`ipfs://${CID}`);
    expect(url).toBe(`https://media.6529.io/ipfs/${CID}`);
  });

  it("resolves synchronously when needed", () => {
    expect(resolveIpfsUrlSync(`ipfs://${CID}`)).toBe(
      `https://media.6529.io/ipfs/${CID}`
    );
  });

  it("resolves a bare CID", () => {
    expect(resolveIpfsUrlSync(CID)).toBe(`https://media.6529.io/ipfs/${CID}`);
  });

  it.each(["/local/avatar.png", "data:image/png;base64,AAAA", "ipfs://bad"])(
    "returns a value it cannot resolve unchanged: %s",
    (value) => {
      expect(resolveIpfsUrlSync(value)).toBe(value);
    }
  );

  it("trims an https url", () => {
    expect(resolveIpfsUrlSync("  https://example.com/avatar.png ")).toBe(
      "https://example.com/avatar.png"
    );
  });

  it("normalizes ipfs.io urls back to the 6529 resolver", () => {
    expect(resolveIpfsUrlSync(`https://ipfs.io/ipfs/${CID}`)).toBe(
      `https://media.6529.io/ipfs/${CID}`
    );
  });

  it("uses the configured media resolver endpoint when provided", () => {
    publicEnv.MEDIA_RESOLVER_ENDPOINT = "https://media.test.6529.io/base";

    expect(resolveIpfsUrlSync(`https://ipfs.io/ipfs/${CID}?x=1#hash`)).toBe(
      `https://media.test.6529.io/base/ipfs/${CID}`
    );
  });

  it("does not require the legacy gateway endpoint to resolve media", () => {
    publicEnv.IPFS_GATEWAY_ENDPOINT = undefined;
    const url = resolveIpfsUrl(`ipfs://${CID}`);
    expect(url).toBe(`https://media.6529.io/ipfs/${CID}`);
  });
});
