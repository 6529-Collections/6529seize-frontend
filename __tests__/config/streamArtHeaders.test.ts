/** @jest-environment node */
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { publicEnvSchema } from "@/config/env.schema";
import { sharedConfig } from "@/config/nextConfig";
import { STREAM_ART_CONTENT_SECURITY_POLICY } from "@/config/streamArtHeaders";

const productionEnv = publicEnvSchema.parse({
  NODE_ENV: "production",
  BASE_ENDPOINT: "https://6529.io",
  API_ENDPOINT: "https://api.6529.io",
  ALLOWLIST_API_ENDPOINT: "https://allowlist-api.6529.io",
  IPFS_API_ENDPOINT: "https://api-ipfs.6529.io",
  IPFS_GATEWAY_ENDPOINT: "https://ipfs.6529.io",
});

const TOKEN = "0x0000000000000000000000000000000000000001";

function getResponse(path: string) {
  return unstable_getResponseFromNextConfig({
    url: `https://6529.io${path}`,
    nextConfig: sharedConfig(productionEnv, ""),
  });
}

describe("Stream art headers", () => {
  it.each([
    `/api/stream/art/${TOKEN}/1`,
    `/api/stream/art/${TOKEN}/1/`,
    `/api/stream/art/${TOKEN}/1?v=2`,
  ])(
    "replaces the site policy with a script-free sandbox on %s",
    async (path) => {
      const response = await getResponse(path);

      expect(response.headers.get("content-security-policy")).toBe(
        STREAM_ART_CONTENT_SECURITY_POLICY
      );
    }
  );

  it("allows neither scripts nor the site's own origin", () => {
    const directives = STREAM_ART_CONTENT_SECURITY_POLICY.split(";").map(
      (directive) => directive.trim()
    );

    expect(directives).toContain("default-src 'none'");
    expect(directives).toContain("sandbox");
    expect(STREAM_ART_CONTENT_SECURITY_POLICY).not.toContain("script");
    expect(STREAM_ART_CONTENT_SECURITY_POLICY).not.toContain("allow-");
  });

  it("leaves the site policy on the other Stream routes", async () => {
    const response = await getResponse("/api/stream/works");

    expect(response.headers.get("content-security-policy")).toContain(
      "script-src"
    );
  });
});
