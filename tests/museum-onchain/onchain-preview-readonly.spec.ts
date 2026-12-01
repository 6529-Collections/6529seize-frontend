import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import { gotoDocumentWithTransientRetry } from "../support/routeReadiness";
import {
  expectMuseumColophon,
  expectMuseumHeading,
  expectMuseumRecordAtFoot,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  MUSEUM_NAME,
  MUSEUM_SUBJECTS,
  museumRecordBlock,
} from "../support/museumReleaseAcceptance";

// The 6529 Network Museum at /museum/network is computed from the 6529
// Provenance registry on Sepolia and 6529 IPFS, read on the server. The
// on-chain story is a main section of the home page, where a visitor can
// re-verify every record in the browser. A cold load reads the whole
// registry, so navigations get a long timeout. A server started with
// MUSEUM_ONCHAIN_FIXTURE_ROOT (and PLAYWRIGHT_READONLY=1) reads a local copy
// of the release instead; the in-browser check always reads the chain.
const HOME_PATH = "/museum/network";
const MOBILE_PROJECT = "web-mobile-chromium";
const BROWSER_VERIFY_TIMEOUT_MS = 180_000;
const COUNT = /[\d,]+/gu;

function counts(text: string | null): number[] {
  return (
    (text ?? "")
      .match(COUNT)
      ?.map((value) => Number(value.replaceAll(",", ""))) ?? []
  );
}

test.describe("on-chain Museum", () => {
  test.describe.configure({ timeout: 360_000 });

  test("computes the home page from the registry and re-verifies it in the browser", async ({
    page,
  }, testInfo) => {
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    await gotoDocumentWithTransientRetry(page, HOME_PATH);
    await waitForRouteReady(page, { timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS });
    await expectMuseumHeading(page, MUSEUM_NAME);
    await expectMuseumColophon(page);

    // The 6529 Provenance section states how many records the page was
    // computed from and offers the in-browser check.
    const section = page.getByRole("region", {
      name: "6529 Provenance",
      exact: true,
    });
    await expect(section).toBeVisible();
    const computedFrom = section.getByText(
      /^Drawn from [\d,]+ records on chain(?:, as of .+)?\.$/u
    );
    await expect(computedFrom).toBeVisible();
    const [records = 0] = counts(await computedFrom.textContent());
    expect(records).toBeGreaterThan(0);
    const verify = section.getByRole("button", { name: "Verify", exact: true });
    await expect(verify).toBeVisible();

    if (testInfo.project.name === MOBILE_PROJECT) {
      await expectNoHorizontalOverflow(page);
    }

    // Every payload is fetched by its CID and checked against the digest
    // the chain records, with the same code the server runs.
    await verify.click();
    const result = section
      .getByText(/^Verified [\d,]+ of [\d,]+ records in [\d,]+ seconds?\.$/u)
      .filter({ visible: true })
      // The polite live region repeats the sentence for screen readers.
      .first();
    await expect(result).toBeVisible({ timeout: BROWSER_VERIFY_TIMEOUT_MS });
    const [verified = 0, total = -1] = counts(await result.textContent());
    expect(total).toBeGreaterThan(0);
    expect(verified).toBe(total);
  });

  test("proves a work's record at the foot of its page", async ({
    page,
  }, testInfo) => {
    const work = MUSEUM_SUBJECTS.century;
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    await gotoDocumentWithTransientRetry(page, work.path);
    await waitForRouteReady(page, { timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS });
    await expectMuseumHeading(page, work.title);
    await expectMuseumRecordAtFoot(page);

    const record = museumRecordBlock(page);
    // The work's own entity record: type, digest and content ID, each in
    // full for assistive technology and linked where an explorer shows it.
    // Labels as the Museum's judged copy words them.
    await expect(
      record.getByText("Work record", { exact: true }).first()
    ).toBeVisible();
    await expect(
      record.getByText(/^Content digest: 0x[0-9a-f]{64}$/iu).first()
    ).toBeAttached();
    await expect(
      record.getByRole("link", { name: /^IPFS address \(CID\): \S+$/u }).first()
    ).toBeVisible();
    await expect(
      record.getByRole("link", { name: /^Registry: 0x[0-9a-f]{40}$/iu }).first()
    ).toHaveAttribute("href", /^https:\/\/sepolia\.etherscan\.io\/address\//u);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await expectNoHorizontalOverflow(page);
    }
  });
});
