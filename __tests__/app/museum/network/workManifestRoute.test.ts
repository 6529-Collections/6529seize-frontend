/**
 * @jest-environment node
 */
import type { Catalogue } from "@/lib/museum/catalogue/types";
import {
  WORK_HREF,
  workStandards,
} from "@/__tests__/lib/museum/catalogue/standardsFixture";

jest.mock("next/server", () => ({
  connection: jest.fn(async () => undefined),
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

// Imported after the mocks so the route reads the fake catalogue.
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { museumSiteOrigin } from "@/lib/museum/catalogue/siteOrigin";
import { GET } from "@/app/museum/network/works/[workId]/manifest.json/route";

const works: Record<string, { images: boolean }> = {
  "6529NM-W-0901": { images: true },
  "6529NM-W-0902": { images: false },
};

const catalogue = {
  workById: (id: string) =>
    id in works
      ? {
          id,
          href: WORK_HREF,
          proof: { subjectId: id },
        }
      : null,
  standardsFor: (subjectId: string) =>
    workStandards(works[subjectId]?.images ?? false),
} as unknown as Catalogue;

function get(workId: string) {
  return GET(
    new Request(`https://6529.io/museum/network/works/${workId}/manifest.json`),
    {
      params: Promise.resolve({ workId }),
    }
  );
}

beforeEach(() => {
  jest.mocked(getCatalogue).mockResolvedValue({ status: "ready", catalogue });
});

describe("GET /museum/network/works/[workId]/manifest.json", () => {
  it("serves the work's IIIF manifest to any origin", async () => {
    const response = await get("6529NM-W-0901");
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("content-type")).toBe(
      'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"'
    );
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    const manifest = await response.json();
    expect(manifest["@context"]).toBe(
      "http://iiif.io/api/presentation/3/context.json"
    );
    expect(manifest.type).toBe("Manifest");
    expect(manifest.id).toBe(`${museumSiteOrigin()}${WORK_HREF}/manifest.json`);
    expect(manifest.items).toHaveLength(1);
  });

  it("answers 404 for an unknown work and for a work without images", async () => {
    for (const workId of ["6529NM-W-9999", "6529NM-W-0902"]) {
      const response = await get(workId);
      expect(response.status).toBe(404);
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
    }
  });

  it("answers 503 when the registry cannot be read", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "read_failed" });
    const response = await get("6529NM-W-0901");
    expect(response.status).toBe(503);
  });
});
