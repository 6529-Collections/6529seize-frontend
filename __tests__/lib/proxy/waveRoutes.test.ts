/**
 * @jest-environment node
 */

import fs from "node:fs";
import path from "node:path";
import {
  hasMalformedWaveId,
  MALFORMED_WAVE_ROUTE,
} from "@/lib/proxy/waveRoutes";

const APP_DIR = path.join(process.cwd(), "app");
const WAVE_ID = "5f207393-5418-4a75-8738-e40edb44a94d";
// A wave's id on the 6529 chain: `0x` and 64 hex digits.
const CHAIN_WAVE_ID =
  "0x003e385713024eded2c39c1e3876d18acf6a05de935ea5a44215d1b930b77955";

function malformed(pathname: string, search = ""): boolean {
  return hasMalformedWaveId(pathname, new URLSearchParams(search));
}

function childDirectories(...segments: string[]): string[] {
  return fs
    .readdirSync(path.join(APP_DIR, ...segments), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en"));
}

describe("hasMalformedWaveId", () => {
  describe("thread routes", () => {
    it.each([
      "/waves/not-a-real-id",
      "/waves/123",
      "/waves/private-wave",
      "/waves/Create",
      "/waves/5f207393-5418-4a75-8738-e40edb44a94",
      "/waves/5f207393-5418-4a75-8738-e40edb44a94de",
      "/waves/5f207393541844a758738e40edb44a94d",
      "/waves/5f207393-5418-4a75-8738-e40edb44a94g",
      `/waves/${WAVE_ID}%2F`,
      `/waves/${WAVE_ID}%20`,
      `/waves/${WAVE_ID}%0A`,
      "/waves/%E0%A4%A",
      `/waves/${CHAIN_WAVE_ID.slice(0, -1)}`,
      `/waves/${CHAIN_WAVE_ID}0`,
      `/waves/${CHAIN_WAVE_ID.slice(0, -1)}g`,
      `/waves/${CHAIN_WAVE_ID.slice(2)}`,
      // A wallet address is `0x` and 40 hex digits, never a wave id.
      "/waves/0x0000000000000000000000000000000000000001",
      "/messages/not-a-real-id",
      "/messages/123",
      `/messages/${WAVE_ID}%2F`,
    ])("answers %s", (pathname) => {
      expect(malformed(pathname)).toBe(true);
    });

    it.each([
      `/waves/${WAVE_ID}`,
      `/waves/${WAVE_ID.toUpperCase()}`,
      "/waves/5F207393-5418-4a75-8738-E40EDB44A94D",
      "/waves/00000000-0000-4000-8000-000000000529",
      // Percent-encoded characters decode before the check, like route params.
      "/waves/%35f207393-5418-4a75-8738-e40edb44a94d",
      `/messages/${WAVE_ID}`,
      `/messages/${WAVE_ID.toUpperCase()}`,
      // Chain ids name native waves and redirect imported ones in the page.
      `/waves/${CHAIN_WAVE_ID}`,
      `/waves/0X${CHAIN_WAVE_ID.slice(2).toUpperCase()}`,
      `/messages/${CHAIN_WAVE_ID}`,
    ])("leaves %s to the app", (pathname) => {
      expect(malformed(pathname)).toBe(false);
    });

    it.each(["/waves/create", "/messages/create", "/messages/new"])(
      "leaves the static route %s to the app",
      (pathname) => {
        expect(malformed(pathname)).toBe(false);
      }
    );

    it("does not judge drop deep-link params on a valid wave", () => {
      expect(malformed(`/waves/${WAVE_ID}`, "drop=anything")).toBe(false);
      expect(malformed(`/waves/${WAVE_ID}`, "serialNo=abc&divider=x")).toBe(
        false
      );
      expect(malformed(`/messages/${WAVE_ID}`, "drop=not-a-uuid")).toBe(false);
    });

    it("still answers a malformed wave whatever its drop deep link says", () => {
      expect(malformed("/waves/not-a-real-id", `drop=${WAVE_ID}`)).toBe(true);
      expect(malformed("/messages/not-a-real-id", "serialNo=12")).toBe(true);
    });
  });

  // Decision routes, plus the legacy `competitions` segment they replaced.
  describe.each(["decisions", "competitions"])("%s routes", (segment) => {
    it.each([
      `/waves/not-a-real-id/${segment}`,
      `/waves/not-a-real-id/${segment}/new`,
      `/waves/not-a-real-id/${segment}/alpha`,
      // `create` is only exempt on the thread route itself.
      `/waves/create/${segment}`,
      `/waves/create/${segment}/alpha`,
      `/waves/${WAVE_ID}%2F/${segment}`,
    ])("answers %s", (pathname) => {
      expect(malformed(pathname)).toBe(true);
    });

    it.each([
      `/waves/${WAVE_ID}/${segment}`,
      `/waves/${WAVE_ID}/${segment}/new`,
      `/waves/${WAVE_ID}/${segment}/${WAVE_ID}`,
      `/waves/${CHAIN_WAVE_ID}/${segment}`,
      `/waves/${CHAIN_WAVE_ID}/${segment}/${CHAIN_WAVE_ID}`,
      // Decision ids are resolved client-side and opaque to proxy: the
      // E2E sandbox serves ids such as `alpha`.
      `/waves/${WAVE_ID}/${segment}/alpha`,
    ])("leaves %s to the app", (pathname) => {
      expect(malformed(pathname)).toBe(false);
    });
  });

  describe("legacy ?wave= links", () => {
    it.each([
      ["/waves", "wave=not-a-real-id"],
      ["/waves", "wave=123&serialNo=4"],
      ["/waves", "wave=%20"],
      ["/waves", `wave=${WAVE_ID}%2F`],
      ["/waves", `wave=not-a-real-id&wave=${WAVE_ID}`],
      ["/messages", "wave=not-a-real-id"],
      ["/messages", "wave=%E0%A4%A"],
    ])("answers %s?%s", (pathname, search) => {
      expect(malformed(pathname, search)).toBe(true);
    });

    it.each([
      ["/waves", ""],
      ["/waves", "wave="],
      ["/waves", "tab=chat"],
      ["/waves", `wave=${WAVE_ID}`],
      ["/waves", `wave=${WAVE_ID}&serialNo=4&divider=1`],
      ["/waves", `wave=${WAVE_ID}&wave=not-a-real-id`],
      ["/waves", "drop=not-a-uuid"],
      ["/messages", ""],
      ["/messages", `wave=${WAVE_ID}`],
      ["/waves", `wave=${CHAIN_WAVE_ID}`],
      ["/messages", "create=dm"],
    ])("leaves %s?%s to the app", (pathname, search) => {
      expect(malformed(pathname, search)).toBe(false);
    });
  });

  describe("other routes", () => {
    it.each([
      ["/", ""],
      ["/the-memes/1", ""],
      ["/punk6529", "wave=not-a-real-id"],
      ["/network/wave-score", "wave=not-a-real-id"],
      // Redirected by proxy itself, so the destination answers.
      ["/my-stream", "wave=not-a-real-id"],
      ["/api/waves/not-a-real-id", ""],
      ["/api/og-metadata/waves/not-a-real-id", ""],
      ["/waves/not-a-real-id/members", ""],
      ["/messages/not-a-real-id/extra", ""],
      ["/waves//decisions", ""],
      ["/waves//competitions", ""],
      ["/waves//not-a-real-id", ""],
      ["/wavesx/not-a-real-id", ""],
      ["/messagesx/not-a-real-id", ""],
      ["/waves/create/extra", ""],
    ])("ignores %s?%s", (pathname, search) => {
      expect(malformed(pathname, search)).toBe(false);
    });
  });
});

// The patterns above spell out the route shapes under `[wave]`. A route added
// beside or below them would be answered as a malformed wave id (a new static
// sibling) or skip the check entirely (a new nested shape) until the policy in
// lib/proxy/waveRoutes.ts is updated to match.
describe("wave route tree", () => {
  it("covers the known static siblings of [wave]", () => {
    expect(childDirectories("waves")).toEqual(["[wave]", "create"]);
    expect(childDirectories("messages")).toEqual([
      "[wave]",
      "create",
      "encrypted",
      "new",
    ]);
  });

  it("has only the routes the wave-id policy knows below [wave]", () => {
    expect(childDirectories("waves", "[wave]")).toEqual(["decisions"]);
    expect(childDirectories("waves", "[wave]", "decisions")).toEqual([
      "[decision]",
    ]);
    expect(
      childDirectories("waves", "[wave]", "decisions", "[decision]")
    ).toEqual([]);
    expect(childDirectories("messages", "[wave]")).toEqual([]);
  });

  it("never answers the static create routes", () => {
    for (const family of ["waves", "messages"]) {
      expect(malformed(`/${family}/create`)).toBe(false);
    }
  });
});

// Proxy rewrites malformed wave links to this route so the branded not-found
// page renders with a real 404. A `loading.tsx` or layout `Suspense` above its
// page would stream a shell first and commit a 200, so none may sit there.
describe("malformed wave route", () => {
  const routeDirectory = path.join(
    APP_DIR,
    ...MALFORMED_WAVE_ROUTE.split("/").filter(Boolean)
  );

  function streamingBoundaries(): string[] {
    const boundaries: string[] = [];
    for (const directory of [APP_DIR, routeDirectory]) {
      if (fs.existsSync(path.join(directory, "loading.tsx"))) {
        boundaries.push(path.join(directory, "loading.tsx"));
      }
      for (const file of ["layout.tsx", "template.tsx"]) {
        const filePath = path.join(directory, file);
        if (
          fs.existsSync(filePath) &&
          /<Suspense[\s>]/u.test(fs.readFileSync(filePath, "utf8"))
        ) {
          boundaries.push(filePath);
        }
      }
    }
    return boundaries;
  }

  it("has a page that calls notFound()", () => {
    const page = fs.readFileSync(path.join(routeDirectory, "page.tsx"), "utf8");
    expect(page).toMatch(/\bnotFound\(\)/u);
  });

  it("has no streaming boundary above its page", () => {
    expect(streamingBoundaries()).toEqual([]);
  });

  it("is never itself answered as a malformed wave id", () => {
    expect(malformed(MALFORMED_WAVE_ROUTE)).toBe(false);
    expect(malformed(MALFORMED_WAVE_ROUTE, "wave=not-a-real-id")).toBe(false);
  });

  it("cannot shadow a profile handle", () => {
    const segment = MALFORMED_WAVE_ROUTE.slice(1);
    expect(segment).not.toMatch(/^\w{3,15}$/);
  });
});
