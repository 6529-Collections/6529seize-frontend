/** @jest-environment node */
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { publicKeyToAddress } from "viem/accounts";

import type {
  BucketLocation,
  BucketObject,
} from "@/lib/validator-page/releasesBucket";

import { signFeed, TEST_FEED_SIGNING_KEY } from "../validator-page/feedSigning";

const DESKTOP_DOMAIN = "6529 Desktop releases v1";
const mockRead = jest.fn<Promise<BucketObject>, [BucketLocation, string]>();
const mockPresign = jest.fn(
  async (
    location: BucketLocation,
    key: string,
    options: { responseParams?: Record<string, string> }
  ) =>
    `https://${location.bucket}.example/${key}?${new URLSearchParams(options.responseParams ?? {}).toString()}`
);
let mockUserAgent = "";

jest.mock("@/lib/validator-page/releasesBucket", () => ({
  ...jest.requireActual("@/lib/validator-page/releasesBucket"),
  readBucketObject: (location: BucketLocation, key: string) =>
    mockRead(location, key),
  presignBucketObject: (
    location: BucketLocation,
    key: string,
    options: { responseParams?: Record<string, string> }
  ) => mockPresign(location, key, options),
}));
jest.mock("@/lib/desktop-releases/signingKeys", () => ({
  ...jest.requireActual("@/lib/desktop-releases/signingKeys"),
  DESKTOP_RELEASE_LIST_KEYS: [
    jest.requireActual("../validator-page/feedSigning").TEST_FEED_SIGNING_KEY,
  ],
}));
jest.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "user-agent": mockUserAgent }),
}));
jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  connection: async () => undefined,
}));

import { GET as download } from "@/app/desktop/download/[...path]/route";
import DesktopGuideRoute, {
  metadata as guideMetadata,
} from "@/app/desktop/guide/page";
import DesktopKnownIssuesRoute, {
  metadata as knownIssuesMetadata,
} from "@/app/desktop/known-issues/page";
import DesktopRoute, { metadata as downloadMetadata } from "@/app/desktop/page";
import { GET as getList } from "@/app/desktop/releases.json/route";
import DesktopReleasesRoute, {
  metadata as releasesMetadata,
} from "@/app/desktop/releases/page";
import { resetDesktopReleaseListCacheForTests } from "@/lib/desktop-releases/releaseList";

const SIGNING_KEYS = jest.requireActual<
  typeof import("@/lib/desktop-releases/signingKeys")
>("@/lib/desktop-releases/signingKeys");

const hash = (digit: string) => digit.repeat(64);
const SETUP = "6529-Desktop_0.1.0-rc.2_windows-x64-setup.exe";
const DMG = "6529-Desktop_0.1.0-rc.2_macos-arm64.dmg";
const RC1_SETUP = "6529-Desktop_0.1.0-rc.1_windows-x64-setup.exe";
/**
 * Any wording about editing an entry ("edit an entry", "editing entries",
 * "entry edits"). 6529.io takes no edit of an entry once its wave moves, so
 * the Desktop pages never send people to the browser for one.
 */
const ENTRY_EDIT =
  /\bedit(?:ing|s)?\s+(?:an?\s+|the\s+|your\s+)?entr(?:y|ies)\b|\bentr(?:y|ies)\s+edit/i;
const RC6_SETUP = "6529-Desktop_0.1.0-rc.6_windows-x64-setup.exe";
const RC6_ARM_DMG = "6529-Desktop_0.1.0-rc.6_macos-arm64.dmg";
const APPIMAGE = "6529-Desktop_0.1.0-rc.6_linux-x86_64.AppImage";
const UNIVERSAL_DMG = "6529-Desktop_0.1.0-rc.6_macos-universal.dmg";

/** A list in the shape 6529 Desktop's release tool writes; values made up. */
const TEST_LIST = {
  format: 1,
  sequence: 1_794_700_000,
  published: "2026-11-16T15:00:00Z",
  download_page: "https://6529.io/desktop",
  releases: [
    {
      version: "0.1.0-rc.1",
      channel: "test",
      date: "2026-11-14",
      commit: "b".repeat(40),
      notes: "First signed build.",
      notes_url: "https://6529.io/desktop/releases#0.1.0-rc.1",
      files: [
        {
          name: "6529-Desktop_0.1.0-rc.1_windows-x64-setup.exe",
          size: 85_000_000,
          sha256: hash("7"),
        },
      ],
    },
    {
      version: "0.1.0-rc.2",
      channel: "test",
      date: "2026-11-16",
      commit: "c".repeat(40),
      notes: "Second signed build.",
      notes_url: "https://6529.io/desktop/releases#0.1.0-rc.2",
      files: [
        { name: DMG, size: 161_234_567, sha256: hash("1") },
        { name: SETUP, size: 86_012_345, sha256: hash("2") },
        { name: "SHA256SUMS", size: 291, sha256: hash("3") },
        { name: "release.json", size: 5_081, sha256: hash("4") },
      ],
    },
  ],
};

/** TEST_LIST with a newer release, 0.1.0-rc.6, holding these files. */
function listWithNewest(
  files: { name: string; size: number; sha256: string }[]
) {
  return {
    ...TEST_LIST,
    releases: [
      ...TEST_LIST.releases,
      {
        version: "0.1.0-rc.6",
        channel: "test",
        date: "2026-12-14",
        commit: "d".repeat(40),
        notes: "Sixth signed build.",
        notes_url: "https://6529.io/desktop/releases#0.1.0-rc.6",
        files,
      },
    ],
  };
}

const LINUX_LIST = listWithNewest([
  { name: RC6_ARM_DMG, size: 215_000_000, sha256: hash("5") },
  { name: RC6_SETUP, size: 87_000_000, sha256: hash("6") },
  { name: APPIMAGE, size: 180_000_000, sha256: hash("8") },
  { name: "SHA256SUMS", size: 400, sha256: hash("9") },
]);

/** rc.6 as the release tool writes it: the universal image twice. */
const UNIVERSAL_LIST = listWithNewest([
  { name: RC6_ARM_DMG, size: 215_000_000, sha256: hash("5") },
  { name: UNIVERSAL_DMG, size: 215_000_000, sha256: hash("5") },
  { name: RC6_SETUP, size: 87_000_000, sha256: hash("6") },
  { name: "SHA256SUMS", size: 400, sha256: hash("9") },
]);

const WINDOWS_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const MAC_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const LINUX_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const LINUX_ARM_UA =
  "Mozilla/5.0 (X11; Linux aarch64; rv:133.0) Gecko/20100101 Firefox/133.0";
const PHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const NO_LINUX = "There is no Linux version yet. It comes later.";
const MAC_CAVEAT =
  "If your Mac runs a macOS version earlier than 13.5 and a release of 6529 Desktop you installed works on it, that release can install a newer one by itself, and macOS then does not open the new version.";
const NOTICE = "6529 Desktop is a test release";
const NOT_OUT_YET =
  "No release is published yet. When one is, its downloads appear here.";
const UNAVAILABLE =
  "The release list could not be loaded. Reload the page in a minute.";

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const listBytes = (list: unknown) =>
  new TextEncoder().encode(`${JSON.stringify(list)}\n`);

function storeHolds(list: Uint8Array, signature: Uint8Array) {
  const body = new TextEncoder().encode(
    JSON.stringify({ version: 1, list: b64(list), signature: b64(signature) })
  );
  mockRead.mockResolvedValue({
    state: "found",
    body,
    etag: '"bundle"',
    lastModified: null,
  });
}

function storeHasSignedList(list: unknown = TEST_LIST) {
  const bytes = listBytes(list);
  storeHolds(
    bytes,
    signFeed(bytes, TEST_FEED_SIGNING_KEY.address, DESKTOP_DOMAIN)
  );
}

/** The title and the words a files table shows beside a file name. */
function fileWords(html: string, name: string): string[] {
  const $ = load(html);
  const cell = $("td")
    .filter((_, element) => $(element).children("span").eq(2).text() === name)
    .first();
  return cell
    .children("span")
    .slice(0, 2)
    .map((_, element) => $(element).text())
    .get();
}

/** The check commands the page lists for a system. */
function checkCommands(html: string, system: string): string[] {
  const $ = load(html);
  return $("li")
    .filter(
      (_, element) => $(element).children("span").first().text() === system
    )
    .find("code")
    .map((_, element) => $(element).text())
    .get();
}

/** Every path the page links under /desktop/download. */
function downloadLinks(html: string): string[] {
  return [...html.matchAll(/href="(\/desktop\/download\/[^"]+)"/g)].map(
    (match) => match[1] ?? ""
  );
}

async function renderAll(): Promise<string[]> {
  return [
    renderToStaticMarkup(await DesktopRoute()),
    renderToStaticMarkup(await DesktopGuideRoute()),
    renderToStaticMarkup(await DesktopKnownIssuesRoute()),
    renderToStaticMarkup(await DesktopReleasesRoute()),
  ];
}

function fetchDownload(...path: string[]): Promise<Response> {
  return download(new Request("https://6529.io/desktop/download/x"), {
    params: Promise.resolve({ path }),
  });
}

describe("the 6529 Desktop release key", () => {
  it("is the Desktop key, and its address is the one the signature names", () => {
    const keys = SIGNING_KEYS.DESKTOP_RELEASE_LIST_KEYS;
    expect(keys).toHaveLength(1);
    expect(publicKeyToAddress(`0x${keys[0]!.publicKey}`)).toBe(
      keys[0]!.address
    );
    expect(keys[0]!.address).toBe("0xf91Ed41FE48448395Ac484f678a2E52fA922d055");
    expect(SIGNING_KEYS.DESKTOP_RELEASE_LIST_DOMAIN).toBe(DESKTOP_DOMAIN);
  });
});

describe("the /desktop pages", () => {
  const savedBucket = process.env["DESKTOP_RELEASES_BUCKET"];

  beforeEach(() => {
    resetDesktopReleaseListCacheForTests();
    mockRead.mockReset();
    mockPresign.mockClear();
    mockUserAgent = WINDOWS_UA;
    process.env["DESKTOP_RELEASES_BUCKET"] = "desktop-releases";
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (savedBucket === undefined) {
      delete process.env["DESKTOP_RELEASES_BUCKET"];
    } else {
      process.env["DESKTOP_RELEASES_BUCKET"] = savedBucket;
    }
  });

  it("say on every page, under its title, that this is a test release", async () => {
    storeHasSignedList();
    for (const html of await renderAll()) {
      const notice = html.indexOf(NOTICE);
      expect(notice).toBeGreaterThan(html.indexOf("<h1"));
      expect(notice).toBeLessThan(html.indexOf("<h1") + 2_000);
      expect(html).toContain('href="/desktop/known-issues"');
    }
  });

  it("stay out of search engines", () => {
    for (const metadata of [
      downloadMetadata,
      guideMetadata,
      knownIssuesMetadata,
      releasesMetadata,
    ]) {
      expect(metadata.robots).toMatchObject({ index: false, follow: false });
    }
  });

  it("read the built-in bucket, and offer nothing before a list is published", async () => {
    delete process.env["DESKTOP_RELEASES_BUCKET"];
    mockRead.mockResolvedValue({ state: "missing" });
    const [page, guide, , releases] = await renderAll();
    expect(page).toContain(NOT_OUT_YET);
    expect(page).toContain(">Test release<");
    expect(page).not.toContain("All files");
    expect(page).toContain("There is no Linux version yet. It comes later.");
    expect(downloadLinks(page!)).toEqual([]);
    // The guide still reads, and describes the files instead of naming them.
    expect(guide).toContain("the Windows installer you downloaded");
    expect(guide).toContain("the Mac disk image you downloaded");
    expect(guide).not.toContain("&lt;version&gt;");
    expect(releases).toContain("No release is published yet.");
    expect(mockRead).toHaveBeenCalledWith(
      { bucket: "6529-desktop-releases-06c6aa2e", region: "us-east-1" },
      "feed/releases.bundle.json"
    );
    const missing = await fetchDownload(SETUP);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe(
      "There is no file to download at this address. Find the current release on the 6529 Desktop download page: https://6529.io/desktop" +
        String.fromCharCode(10)
    );
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it("say there is no release yet while the bucket holds no list", async () => {
    mockRead.mockResolvedValue({ state: "missing" });
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain(NOT_OUT_YET);
    expect(downloadLinks(html)).toEqual([]);
  });

  it.each([
    [
      "signed under the validator's domain",
      () => {
        const bytes = listBytes(TEST_LIST);
        storeHolds(bytes, signFeed(bytes));
      },
    ],
    [
      "signed by a key the site doesn't trust",
      () => {
        const bytes = listBytes(TEST_LIST);
        storeHolds(
          bytes,
          signFeed(bytes, `0x${"11".repeat(20)}`, DESKTOP_DOMAIN)
        );
      },
    ],
    [
      "whose signature is over another list",
      () => {
        const bytes = listBytes(TEST_LIST);
        storeHolds(
          bytes,
          signFeed(
            listBytes({ ...TEST_LIST, sequence: 1 }),
            undefined,
            DESKTOP_DOMAIN
          )
        );
      },
    ],
    [
      "of another format",
      () => storeHasSignedList({ ...TEST_LIST, format: 2 }),
    ],
    [
      "the bucket can't be read",
      () =>
        mockRead.mockResolvedValue({
          state: "error",
          reason: "S3 answered 500",
        }),
    ],
  ])("offer nothing for a list %s", async (_name, setUp) => {
    setUp();
    const [page, , , releases] = await renderAll();
    expect(page).toContain(UNAVAILABLE);
    expect(page).toContain('role="alert"');
    expect(page).toContain("Reload</a>");
    expect(releases).toContain(UNAVAILABLE);
    expect(downloadLinks(page!)).toEqual([]);
    expect(downloadLinks(releases!)).toEqual([]);
    expect((await fetchDownload(SETUP)).status).toBe(503);
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it("offer the newest release, Windows first for a Windows visitor", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain("Test release 0.1.0-rc.2");
    expect(html).toContain(`aria-label="Download for Windows: ${SETUP}"`);
    expect(html).toContain("Windows, 64-bit Intel or AMD · 86.0 MB");
    expect(html.indexOf("Download for Windows")).toBeLessThan(
      html.indexOf("Also available:")
    );
    expect(html).toContain(`aria-label="Download for Mac: ${DMG}"`);
    const links = downloadLinks(html);
    expect(
      links.every((link) => link.startsWith("/desktop/download/0.1.0-rc.2/"))
    ).toBe(true);
    expect(html).not.toContain("0.1.0-rc.1");
    expect(html).toContain("Second signed build.");
  });

  it("offer the Mac app first for a Mac visitor", async () => {
    mockUserAgent = MAC_UA;
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain(
      "Mac with Apple silicon, macOS 13.5 or later · 161.2 MB"
    );
    expect(html.indexOf("Download for Mac")).toBeLessThan(
      html.indexOf("Also available:")
    );
  });

  it("offer both installers to a visitor on another system", async () => {
    mockUserAgent = LINUX_UA;
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).not.toContain("Also available:");
    expect(html).toContain("Download for Windows");
    expect(html).toContain("Download for Mac");
    expect(html).toContain("There is no Linux version yet. It comes later.");
  });

  it("tell a phone visitor which computers it runs on", async () => {
    mockUserAgent = PHONE_UA;
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain(
      "6529 Desktop is for Windows (64-bit, Intel or AMD) and Macs (Apple silicon) with macOS 13.5 or later. On a phone or tablet, use 6529.io in your browser. There is no Linux version yet; it comes later."
    );
    expect(html).toContain("Download for Windows");
    expect(html).toContain("Download for Mac");
  });

  it("name the systems in the lead and the facts, Linux only once a release lists it", async () => {
    storeHasSignedList();
    const before = renderToStaticMarkup(await DesktopRoute());
    expect(before).toContain(
      "The 6529.io experience as an app for Windows (64-bit) and macOS (Apple silicon)."
    );
    expect(before).toContain(
      "Windows (64-bit, Intel or AMD) and Macs (Apple silicon) with macOS 13.5 or later. Linux comes later."
    );
    expect(before).not.toContain("Download for Linux");
    expect(before).not.toContain("sha256sum");
    expect(before).toContain(
      "The app tells you when a newer version is published and can install it itself. You can also download the newest release from this page."
    );

    resetDesktopReleaseListCacheForTests();
    storeHasSignedList(LINUX_LIST);
    const after = renderToStaticMarkup(await DesktopRoute());
    expect(after).toContain(
      "The 6529.io experience as an app for Windows (64-bit), macOS (Apple silicon), and Linux (64-bit)."
    );
    expect(after).toContain(
      "Windows (64-bit, Intel or AMD), Macs (Apple silicon) with macOS 13.5 or later, and 64-bit Linux (Intel or AMD), without calls."
    );
    expect(after).not.toContain(NO_LINUX);
    expect(after).not.toContain("Linux comes later");
    expect(after).toContain(
      "On Windows and Mac, the app tells you when a newer version is published and can install it itself. On Linux it only tells you, and you download the new version from this page."
    );
  });

  it("offer the Linux AppImage first to a Linux visitor once a release lists it", async () => {
    mockUserAgent = LINUX_UA;
    storeHasSignedList();
    const before = load(renderToStaticMarkup(await DesktopRoute()));
    expect(
      before("p").filter((_, element) =>
        before(element).text().startsWith("The Linux version has no calls")
      )
    ).toHaveLength(0);
    expect(
      before("p").filter((_, element) => before(element).text() === NO_LINUX)
    ).toHaveLength(1);

    resetDesktopReleaseListCacheForTests();
    storeHasSignedList(LINUX_LIST);
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain("Test release 0.1.0-rc.6");
    expect(html).toContain(`aria-label="Download for Linux: ${APPIMAGE}"`);
    expect(html).toContain(
      "Linux, 64-bit Intel or AMD, without calls · 180.0 MB"
    );
    expect(html.indexOf("Download for Linux")).toBeLessThan(
      html.indexOf("Also available:")
    );
    expect(html.indexOf("Also available:")).toBeLessThan(
      html.indexOf("Download for Windows")
    );
    const $ = load(html);
    const note = $("p").filter((_, element) =>
      $(element).text().startsWith("The Linux version has no calls")
    );
    expect(note).toHaveLength(1);
    expect(note.text()).toBe(
      "The Linux version has no calls, and it does not install updates itself. The guide shows how to start it and what it needs."
    );
    expect(note.find("a")).toHaveLength(1);
    expect(note.find("a").attr("href")).toBe("/desktop/guide");
    expect(note.find("a").text()).toBe("guide");
    expect(html).not.toContain(NO_LINUX);
  });

  it("keep Windows and Mac first for an ARM Linux visitor, and say what the AppImage needs", async () => {
    mockUserAgent = LINUX_ARM_UA;
    storeHasSignedList(LINUX_LIST);
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html.indexOf("Download for Windows")).toBeLessThan(
      html.indexOf("Also available:")
    );
    expect(html.indexOf("Also available:")).toBeLessThan(
      html.indexOf("Download for Linux")
    );
    expect(html).toContain(
      "The Linux version runs on 64-bit Intel or AMD processors (x86-64) only."
    );
  });

  it("offer Linux under the other downloads to Windows and phone visitors", async () => {
    storeHasSignedList(LINUX_LIST);
    const windows = renderToStaticMarkup(await DesktopRoute());
    expect(windows.indexOf("Also available:")).toBeLessThan(
      windows.indexOf("Download for Linux")
    );
    expect(windows).not.toContain("The Linux version has no calls");
    mockUserAgent = PHONE_UA;
    const phone = renderToStaticMarkup(await DesktopRoute());
    expect(phone).toContain(
      "6529 Desktop is for Windows (64-bit, Intel or AMD), Macs (Apple silicon) with macOS 13.5 or later, and 64-bit Linux (Intel or AMD), without calls. On a phone or tablet, use 6529.io in your browser."
    );
    expect(phone).not.toContain("it comes later");
  });

  it("show how to check the AppImage, and that it is not code-signed", async () => {
    storeHasSignedList(LINUX_LIST);
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(checkCommands(html, "Linux, in a terminal")).toEqual([
      `sha256sum ${APPIMAGE}`,
    ]);
    expect(html).toContain(
      "Linux: the AppImage is not code-signed. Check its SHA-256 before you open it."
    );
    expect(html).toContain(
      "6529 Collection LLC on Windows; Apple Developer ID, notarized, on Mac; none on Linux"
    );
    expect(html).toContain("App (.AppImage)");
    expect(html).toContain(`title="${hash("8")}"`);
    expect(html).toContain(
      `href="/desktop/download/0.1.0-rc.6/${encodeURIComponent(APPIMAGE)}"`
    );
  });

  it("add the Linux install, update and uninstall steps to the guide once a release lists Linux", async () => {
    storeHasSignedList();
    const before = renderToStaticMarkup(await DesktopGuideRoute());
    expect(before).not.toContain("Install on Linux");
    expect(before).toContain("on Windows or a Mac, with what to check");
    expect(before).toContain(
      "Windows (64-bit, Intel or AMD) and Macs (Apple silicon) with macOS 13.5 or later. Linux comes later."
    );

    resetDesktopReleaseListCacheForTests();
    storeHasSignedList(LINUX_LIST);
    const html = renderToStaticMarkup(await DesktopGuideRoute());
    expect(html).toContain("on Windows, a Mac or Linux, with what to check");
    expect(html).toContain("Install on Linux");
    expect(html).toContain("sudo apt install libfuse2</code> on 22.04");
    expect(html).toContain(
      "sudo apt install libfuse2t64</code> on 24.04 and later"
    );
    expect(html).toContain(`chmod +x ${APPIMAGE}`);
    expect(html).toContain(
      "To sign in, 6529 Desktop needs a running credential store that offers Secret Service, such as GNOME Keyring or KWallet. Without one, you cannot sign in."
    );
    expect(html).toContain(
      "On Linux, 6529 Desktop does not install updates itself."
    );
    expect(html).toContain("quit 6529 Desktop, then delete the AppImage file.");
    // The Linux section comes after the Mac one and before signing in.
    expect(html.indexOf("Install on a Mac")).toBeLessThan(
      html.indexOf("Install on Linux")
    );
    expect(html.indexOf("Install on Linux")).toBeLessThan(
      html.indexOf(">Sign in<")
    );
    expect(html).not.toContain("Linux comes later");
  });

  it("offer the universal Mac image, for Apple silicon and Intel, once a release lists it", async () => {
    mockUserAgent = MAC_UA;
    storeHasSignedList(UNIVERSAL_LIST);
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain(`aria-label="Download for Mac: ${UNIVERSAL_DMG}"`);
    expect(html).toContain(
      "Mac (Apple silicon and Intel), macOS 13.5 or later · 215.0 MB"
    );
    expect(html.indexOf("Download for Mac")).toBeLessThan(
      html.indexOf("Also available:")
    );
    expect(fileWords(html, UNIVERSAL_DMG)).toEqual([
      "Mac",
      "App (.dmg), Apple silicon and Intel",
    ]);
    expect(fileWords(html, RC6_ARM_DMG)).toEqual([
      "Mac",
      "The same disk image under its earlier name, for updates from earlier versions",
    ]);
    expect(html).not.toContain(`aria-label="Download for Mac: ${RC6_ARM_DMG}"`);
    expect(html).not.toContain("Mac with Apple silicon");
    expect(html).toContain(`shasum -a 256 ${UNIVERSAL_DMG}`);
    expect(html).not.toContain(`shasum -a 256 ${RC6_ARM_DMG}`);
    expect(html).toContain(
      "The 6529.io experience as an app for Windows (64-bit) and macOS (Apple silicon and Intel)."
    );
    expect(html).toContain(
      "Windows (64-bit, Intel or AMD) and Macs (Apple silicon or Intel) with macOS 13.5 or later. Linux comes later."
    );
    // The copy under the Apple silicon name is listed and handed out, and
    // said to be the same image.
    expect(html).toContain(
      "The same disk image under its earlier name, for updates from earlier versions"
    );
    for (const name of [UNIVERSAL_DMG, RC6_ARM_DMG]) {
      expect(html).toContain(
        `href="/desktop/download/0.1.0-rc.6/${encodeURIComponent(name)}"`
      );
    }
  });

  it("call an Apple silicon image that is not the universal one's copy what it is", async () => {
    storeHasSignedList(
      listWithNewest([
        { name: RC6_ARM_DMG, size: 150_000_000, sha256: hash("a") },
        { name: UNIVERSAL_DMG, size: 215_000_000, sha256: hash("5") },
      ])
    );
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toContain("App (.dmg), Apple silicon only");
    expect(html).not.toContain("The same disk image under its earlier name");
  });

  it("name the universal image in the guide and lift the Apple silicon limit in the known issues", async () => {
    storeHasSignedList(UNIVERSAL_LIST);
    const guide = renderToStaticMarkup(await DesktopGuideRoute());
    expect(guide).toContain(UNIVERSAL_DMG);
    expect(guide).not.toContain(RC6_ARM_DMG);
    expect(guide).toContain(
      "Windows (64-bit, Intel or AMD) and Macs (Apple silicon or Intel) with macOS 13.5 or later. Linux comes later."
    );
    const issues = renderToStaticMarkup(
      await DesktopKnownIssuesRoute()
    ).replaceAll("&#x27;", "'");
    expect(issues).toContain("8. Macs need macOS 13.5 or later");
    expect(issues).toContain(
      "The Mac app runs on Macs with Apple silicon or Intel, with macOS 13.5 or later."
    );
    expect(issues).toContain(MAC_CAVEAT);
    expect(issues).not.toContain("Macs with Apple silicon only");
    expect(issues).toContain(NO_LINUX);
  });

  it("say on every Mac release what to do on a macOS older than 13.5, naming no release", async () => {
    for (const list of [TEST_LIST, LINUX_LIST, UNIVERSAL_LIST]) {
      resetDesktopReleaseListCacheForTests();
      storeHasSignedList(list);
      const issues = renderToStaticMarkup(await DesktopKnownIssuesRoute());
      const entry = issues.slice(
        issues.lastIndexOf(">8. "),
        issues.lastIndexOf(">Coming from 6529 Desktop Classic<")
      );
      expect(entry).toContain("macOS 13.5 or later");
      expect(entry).toContain(MAC_CAVEAT);
      expect(entry).toMatch(
        /turn off <strong[^>]*>Install updates automatically<\/strong>\./
      );
      expect(entry).toContain(
        "If it has already happened, update macOS to 13.5 or later."
      );
      // The updater installs the newest release, so no release is named,
      // and no older minimum is claimed.
      expect(entry).not.toMatch(/0\.1\.0-rc|macOS 12/);
    }
  });

  it("tell Apple silicon images from universal ones in the release history", async () => {
    storeHasSignedList(UNIVERSAL_LIST);
    const html = renderToStaticMarkup(await DesktopReleasesRoute());
    const rc6 = html.slice(
      html.indexOf('id="0.1.0-rc.6"'),
      html.indexOf('id="0.1.0-rc.2"')
    );
    const rc2 = html.slice(
      html.indexOf('id="0.1.0-rc.2"'),
      html.indexOf('id="0.1.0-rc.1"')
    );
    expect(rc6).toContain(UNIVERSAL_DMG);
    expect(rc6).toContain("App (.dmg), Apple silicon and Intel");
    expect(rc6).toContain(
      "The same disk image under its earlier name, for updates from earlier versions"
    );
    expect(rc2).toContain(DMG);
    expect(rc2).toContain("App (.dmg), Apple silicon only");
    expect(rc2).not.toContain("Apple silicon and Intel");
  });

  it("keep the Apple silicon words while the newest release has no universal image", async () => {
    storeHasSignedList(LINUX_LIST);
    const page = renderToStaticMarkup(await DesktopRoute());
    expect(page).toContain(`aria-label="Download for Mac: ${RC6_ARM_DMG}"`);
    expect(page).not.toContain("Intel)");
    const issues = renderToStaticMarkup(await DesktopKnownIssuesRoute());
    expect(issues).not.toContain("8. Macs need macOS 13.5 or later");
    expect(issues).toContain(
      "Macs with Apple silicon only, macOS 13.5 or later"
    );
  });

  it("say in the known issues what the Linux version lacks once a release lists it", async () => {
    /** Entry 7: its heading, and the links in it up to entry 8. */
    const entry7 = (page: string) => {
      const $ = load(page);
      const heading = $("article h3").filter((_, element) =>
        $(element).text().startsWith("7. ")
      );
      const body = heading.nextUntil("h3");
      return {
        count: heading.length,
        title: heading.text(),
        links: body
          .find("a")
          .map((_, element) => $(element).attr("href"))
          .get(),
      };
    };
    storeHasSignedList();
    expect(
      entry7(renderToStaticMarkup(await DesktopKnownIssuesRoute()))
    ).toEqual({ count: 1, title: "7. No Linux version yet", links: [] });

    resetDesktopReleaseListCacheForTests();
    storeHasSignedList(LINUX_LIST);
    const html = renderToStaticMarkup(await DesktopKnownIssuesRoute());
    expect(entry7(html)).toEqual({
      count: 1,
      title: "7. Linux: no calls, and updates by hand",
      links: ["https://6529.io/desktop", "https://6529.io/desktop"],
    });
    expect(html).toContain("7. Linux: no calls, and updates by hand");
    expect(html).toContain("The Linux version has no calls.");
    expect(html).toContain(
      "It needs a 64-bit Intel or AMD processor (x86-64) and glibc 2.35 or later, as in Ubuntu 22.04, Debian 12 and Fedora 36 or later."
    );
    expect(html).toContain("AppImages need FUSE 2: on Ubuntu, install <code");
    expect(html).toMatch(
      /libfuse2<\/code> on 22\.04, or <code[^>]*>libfuse2t64<\/code> on 24\.04 and later/
    );
    expect(html).not.toMatch(/\bmay not\b/);
    expect(html).not.toContain(NO_LINUX);
    const headings = [...html.matchAll(/<h3[^>]*>(?:<[^>]+>)*\s*(\d+)\./g)].map(
      (match) => Number(match[1])
    );
    expect(headings).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("show the release's version, date and signer beside the downloads", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(html).toMatch(/Version<\/dt><dd[^>]*><span[^>]*>0\.1\.0-rc\.2</);
    expect(html).toMatch(/Published<\/dt><dd[^>]*>November 16, 2026</);
    expect(html).toContain("6529 Collection LLC on Windows");
  });

  it("list every file with its SHA-256, how to check one, and the list's key", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopRoute());
    expect(fileWords(html, DMG)).toEqual([
      "Mac",
      "App (.dmg), Apple silicon only",
    ]);
    expect(fileWords(html, SETUP)).toEqual([
      "Windows",
      "Installer (setup.exe)",
    ]);
    for (const file of TEST_LIST.releases[1]!.files) {
      expect(html).toContain(
        `href="/desktop/download/0.1.0-rc.2/${encodeURIComponent(file.name)}"`
      );
      expect(html).toContain(`title="${file.sha256}"`);
    }
    expect(html).toMatch(
      /Release <span[^>]*>0\.1\.0-rc\.2<\/span>, published November 16, 2026, built from commit <span[^>]*>ccccccc<\/span>/
    );
    expect(html).toContain(`Get-FileHash .\\${SETUP}`);
    expect(html).toContain(`shasum -a 256 ${DMG}`);
    expect(html).toContain("signed by 6529 Collection LLC");
    expect(html).toContain('href="/desktop/releases.json"');
    expect(html).toContain('href="/desktop/releases.json.sig"');
    // The test pins its own key in place of the Desktop key.
    expect(html).toContain(TEST_FEED_SIGNING_KEY.address);
    expect(html).toContain("Open the 6529 Desktop wave");
    expect(html).toContain("the app version shown in the title bar");
    expect(html).toContain(
      'href="/waves/10a98e11-a843-49d4-89c8-892fe8da3185"'
    );
  });

  it("put the release's file names in the guide", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopGuideRoute());
    expect(html).toContain(SETUP);
    expect(html).toContain(DMG);
    expect(html).toContain("guide-signature-request.webp");
    expect(html).toContain("The app&#x27;s signature request.");
    expect(html).toContain("guide-first-launch-mac.webp");
    expect(html).toContain("Scan with a phone wallet");
    expect(html).toContain("Use a browser wallet");
    expect(html).toContain("The browser page shows the same two.");
    expect(html).toContain("download the next version by hand, once.");
  });

  it("say where the app's logs are, Linux only once a release lists it", async () => {
    storeHasSignedList();
    const before = renderToStaticMarkup(await DesktopGuideRoute());
    expect(before).toContain("Find the logs");
    expect(before).toContain("web-server.log");
    expect(before).toContain("web-server.previous.log");
    expect(before).toContain(String.raw`%LOCALAPPDATA%\io.6529.desktop\logs`);
    expect(before).toContain("~/Library/Logs/io.6529.desktop");
    expect(before).toContain("Read what it contains before you share it.");
    expect(before).not.toContain(".local/share/io.6529.desktop");

    resetDesktopReleaseListCacheForTests();
    storeHasSignedList(LINUX_LIST);
    const after = renderToStaticMarkup(await DesktopGuideRoute());
    expect(after).toContain("~/.local/share/io.6529.desktop/logs");
    // Logs come after Update and before Uninstall.
    expect(after.indexOf(">Update<")).toBeLessThan(
      after.indexOf(">Find the logs<")
    );
    expect(after.indexOf(">Find the logs<")).toBeLessThan(
      after.indexOf(">Uninstall<")
    );
  });

  it("scope what the guide says continues in the browser to the version", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopGuideRoute()).replaceAll(
      "&#x27;",
      "'"
    );
    // Free signatures and paid transactions are told apart.
    expect(html).toContain(
      "Signing a message costs nothing and sends no transaction. A transaction is different: it costs a network fee (gas), which your wallet shows before you confirm, and it cannot be undone."
    );
    expect(html).toContain(
      "The app shows its version in its title bar, at the top of the window."
    );
    // How long a signature request waits depends on the version too.
    expect(html).toMatch(
      /choose <strong[^>]*>Cancel<\/strong> in the app\. The request also ends by itself: after two minutes up to 0\.1\.0-rc\.4, and after five minutes from 0\.1\.0-rc\.5\./
    );
    expect(html).not.toContain("ends by itself after two minutes");
    // One list item per version, each naming what continues where.
    const items = [...html.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
      (match) => match[1]
    );
    expect(items).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^<strong[^>]*>Up to 0\.1\.0-rc\.3<\/strong>: the app sends no transactions\. Continue minting, delegations and market trades on 6529\.io in your browser\.$/
        ),
        expect.stringMatching(
          /^<strong[^>]*>From 0\.1\.0-rc\.4<\/strong>: the app sends minting, NFT transfers, Memes subscription top-ups and delegations to your browser wallet\. Market trades still continue in your browser\.$/
        ),
      ])
    );
    // The Known issues link appears once, without restating the list.
    expect(html).toMatch(
      /<a href="\/desktop\/known-issues"[^>]*>Known issues<\/a> has the full list\./
    );
    expect(html).not.toContain(
      "lists what the app sends to your browser wallet"
    );
    expect(html).not.toContain("Signing costs nothing");
    // The 6529 Network changes are scoped by version too, as in entry 4 of
    // Known issues.
    expect(html).toContain(
      "The 6529 Network is where votes, entries and wave settings moved from 6529.io. What the app sends to your browser wallet there also depends on its version:"
    );
    expect(items).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^<strong[^>]*>Up to 0\.1\.0-rc\.4<\/strong>: changes on the 6529 Network continue in your browser: creating and editing your identity, REP and NIC ratings, giving this browser a key, asking for \$fake6529 to pay fees, and votes, poll answers and entries on waves that have moved there\. Finish them on 6529\.io in your browser\.$/
        ),
        expect.stringMatching(
          /^<strong[^>]*>From 0\.1\.0-rc\.5<\/strong>: the app sends these to your browser wallet: creating your identity, claiming or changing its handle and saving its details, REP and NIC ratings, <strong[^>]*>Give this browser a key<\/strong> and <strong[^>]*>Turn off<\/strong> under Sign on this browser, asking for \$fake6529 to pay fees, and votes, poll answers and adding or withdrawing entries on waves that have moved there\. Other changes on the 6529 Network still continue in your browser, such as moving \$fake6529, adding a wallet to your identity, delegations on the 6529 Network and wave settings\.$/
        ),
      ])
    );
    // No unscoped "don't work in the app yet", no entry edits, no "profile".
    expect(html).not.toContain("don't work in the app yet");
    const networkStart = html.indexOf("The 6529 Network is where");
    const networkEnd = html.indexOf("<h2", networkStart);
    const guideNetwork = html.slice(
      networkStart,
      networkEnd === -1 ? undefined : networkEnd
    );
    expect(guideNetwork).not.toMatch(ENTRY_EDIT);
    expect(guideNetwork).not.toMatch(/\bprofile\b/i);
    expect(html).not.toContain(
      "Transactions, such as minting, delegation and market trades, are not sent"
    );
  });

  it.each([
    ["only a Windows installer", [SETUP], true, false],
    ["no installer", [], false, false],
  ])(
    "never name a file the release does not list, for a release with %s",
    async (_name, keep, hasWindows, hasMac) => {
      const newest = TEST_LIST.releases[1]!;
      storeHasSignedList({
        ...TEST_LIST,
        releases: [
          TEST_LIST.releases[0],
          {
            ...newest,
            files: newest.files.filter(
              (file) =>
                (keep as string[]).includes(file.name) ||
                file.name === "SHA256SUMS"
            ),
          },
        ],
      });
      const guide = renderToStaticMarkup(await DesktopGuideRoute());
      const page = renderToStaticMarkup(await DesktopRoute());
      expect(guide).not.toContain(DMG);
      expect(page).not.toContain(DMG);
      expect(guide).toContain("the Mac disk image you downloaded");
      expect(guide.includes(SETUP)).toBe(hasWindows);
      expect(page.includes(`Get-FileHash .\\${SETUP}`)).toBe(hasWindows);
      expect(page.includes("shasum -a 256")).toBe(hasMac);
      if (!hasWindows) {
        expect(guide).toContain("the Windows installer you downloaded");
        expect(page).toContain("This release has no installer.");
      }
    }
  );

  it("list the known issues of the test release", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopKnownIssuesRoute());
    // The notice does not link to the page it is on.
    expect(html).not.toContain("Known issues</a> lists");
    for (const text of [
      "The Windows uninstaller is not signed yet",
      "takes over <code",
      "core6529://",
      "There is no Linux version yet. It comes later.",
      "Macs with Apple silicon only",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("tell Classic users what 6529 Desktop does not carry over", async () => {
    storeHasSignedList();
    const $ = load(renderToStaticMarkup(await DesktopKnownIssuesRoute()));
    const heading = $("article h2").filter(
      (_, element) => $(element).text() === "Coming from 6529 Desktop Classic"
    );
    expect(heading).toHaveLength(1);
    const after = heading.nextAll();
    expect(after.filter("h3").first().text()).toBe(
      "9. What Classic did that 6529 Desktop does not"
    );
    const list = after.filter("ul").first();
    expect(
      list
        .children("li")
        .map((_, item) => $(item).children("strong").first().text())
        .get()
    ).toEqual([
      "Seed wallets.",
      "The IPFS node and the local indexers.",
      "Running in the background.",
    ]);
    // The entry links nowhere: it names no step that has a page.
    expect(after.find("a")).toHaveLength(0);
    const items = list
      .children("li")
      .map((_, item) => $(item).text())
      .get();
    expect(items).toEqual([
      "Seed wallets. 6529 Desktop never holds your keys. Before you uninstall Classic, open each seed wallet there, write down its recovery phrase (Classic calls it the Mnemonic Phrase) or private key, and import it into a wallet you control. Then sign in to 6529 Desktop with that wallet, in your browser or with a phone wallet.",
      "The IPFS node and the local indexers. Classic could run its own IPFS node and index Ethereum and TDH on your computer. 6529 Desktop does neither: it loads media and shows figures the way 6529.io does.",
      "Running in the background. Classic could keep those services running after you closed its window. 6529 Desktop quits when you close it.",
    ]);
    const classic = after.text();
    expect(classic).toContain(
      "Your identity, waves, messages and notifications are the same as on 6529.io."
    );
    // No step in Classic that Classic does not offer: its Connect Device
    // menu offers only Mobile inside the app.
    expect(classic).not.toMatch(/Connect Device|Connect 6529 Desktop/);
    // Only what the code does today: no promise about where the IPFS node
    // and indexers go, and "identity", never "profile".
    expect(classic).not.toMatch(/6529 AI|\bprofile\b/i);
  });

  it("scope the browser wallet entries to the version they describe", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(
      await DesktopKnownIssuesRoute()
    ).replaceAll("&#x27;", "'");
    // Each entry, from its heading to the next one.
    const entry = (number: number) => {
      const start = html.indexOf(`>${number}. `);
      return html.slice(start, html.indexOf(`>${number + 1}. `, start));
    };
    const scope =
      "This applies if you signed in with a browser wallet, in every version so far. The app shows its version in its title bar.";

    const actions = entry(3);
    expect(actions).toContain(">3. Some actions continue in your browser<");
    expect(actions).toContain(scope);
    expect(actions).toContain(
      "Up to 0.1.0-rc.3, the app sends no transactions to your wallet, such as minting, delegations and market trades. Continue them on 6529.io in your browser."
    );
    expect(actions).toContain(
      "From 0.1.0-rc.4, you start these in the app and approve them in your browser wallet:"
    );
    // The rc.4 actions are a list, one plain group per item.
    const items = [...actions.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
      (match) => match[1]
    );
    expect(items).toEqual([
      "Minting and NFTs: minting The Memes and NextGen, transferring your 6529 NFTs, and topping up your Memes subscription.",
      "Delegations: registering, changing and revoking them, and locking a collection or use case.",
      "Waves: posting where a wave asks you to sign, and accepting a wave's terms.",
      "Decisions and The Memes: voting and adding entries in decisions, and submitting artwork to The Memes, on waves that have not moved to the 6529 Network.",
      "Messages: turning on signed messages, and letting this computer send and read encrypted messages.",
      "Your website: publishing it.",
    ]);
    // Builds of the app have no Sepolia client, so 6529 Provenance on the
    // Sepolia test network is refused, not listed as something it sends.
    expect(actions).toContain(
      "The app refuses 6529 Provenance approvals on the Sepolia test network, such as approving a change as one of the signers of its Safe, a shared wallet that several people approve together. Market trades still continue in your browser, and so do the changes in entry 4."
    );
    expect(actions).not.toContain("publishing a release");

    const network = entry(4);
    expect(network).toContain(
      ">4. Some changes on the 6529 Network continue in your browser<"
    );
    // The applicability line is stated once, in entry 3.
    expect(network).not.toContain(scope);
    expect(network).toContain(
      "Like entry 3, this applies if you signed in with a browser wallet."
    );
    // Up to rc.4 the app sends no 6529 Network change to the browser wallet.
    expect(network).toContain(
      "Up to 0.1.0-rc.4, these changes on the 6529 Network don't work in the app: creating and editing your identity, REP and NIC ratings, giving this browser a key, asking for $fake6529 to pay fees, and votes, poll answers and entries on waves that have moved there."
    );
    expect(network).toMatch(
      /0\.1\.0-rc\.4 shows <strong[^>]*>Continue in your browser<\/strong> for them; up to 0\.1\.0-rc\.3, they also continue in your browser\./
    );
    expect(network).toContain(
      "From 0.1.0-rc.5, you start these in the app and approve them in your browser wallet:"
    );
    // The rc.5 changes are a list, one plain group per item, naming the
    // controls as the identity page shows them.
    const networkItems = [...network.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
      (match) => match[1]?.replaceAll(/<[^>]+>/g, "")
    );
    expect(networkItems).toEqual([
      "Your identity: creating it, claiming or changing its handle, and saving its details.",
      "Ratings: giving REP and NIC to an identity, and REP to a wave.",
      "Waves that have moved to the 6529 Network: voting, answering polls, and adding or withdrawing entries.",
      "Sign on this browser: Give this browser a key, and Turn off.",
      "Network fees: asking 6529 for a small amount of $fake6529 to pay them.",
    ]);
    expect(network).toMatch(
      /<strong[^>]*>Give this browser a key<\/strong>, and <strong[^>]*>Turn off<\/strong>/
    );
    expect(network).toContain(
      "Other changes on the 6529 Network still continue in your browser, such as moving $fake6529, adding a wallet to your identity, delegations on the 6529 Network and wave settings."
    );
    expect(network).not.toContain("A later version adds this to the app.");
    // Editing an entry on a moved wave is closed on the site too, so the
    // page does not send people to the browser for it.
    expect(network).not.toMatch(ENTRY_EDIT);

    // The connect crash: the versions it affects, the plain sentence, and
    // nothing more (no workaround is offered).
    const crash = entry(5);
    expect(crash).toContain(
      ">5. Connecting a wallet can crash the browser signing page<"
    );
    expect(crash).not.toContain(scope);
    const crashParagraphs = [...crash.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map(
      (match) => match[1]
    );
    expect(crashParagraphs).toEqual([
      "Like entry 3, this applies if you signed in with a browser wallet, and only to 0.1.0-rc.4.",
      "Connecting a wallet on the browser signing page can crash that page when it asks you to send a transaction. Signing a message isn't affected. It is fixed in 0.1.0-rc.5.",
    ]);

    // Actions in plain words, not the request types behind them.
    for (const text of [actions, network, crash]) {
      expect(text).not.toMatch(
        /signatures|signed drops|set list|typed[\s-]?data|contracts|\brequests?\b/i
      );
      // Copy speaks to "you", never to a "profile".
      expect(text).not.toMatch(/\bprofile\b/i);
    }
    // The lists take the paragraphs' size, not the body's smaller size on
    // narrow screens (globals.css).
    expect(html).toMatch(/<article class="[^"]*\btw-text-base\b[^"]*">/);
    // The entries stay numbered in order after the new one.
    const headings = [...html.matchAll(/<h3[^>]*>(?:<[^>]+>)*\s*(\d+)\./g)].map(
      (match) => Number(match[1])
    );
    expect(headings).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("list every release under its own anchor, with downloads for the newest only", async () => {
    storeHasSignedList();
    const html = renderToStaticMarkup(await DesktopReleasesRoute());
    expect(html).toContain('id="0.1.0-rc.2"');
    expect(html).toContain('id="0.1.0-rc.1"');
    expect(html.indexOf('id="0.1.0-rc.2"')).toBeLessThan(
      html.indexOf('id="0.1.0-rc.1"')
    );
    expect(html).toContain(`title="${hash("7")}"`);
    const links = downloadLinks(html);
    expect(links).toHaveLength(4);
    expect(
      links.every((link) => link.startsWith("/desktop/download/0.1.0-rc.2/"))
    ).toBe(true);
  });

  it("keep serving the stored list byte for byte at /desktop/releases.json", async () => {
    storeHasSignedList();
    const response = await getList(
      new Request("https://6529.io/desktop/releases.json")
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`${JSON.stringify(TEST_LIST)}\n`);
  });
});

describe("/desktop/download", () => {
  beforeEach(() => {
    resetDesktopReleaseListCacheForTests();
    mockRead.mockReset();
    mockPresign.mockClear();
    process.env["DESKTOP_RELEASES_BUCKET"] = "desktop-releases";
    storeHasSignedList();
  });

  it("redirects to a presigned URL for an installer of the newest release", async () => {
    const response = await fetchDownload("0.1.0-rc.2", SETUP);
    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(mockPresign).toHaveBeenCalledWith(
      { bucket: "desktop-releases", region: "us-east-1" },
      `releases/0.1.0-rc.2/${SETUP}`,
      expect.objectContaining({
        expiresInSeconds: 300,
        responseParams: {
          "response-content-disposition": `attachment; filename="${SETUP}"`,
        },
      })
    );
    expect(response.headers.get("location")).toContain(
      `releases/0.1.0-rc.2/${SETUP}`
    );
  });

  it("opens SHA256SUMS in the browser", async () => {
    expect((await fetchDownload("SHA256SUMS")).status).toBe(302);
    expect(mockPresign.mock.calls[0]![2].responseParams).toEqual({
      "response-content-type": "text/plain; charset=utf-8",
      "response-content-disposition": "inline",
    });
  });

  it("serves a file of an older release the list still names, by its version", async () => {
    const response = await fetchDownload("0.1.0-rc.1", RC1_SETUP);
    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(mockPresign).toHaveBeenCalledTimes(1);
    expect(mockPresign).toHaveBeenCalledWith(
      { bucket: "desktop-releases", region: "us-east-1" },
      `releases/0.1.0-rc.1/${RC1_SETUP}`,
      expect.objectContaining({
        expiresInSeconds: 300,
        responseParams: {
          "response-content-disposition": `attachment; filename="${RC1_SETUP}"`,
        },
      })
    );
  });

  it("serves the newest release for a file name alone", async () => {
    expect((await fetchDownload(SETUP)).status).toBe(302);
    expect(mockPresign.mock.calls[0]![1]).toBe(`releases/0.1.0-rc.2/${SETUP}`);
  });

  it("answers 404 for an older release the list names as unsafe", async () => {
    storeHasSignedList({
      ...TEST_LIST,
      unsafe_versions: [
        { version: "0.1.0-rc.1", reason: "Made-up reason for the test." },
      ],
    });
    const response = await fetchDownload("0.1.0-rc.1", RC1_SETUP);
    expect(response.status).toBe(404);
    expect(mockPresign).not.toHaveBeenCalled();
  });

  it.each([
    // A version the list does not name, and versions that only look alike.
    [["0.1.0-rc.0", RC1_SETUP]],
    [["0.1.0-rc", RC1_SETUP]],
    [["0.1.0-rc.1 ", RC1_SETUP]],
    [["0.1.0-RC.1", RC1_SETUP]],
    // A file of one release under another release's version.
    [["0.1.0-rc.1", SETUP]],
    [["0.1.0-rc.2", RC1_SETUP]],
    // An older release's file without its version.
    [[RC1_SETUP]],
    [["not-listed.exe"]],
    [["0.1.0-rc.1", "..%2F..%2Ffeed%2Freleases.bundle.json"]],
    [["..", "feed", "releases.bundle.json"]],
    [["0.1.0-rc.1", "..", "feed", "releases.bundle.json"]],
    [["..%2Ffeed%2Freleases.bundle.json"]],
    [["0.1.0-rc.2", "..", "feed", "releases.bundle.json"]],
    [["%E0%A4%A"]],
  ])("answers 404 without presigning for %j", async (path) => {
    const response = await fetchDownload(...path);
    expect(response.status).toBe(404);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(mockPresign).not.toHaveBeenCalled();
  });
});
