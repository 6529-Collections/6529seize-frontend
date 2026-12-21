import {
  dropEncryptedAttachment,
  checkEncryptedImageActions,
} from "../support/e2ee/attachmentMedia";
import {
  gifFixtureBytes,
  GIPHY_FIXTURE_URL,
  installGiphyFixture,
  selectFixtureGif,
} from "../support/e2ee/giphyFixture";
import { measureStagingCatchUp } from "../support/staging-e2ee/catch-up";
import { performance } from "node:perf_hooks";
import {
  seedProcessedHistory,
  browserPerformanceSnapshot,
} from "../support/staging-e2ee/performance";
import type { Browser, Route, TestInfo } from "@playwright/test";
import { createChatWave } from "../support/staging-e2ee/chat-wave";
import {
  MARKDOWN_PARITY_CASES,
  markdownBody,
  markdownSnapshot,
  revealNewestMessage,
  CONVERSATION_PREVIEW_MARKDOWN,
  checkConversationPreviews,
} from "../support/markdownParity";

import { checkEncryptedPoll } from "../support/e2ee/polls";
import { e2eeMessage } from "../support/e2ee/e2eeCopy";
import {
  dragPinnedChat,
  encryptedInbox,
  expectPinBeforeTimestamp,
  pinEncryptedChat,
} from "../support/e2ee/pinLayout";
import { expect, test } from "../testHelpers";
import {
  plaintextEncodings,
  type RecordedCspViolation,
} from "../support/staging-e2ee/evidence";
import {
  createQaImage,
  newRunId,
  qaMessage,
} from "../support/staging-e2ee/fixtures";
import {
  attachSessionEvidence,
  closeSessions,
  createThrowawayUser,
  DEVICE_ADD_TIMEOUT_MS,
  diagnosticsMark,
  type DiagnosticsMark,
  e2eeConsoleProblems,
  INBOX_ROUTE,
  expectEnrollmentCard,
  configureStagingJourney,
  gotoStaging,
  prepareEnrolledSession,
  probeEncryptedRoute,
  stagingE2eeOptInProblem,
  startStagingJourneySetup,
  type StagingE2eeSession,
  type StagingE2eeUser,
  SYNC_TIMEOUT_MS,
  UI_TIMEOUT_MS,
} from "../support/staging-e2ee/session";
import {
  attachFile,
  composer,
  expectDecrypted,
  expectNothingUndecryptable,
  imagePixels,
  messageRow,
  openChat,
  openChatFromList,
  revokeOtherDevice,
  sendEncrypted,
  startEncryptedChat,
  timelineNotice,
} from "../support/staging-e2ee/ui";

/**
 * Encrypted DMs (E2EE, design D109) between real users on staging.6529.io.
 *
 * Every user is a throwaway wallet generated for this run. It signs in
 * through the real wallet modal (a scripted EIP-1193 wallet answers in the
 * test process), gets a test-only `e2eeqa_*` profile and turns on encrypted
 * messages through combined sign-in or a separate encryption grant.
 * Each browser context is a separate device. The run writes throwaway
 * data to staging, so it is an
 * opt-in pack (`e2ee-staging`) and never part of PR or post-deploy lanes.
 *
 * Engine rules are covered in Jest and the local sandbox packs; this proves
 * the deployed stack: OpenMLS WebAssembly under the staging CSP, IndexedDB,
 * the delivery service, blobs, and that the server only ever sees ciphertext.
 */

const OPT_IN_PROBLEM = stagingE2eeOptInProblem(
  process.env["PLAYWRIGHT_BASE_URL"]
);
const SETUP_TIMEOUT_MS = 15 * 60_000;
const TEST_TIMEOUT_MS = 15 * 60_000;
/** How long a revoked device keeps polling while we check it gets nothing. */
const REVOKED_DEVICE_GRACE_MS = 20_000;
const DESKTOP_PROJECT = "web-desktop-chromium";

interface World {
  readonly runId: string;
  readonly a: StagingE2eeSession;
  readonly b: StagingE2eeSession;
  /** Created on demand: user C, B's second device. */
  readonly extra: StagingE2eeSession[];
  dm: string | null;
  group: string | null;
}

let world: World | null = null;

function requireWorld(): World {
  if (!world) {
    throw new Error("Staging E2EE users were not set up.");
  }
  return world;
}

function needles(values: Readonly<Record<string, string | Buffer>>) {
  return new Map(
    Object.entries(values).map(([name, value]) => [
      name,
      plaintextEncodings(value),
    ])
  );
}

/**
 * Invariant 1 and the run's hygiene, for every session: no needle in any URL,
 * request body or sent WebSocket frame, no unscannable body, no write aimed
 * at production and no engine or WASM console error (for a session in
 * `consoleUntil`, only errors recorded before its mark). Transient HTTP
 * errors are diagnostics only; the functional assertions catch any that
 * matter.
 */
function expectPrivateAndClean(
  sessions: readonly StagingE2eeSession[],
  secrets: ReadonlyMap<string, readonly string[]>,
  consoleUntil: ReadonlyMap<StagingE2eeSession, DiagnosticsMark> = new Map()
) {
  for (const session of sessions) {
    expect(
      session.evidence.findLeaks(secrets),
      `${session.label}: plaintext left the browser`
    ).toEqual([]);
    expect(
      session.evidence.unscannedRequests(),
      `${session.label}: request bodies too large to scan`
    ).toEqual([]);
    expect(
      session.productionWrites,
      `${session.label}: writes aimed at production hosts`
    ).toEqual([]);
    expect(
      e2eeConsoleProblems(session, consoleUntil.get(session)),
      `${session.label}: engine or WebAssembly console errors`
    ).toEqual([]);
  }
}

function isWasmViolation(violation: RecordedCspViolation): boolean {
  return (
    violation.blockedURI === "wasm-eval" ||
    violation.blockedURI.includes("/e2ee/")
  );
}

function scriptSrcTokens(csp: string): string[] {
  const directive = csp
    .split(";")
    .map((part) => part.trim().split(/\s+/u))
    .find(([name]) => name === "script-src");
  return directive?.slice(1) ?? [];
}

/** The DM between A and B, created once per worker. */
async function ensureDm(current: World): Promise<string> {
  if (current.dm) {
    return current.dm;
  }
  const dm = await startEncryptedChat(current.a, [current.b.user.handle]);
  await openChatFromList(current.b, dm, current.a.user.handle);
  current.dm = dm;
  return dm;
}

async function checkOrderSync(
  current: World,
  second: StagingE2eeSession,
  groupName: string
) {
  const { a, b } = current;
  await Promise.all([
    gotoStaging(b.page, INBOX_ROUTE),
    gotoStaging(second.page, INBOX_ROUTE),
  ]);
  const inbox = encryptedInbox(b.page);
  const sibling = encryptedInbox(second.page);
  const titles = [a.user.handle, groupName];
  for (const title of titles) {
    await pinEncryptedChat(inbox, title);
    await expect(
      sibling.getByRole("button", { name: `Pin ${title} to top`, exact: true })
    ).toHaveAttribute("aria-pressed", "true", { timeout: SYNC_TIMEOUT_MS });
  }

  const links = inbox.getByRole("link");
  const otherLinks = sibling.getByRole("link");
  await expect(otherLinks.first()).toContainText(a.user.handle);
  await dragPinnedChat(
    b.page,
    links.filter({ hasText: groupName }),
    links.filter({ hasText: a.user.handle })
  );
  await expect(links.first()).toContainText(groupName);
  await expect(otherLinks.first()).toContainText(groupName, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(otherLinks.nth(1)).toContainText(a.user.handle);
  await expect(b.page).toHaveURL((url) => url.pathname === INBOX_ROUTE);
}

/** One more enrolled device (a new user, or another device of a user). */
async function addSession(
  browser: Browser,
  testInfo: TestInfo,
  user: StagingE2eeUser,
  label: string
): Promise<StagingE2eeSession> {
  const session = await prepareEnrolledSession(browser, testInfo, user, label);
  requireWorld().extra.push(session);
  return session;
}

test.describe("Encrypted DMs between real users on staging @large @e2ee", () => {
  // In order in one worker (the config is fullyParallel): tests share the
  // users set up once. A failed test restarts the worker with fresh users;
  // nothing is retried, since a retry would only add more staging data.
  configureStagingJourney(test, {
    mode: "default",
    testTimeoutMs: TEST_TIMEOUT_MS,
    optInProblem: OPT_IN_PROBLEM,
  });

  test.beforeAll(async ({ browser }, testInfo) => {
    startStagingJourneySetup(testInfo, {
      setupTimeoutMs: SETUP_TIMEOUT_MS,
      project: DESKTOP_PROJECT,
      journey: "The staging E2EE journey",
      pack: "The staging E2EE pack",
    });
    const probe = await probeEncryptedRoute(browser, testInfo);
    test.skip(
      !probe.available,
      `${INBOX_ROUTE} is not the encrypted messages page on this staging build (${probe.detail}): it was built without NEXT_PUBLIC_E2EE_DM_ENABLED or without the encrypted messages frontend (PR #4274).`
    );

    const runId = newRunId();
    // A signs in again once the profile exists, as returning users do, and
    // then grants permissions explicitly when sign-in is authentication-only.
    // B signs in before creating its profile, then prepares Signed Posts
    // to exercise encryption-only setup on permission-scoped builds.
    const a = await prepareEnrolledSession(
      browser,
      testInfo,
      createThrowawayUser("A"),
      "A",
      { signInAgainWithProfile: true }
    );
    try {
      const b = await prepareEnrolledSession(
        browser,
        testInfo,
        createThrowawayUser("B"),
        "B",
        { signedPostsFirst: true }
      );
      world = { runId, a, b, extra: [], dm: null, group: null };
    } catch (error) {
      await a.close();
      throw error;
    }
  });

  test.afterEach(async () => {
    const testInfo = test.info();
    if (world && testInfo.status !== testInfo.expectedStatus) {
      await attachSessionEvidence(testInfo, [world.a, world.b, ...world.extra]);
    }
  });

  test.afterAll(async () => {
    if (world) {
      await closeSessions([world.a, world.b, ...world.extra]);
      world = null;
    }
  });

  test("combined and encryption-only setup each use one signature for encryption and load OpenMLS under the staging CSP", () => {
    const { a, b } = requireWorld();
    expect(a.wallet.typedDataSignatures("MlsDeviceGrant")).toHaveLength(0);
    expect(b.wallet.typedDataSignatures("MlsDeviceGrant")).toHaveLength(1);
    for (const session of [a, b]) {
      expect(
        session.evidence.wasmResponses.length,
        `${session.label} never fetched the MLS WebAssembly module`
      ).toBeGreaterThan(0);
      for (const response of session.evidence.wasmResponses) {
        expect(
          [200, 304],
          `${session.label}: ${response.path} answered ${response.status}`
        ).toContain(response.status);
      }
      expect(
        session.evidence.cspViolations.filter(isWasmViolation),
        `${session.label}: CSP blocked WebAssembly`
      ).toEqual([]);
      const csp = session.evidence.documentCsp.find(
        (document) => document.path === INBOX_ROUTE
      )?.csp;
      expect(csp, `staging served no CSP for ${INBOX_ROUTE}`).toBeTruthy();
      const scriptSrc = scriptSrcTokens(csp ?? "");
      // WebAssembly compilation is allowed without allowing JavaScript eval.
      expect(scriptSrc).toContain("'wasm-unsafe-eval'");
      expect(scriptSrc).not.toContain("'unsafe-eval'");
      expect(
        e2eeConsoleProblems(session),
        `${session.label}: engine or WebAssembly console errors`
      ).toEqual([]);
    }
  });

  test("A and B exchange encrypted DM text and the server only sees ciphertext", async () => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const hello = qaMessage(runId, "A to B");
    const reply = qaMessage(runId, "B to A");

    const dm = await startEncryptedChat(a, [b.user.handle]);
    current.dm = dm;
    const sent = await sendEncrypted(a, hello);
    const body = sent.postDataJSON() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(
      expect.arrayContaining(["epoch", "data", "epoch_fp", "sender_device_key"])
    );
    expect(typeof body["data"]).toBe("string");
    expect(sent.postData() ?? "").not.toContain(hello);

    await openChatFromList(b, dm, a.user.handle);
    await expectDecrypted(b, hello);

    await gotoStaging(b.page, "/notifications");
    const notificationLabel = `New encrypted message ${hello}`;
    const notice = b.page.getByRole("article").filter({
      has: b.page.getByRole("link", { name: notificationLabel, exact: true }),
    });
    await expect(
      notice.getByRole("link", { name: a.user.handle, exact: true })
    ).toHaveAttribute("href", `/${a.user.handle}`, { timeout: UI_TIMEOUT_MS });
    await notice
      .getByRole("link", { name: notificationLabel, exact: true })
      .click();
    await expectDecrypted(b, hello);

    await sendEncrypted(b, reply);
    await expectDecrypted(a, reply);
    await expect(messageRow(b.page, hello)).toHaveCount(1);
    const sender = messageRow(b.page, hello);
    await expect(
      sender.getByRole("link", { name: a.user.handle, exact: true })
    ).toHaveAttribute("href", `/${a.user.handle}`);
    await expect(
      sender.getByRole("link", { name: `View ${a.user.handle}'s profile` })
    ).toHaveAttribute("href", `/${a.user.handle}`);
    await expect(sender.getByLabel(/^Level \d+$/u)).toBeVisible();
    await expect(
      b.page
        .getByRole("heading", { level: 1, name: a.user.handle })
        .getByRole("link")
    ).toHaveAttribute("href", `/${a.user.handle}`);
    await expectNothingUndecryptable(a);
    await expectNothingUndecryptable(b);

    await gotoStaging(b.page, INBOX_ROUTE);
    const inbox = encryptedInbox(b.page);
    await expect(inbox).toHaveCount(1, { timeout: UI_TIMEOUT_MS });
    const pinButton = {
      name: e2eeMessage("e2ee.list.pinChat", { title: a.user.handle }),
      exact: true,
    };
    const row = inbox.getByRole("listitem").filter({
      has: b.page.getByRole("button", pinButton),
    });
    const pin = row.getByRole("button", pinButton);
    const chat = row.getByRole("link", { name: a.user.handle });
    const chatPath = `${INBOX_ROUTE}/encrypted/${dm}`;
    await expect(chat).toHaveAttribute("href", chatPath);
    await chat.hover();
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await expectPinBeforeTimestamp(row);
    await expect(b.page).toHaveURL((url) => url.pathname === INBOX_ROUTE);
    await chat.click();
    await expect(b.page).toHaveURL((url) => url.pathname === chatPath);
    await expect(inbox).toHaveCount(1);
    await expect(chat).toHaveAttribute("aria-current", "page");
    await expect(chat).toHaveAttribute("href", INBOX_ROUTE);
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await chat.hover();
    await expectPinBeforeTimestamp(row);
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await expect(b.page).toHaveURL((url) => url.pathname === chatPath);
    await chat.click();
    await expect(b.page).toHaveURL((url) => url.pathname === INBOX_ROUTE);
    await expect(chat).toHaveAttribute("href", chatPath);
    await expect(pin).toHaveAttribute("aria-pressed", "false");

    expect(
      a.evidence.requestsMatching(
        "POST",
        /^\/api\/e2ee\/groups\/0x[0-9a-f]{64}\/messages$/u
      ).length,
      "A's sends were not observed, so the plaintext check would be vacuous"
    ).toBeGreaterThan(0);
    expectPrivateAndClean([a, b], needles({ hello, reply }));
  });

  test("both participants can create and vote in encrypted DM polls", async () => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const dm = await ensureDm(current);
    await openChat(a, dm);
    await openChat(b, dm);

    const singlePoll = qaMessage(runId, "Which drink do you prefer?");
    const multiPoll = qaMessage(runId, "Which drinks work for you?");
    await checkEncryptedPoll(a.page, b.page, b.user.handle, singlePoll, false);
    await checkEncryptedPoll(b.page, a.page, a.user.handle, multiPoll, true);
    await expectNothingUndecryptable(a);
    await expectNothingUndecryptable(b);
    expectPrivateAndClean([a, b], needles({ singlePoll, multiPoll }));
  });

  test("formats conversation-list Markdown previews on desktop and mobile", async ({}, testInfo) => {
    const { a } = requireWorld();
    await openChat(a, await ensureDm(requireWorld()));
    await composer(a.page).fill(CONVERSATION_PREVIEW_MARKDOWN);
    await a.page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(messageRow(a.page, "console.log('hi gelato3');")).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await checkConversationPreviews(a.page, testInfo);
    await a.page.setViewportSize({ width: 1440, height: 1000 });
  });

  test("ordinary and encrypted chats render identical Markdown without fetching encrypted URLs", async ({
    browser,
  }, testInfo) => {
    const { a, b, runId } = requireWorld();
    const dm = await ensureDm(requireWorld());
    await openChat(a, dm);
    await openChat(b, dm);
    const leakedRequests: string[] = [];
    const canary = `markdown-private-${runId}`;
    for (const session of [a, b]) {
      session.context.on("request", (request) => {
        if (request.url().includes(canary)) leakedRequests.push(request.url());
      });
      await session.context.route(`**/*${canary}*`, (route) => route.abort());
    }
    // Public chat can fetch emoji assets and send ordinary text. Keep that
    // traffic outside the encrypted users' lifetime privacy evidence.
    const regularSession = await prepareEnrolledSession(
      browser,
      testInfo,
      createThrowawayUser("Markdown"),
      "Ordinary Markdown",
      { signInAgainWithProfile: true }
    );
    const ordinary = regularSession.page;
    try {
      const waveId = await createChatWave(
        regularSession,
        `Markdown QA ${runId}`
      );
      await gotoStaging(ordinary, `/waves/${waveId}`);
      for (const sample of MARKDOWN_PARITY_CASES) {
        const marker = `Markdown ${sample.name} ${runId}`;
        const text = `${marker}\n\n${sample.text}`;
        await composer(a.page).fill(text);
        await a.page.getByRole("button", { name: "Send", exact: true }).click();
        const encryptedRow = messageRow(b.page, marker);
        await revealNewestMessage(b.page, encryptedRow);
        const encrypted = markdownBody(encryptedRow, marker);
        const encryptedResult = await markdownSnapshot(
          encrypted,
          sample.selectors
        );
        const input = ordinary
          .getByRole("textbox", { name: "Write a message", exact: true })
          .last();
        await input.fill(text);
        const accepted = ordinary.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            new URL(response.url()).pathname === "/api/drops",
          { timeout: SYNC_TIMEOUT_MS }
        );
        accepted.catch(() => undefined);
        await ordinary
          .getByRole("button", { name: "Post", exact: true })
          .last()
          .click();
        expect(
          (await accepted).ok(),
          "The ordinary Markdown message was accepted by staging"
        ).toBe(true);
        const regularRow = ordinary
          .getByText(marker, { exact: true })
          .locator("xpath=ancestor::*[@data-wave-drop-id][1]");
        await expect(regularRow).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
        const more = regularRow.getByRole("button", {
          name: "Show more",
          exact: true,
        });
        if (await more.isVisible()) await more.click();
        const regular = markdownBody(regularRow, marker);
        expect(await markdownSnapshot(regular, sample.selectors)).toEqual(
          encryptedResult
        );
        for (const width of [1440, 390]) {
          await ordinary.setViewportSize({ width, height: 1000 });
          await b.page.setViewportSize({ width, height: 1000 });
          expect(await markdownSnapshot(regular, sample.selectors)).toEqual(
            await markdownSnapshot(encrypted, sample.selectors)
          );
          for (const [name, body] of [
            ["regular", regular],
            ["encrypted", encrypted],
          ] as const) {
            await testInfo.attach(`${name}-${sample.name}-${width}`, {
              body: await body.screenshot(),
              contentType: "image/png",
            });
          }
        }
        await ordinary.setViewportSize({ width: 1440, height: 1000 });
        await b.page.setViewportSize({ width: 1440, height: 1000 });
      }
      const secret = `Private URL checks ${runId}\n\n**Preview bold** *Preview italic* and \`preview code\`\n\n[Private link](https://${canary}.invalid/link)\n\nhttps://${canary}.invalid/plain\n\n![Private image](https://${canary}.invalid/image.png)\n\n<img src="https://${canary}.invalid/html.png">\n\n[Unsafe script](javascript:alert%281%29)\n\n[Unsafe data](data:text/html,private)\n\nA private note[^1].\n\n[^1]: Private footnote`;
      await composer(a.page).fill(secret);
      await a.page.getByRole("button", { name: "Send", exact: true }).click();
      const privateRow = messageRow(b.page, `Private URL checks ${runId}`);
      await revealNewestMessage(b.page, privateRow);
      await expect(
        privateRow.getByRole("link", { name: "Private image" })
      ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
      await expect(
        privateRow.getByRole("link", { name: /Unsafe script|Unsafe data/ })
      ).toHaveCount(0);
      await privateRow.getByRole("link", { name: "Private link" }).hover();
      await privateRow.getByRole("link", { name: "Private link" }).focus();
      const note = privateRow.getByRole("link", { name: "1", exact: true });
      await expect(note).toHaveAttribute("href", /^#e2ee-/u);
      await note.click();
      await expect(privateRow.getByText("Private footnote")).toBeVisible();
      expect(
        await privateRow.evaluate(
          (element, token) =>
            element.querySelector(`img[src*='${token}'],iframe,video,audio`) !==
            null,
          canary
        )
      ).toBe(false);
      // Resizing can restart the engine and clear the in-memory timeline. Check
      // each notification while it is the latest saved local preview as well.
      await gotoStaging(b.page, "/notifications");
      const notice = b.page
        .getByRole("article")
        .filter({ hasText: `Private URL checks ${runId}` });
      for (const width of [1440, 390]) {
        await b.page.setViewportSize({ width, height: 1000 });
        await expect(notice.getByText("Preview bold")).toHaveJSProperty(
          "tagName",
          "STRONG",
          { timeout: SYNC_TIMEOUT_MS }
        );
        await expect(notice.getByText("Preview italic")).toHaveJSProperty(
          "tagName",
          "EM"
        );
        await expect(notice.getByText("preview code")).toHaveJSProperty(
          "tagName",
          "CODE"
        );
        await expect(
          notice.getByRole("link", { name: "Private link", exact: true })
        ).toHaveCount(0);
        expect(
          await notice.evaluate(
            (element) => element.getBoundingClientRect().height
          )
        ).toBeLessThan(180);
        await testInfo.attach(`encrypted-notification-page-${width}`, {
          body: await notice.screenshot(),
          contentType: "image/png",
        });
      }
      await b.page.setViewportSize({ width: 1440, height: 1000 });
      await b.page
        .getByRole("link", { name: "Notifications", exact: true })
        .first()
        .press("ArrowDown");
      const overview = b.page.getByRole("region", {
        name: "Notifications",
        exact: true,
      });
      const overviewNotice = overview.getByRole("article").filter({
        hasText: `Private URL checks ${runId}`,
      });
      await expect(overviewNotice.getByText("Preview bold")).toHaveJSProperty(
        "tagName",
        "STRONG",
        { timeout: SYNC_TIMEOUT_MS }
      );
      await expect(
        overviewNotice.getByRole("link", { name: "Private link", exact: true })
      ).toHaveCount(0);
      await testInfo.attach("encrypted-notification-overview", {
        body: await overview.screenshot(),
        contentType: "image/png",
      });
      await b.page.keyboard.press("Escape");
      const notificationCodeText = `console.log("Notification code ${runId}");`;
      const notificationCode = `\`\`\`js\n${notificationCodeText}\n\`\`\``;
      await composer(a.page).fill(notificationCode);
      await a.page.getByRole("button", { name: "Send", exact: true }).click();
      await gotoStaging(b.page, "/notifications");
      for (const width of [1440, 390]) {
        await b.page.setViewportSize({ width, height: 1000 });
        const codeNotice = b.page.getByRole("article").filter({
          hasText: `Notification code ${runId}`,
        });
        await expect(
          codeNotice.getByText(notificationCodeText)
        ).toHaveJSProperty("tagName", "CODE", { timeout: SYNC_TIMEOUT_MS });
        await expect(codeNotice).not.toContainText("```");
        await testInfo.attach(`encrypted-notification-code-${width}`, {
          body: await codeNotice.screenshot(),
          contentType: "image/png",
        });
      }
      await b.page.setViewportSize({ width: 1440, height: 1000 });
      await b.page
        .getByRole("link", { name: "Notifications", exact: true })
        .first()
        .press("ArrowDown");
      await expect(
        overview
          .getByRole("article")
          .filter({
            hasText: `Notification code ${runId}`,
          })
          .getByText(notificationCodeText)
      ).toHaveJSProperty("tagName", "CODE");
      await testInfo.attach("encrypted-notification-code-overview", {
        body: await overview.screenshot(),
        contentType: "image/png",
      });
      await b.page.keyboard.press("Escape");
      await openChat(b, dm);
      await b.page.reload();
      await expect(
        messageRow(b.page, `Private URL checks ${runId}`).getByRole("link", {
          name: "Private image",
        })
      ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
      expect(leakedRequests).toEqual([]);
      expect(
        a.evidence.findLeaks(needles({ privateMarkdown: secret, canary }))
      ).toEqual([]);
      expect(
        b.evidence.findLeaks(needles({ privateMarkdown: secret, canary }))
      ).toEqual([]);
      expectPrivateAndClean(
        [a, b],
        needles({ privateMarkdown: secret, canary, notificationCode })
      );
      await testInfo.attach("markdown-staging-locations", {
        body: JSON.stringify({
          regular: `https://staging.6529.io/waves/${waveId}`,
          encrypted: `https://staging.6529.io/messages/encrypted/${dm}`,
        }),
        contentType: "application/json",
      });
    } finally {
      await regularSession.close();
    }
  });

  test("the full emoji board sends custom emojis and reactions without individual asset requests", async () => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const prefix = qaMessage(runId, "emoji board");
    const dm = await ensureDm(current);
    await openChat(a, dm);
    await openChat(b, dm);
    const input = composer(a.page);
    await input.fill(`${prefix} `);
    const choose = async (
      session: StagingE2eeSession,
      query: string,
      name: string
    ) => {
      const picker = session.page
        .getByRole("dialog")
        .locator("em-emoji-picker");
      await picker.getByPlaceholder("Search", { exact: true }).fill(query);
      await picker
        .getByRole("button", { name, exact: true })
        .click({ timeout: UI_TIMEOUT_MS });
      await expect(picker).toHaveCount(0);
    };
    await a.page.getByRole("button", { name: "Add emoji" }).click();
    await choose(a, "grinning", "😀");
    await a.page.getByRole("button", { name: "Add emoji" }).click();
    await choose(a, "gm", ":gm:");
    await expect(input).toContainText(`${prefix} 😀`);
    await expect(
      input.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await input.press("Enter");
    const row = (session: StagingE2eeSession) =>
      session.page
        .getByRole("list", { name: "Messages", exact: true })
        .getByRole("listitem")
        .filter({ hasText: prefix });
    await expect(
      row(b).getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(row(b)).toContainText("😀");
    await row(b).hover();
    await row(b).getByRole("button", { name: "Message actions" }).click();
    await b.page.getByRole("menuitem", { name: "More reactions" }).click();
    await choose(b, "gm", ":gm:");
    const receivedReaction = row(a).getByRole("button", { name: /:gm:.*1/u });
    await expect(receivedReaction).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await receivedReaction.hover();
    const tooltip = a.page
      .getByRole("tooltip")
      .filter({ hasText: b.user.handle });
    await expect(tooltip).toBeVisible({ timeout: UI_TIMEOUT_MS });
    await expect(tooltip).not.toContainText("↓ Reactions");
    const reaction = row(b).getByRole("button", { name: /:gm:.*1/u });
    await expect(reaction).toHaveAttribute("aria-pressed", "true");
    await reaction.click();
    await expect(row(a).getByRole("button", { name: /:gm:.*1/u })).toHaveCount(
      0,
      { timeout: SYNC_TIMEOUT_MS }
    );
    for (const session of [a, b]) {
      expect(
        session.evidence.requests.filter(
          (request) =>
            request.url.includes("6529-emoji/") ||
            request.url.includes("/api/profile-cms/assets")
        )
      ).toEqual([]);
      expect(
        await session.page.evaluate(() =>
          localStorage.getItem("emoji-mart.frequently")
        )
      ).toBeNull();
    }
    expectPrivateAndClean([a, b], needles({ prefix, custom: ":gm:" }));
  });

  test("a public GIF selection round-trips as an encrypted attachment", async () => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const dm = await ensureDm(current);
    const caption = qaMessage(runId, "GIF attachment");
    await installGiphyFixture(a.page);
    const recipientRequests = b.evidence.requests.length;
    await openChat(a, dm);
    await selectFixtureGif(a.page);
    await sendEncrypted(a, caption);
    await openChat(b, dm);
    await expectDecrypted(b, caption);
    const received = messageRow(b.page, caption).getByRole("img", {
      name: "Image: giphy.gif",
      exact: true,
    });
    await expect(received).toBeVisible({ timeout: UI_TIMEOUT_MS });
    await expect(received).toHaveAttribute("src", /^blob:/u);
    expect(
      b.evidence.requests
        .slice(recipientRequests)
        .filter((request) =>
          new URL(request.url).hostname.endsWith(".giphy.com")
        )
    ).toEqual([]);
    expectPrivateAndClean(
      [a, b],
      needles({
        caption,
        gifBytes: gifFixtureBytes(),
      })
    );
    const gifUrlNeedles = needles({ gifUrl: GIPHY_FIXTURE_URL });
    const senderUrlMatches = a.evidence.findLeaks(gifUrlNeedles);
    // Public previews/downloads use this exact GET. Every other endpoint,
    // request body and WebSocket frame must keep the provider URL private.
    expect(senderUrlMatches.length).toBeGreaterThan(0);
    expect(
      senderUrlMatches.filter(
        (match) => match.where !== `GET ${GIPHY_FIXTURE_URL}`
      )
    ).toEqual([]);
    expect(b.evidence.findLeaks(gifUrlNeedles)).toEqual([]);
  });

  test("an encrypted image round-trips through the blob store", async () => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const dm = await ensureDm(current);
    const image = createQaImage(runId);
    const droppedName = `dropped-${image.name}`;
    const caption = qaMessage(runId, "image caption");

    await openChat(a, dm);
    await attachFile(a, {
      name: image.name,
      mimeType: "image/png",
      buffer: image.buffer,
    });
    await dropEncryptedAttachment(a.page, {
      name: droppedName,
      mimeType: "image/png",
      base64: image.buffer.toString("base64"),
    });
    await sendEncrypted(a, caption);
    // Images are sent under neutral names, numbered in draft order.
    const sentNames = ["image.png", "image-2.png"];
    for (const filename of sentNames) {
      await expect(
        messageRow(a.page, caption).getByRole("img", {
          name: `Image: ${filename}`,
          exact: true,
        })
      ).toBeVisible({ timeout: UI_TIMEOUT_MS });
    }
    expect(
      a.evidence.requestsMatching(
        "PUT",
        /^\/api\/e2ee\/blobs\/[^/]+\/chunks\/\d+$/u
      ).length,
      "the attachment was not uploaded through the E2EE blob store"
    ).toBeGreaterThan(0);

    await openChat(b, dm);
    await expectDecrypted(b, caption);
    for (const filename of sentNames) {
      const received = messageRow(b.page, caption).getByRole("img", {
        name: `Image: ${filename}`,
        exact: true,
      });
      await expect(received).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
      const pixels = await imagePixels(received);
      expect(pixels).toHaveLength(image.rgba.length);
      pixels.forEach((value, index) => {
        expect(
          Math.abs(value - (image.rgba[index] ?? -1)),
          `decrypted pixel byte ${index} differs`
        ).toBeLessThanOrEqual(2);
      });
      await checkEncryptedImageActions(
        b.page,
        received,
        filename,
        filename === sentNames[0] ? sentNames[1] : undefined
      );
    }
    await expectNothingUndecryptable(b);

    expectPrivateAndClean(
      [a, b],
      needles({
        caption,
        fileName: image.name,
        droppedFileName: droppedName,
        imageMarker: image.marker,
        imageBytes: image.buffer,
      })
    );
  });

  test("a group of A, B and a third user exchanges encrypted messages", async ({
    browser,
  }, testInfo) => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const c = await addSession(
      browser,
      testInfo,
      createThrowawayUser("C"),
      "C"
    );
    const groupName = `QA group ${runId}`;
    const fromA = qaMessage(runId, "A to group");
    const fromC = qaMessage(runId, "C to group");

    const group = await startEncryptedChat(a, [b.user.handle, c.user.handle], {
      group: { name: groupName },
    });
    current.group = group;
    await expect(a.page.getByRole("heading", { level: 1 })).toHaveText(
      groupName,
      { timeout: UI_TIMEOUT_MS }
    );
    await expect(a.page.getByText("3 members").first()).toBeVisible({
      timeout: UI_TIMEOUT_MS,
    });
    await sendEncrypted(a, fromA);

    await openChatFromList(b, group, groupName);
    await expectDecrypted(b, fromA);
    await openChatFromList(c, group, groupName);
    await expectDecrypted(c, fromA);

    const singlePoll = qaMessage(runId, "Which drink?");
    const multiPoll = qaMessage(runId, "Which drinks?");
    await checkEncryptedPoll(a.page, b.page, b.user.handle, singlePoll, false);
    await checkEncryptedPoll(a.page, c.page, c.user.handle, multiPoll, true);

    await sendEncrypted(c, fromC);
    await expectDecrypted(a, fromC);
    await expectDecrypted(b, fromC);
    for (const session of [a, b, c]) {
      await expectNothingUndecryptable(session);
    }

    expectPrivateAndClean(
      [a, b, c],
      needles({ groupName, fromA, fromC, singlePoll, multiPoll })
    );
  });

  test("a revoked device can no longer read new messages", async ({
    browser,
  }, testInfo) => {
    const current = requireWorld();
    const { a, b, runId } = current;
    const dm = await ensureDm(current);
    const groupName = `QA group ${runId}`;
    if (!current.group) {
      const c = await addSession(
        browser,
        testInfo,
        createThrowawayUser("C"),
        "C"
      );
      current.group = await startEncryptedChat(
        a,
        [b.user.handle, c.user.handle],
        {
          group: { name: groupName },
        }
      );
    }
    const beforeRevoke = qaMessage(runId, "before revoke");
    const afterRevoke = qaMessage(runId, "after revoke");

    // Hold invitations from both existing chats so the second device can
    // finish its first inbox lookup before any chat arrives.
    const heldPaths = [dm, current.group]
      .filter((conversation) => conversation !== null)
      .map((conversation) => `/api/e2ee/groups/${conversation}/entries`);
    const entries = (url: URL) => heldPaths.includes(url.pathname);
    const existingDevices = [a, b, ...current.extra];
    const allowAddition = Promise.withResolvers<void>();
    const holdAddition = async (route: Route) => {
      await allowAddition.promise;
      await route.fallback();
    };
    let b2: StagingE2eeSession;
    try {
      await Promise.all(
        existingDevices.map(({ context }) =>
          context.route(entries, holdAddition)
        )
      );
      b2 = await addSession(browser, testInfo, b.user, "B (second device)");
      await expect(
        b2.page.getByRole("heading", {
          name: "No encrypted chats available on this device yet",
        })
      ).toBeVisible({ timeout: UI_TIMEOUT_MS });
      await expect(
        b2.page.getByRole("status").filter({
          hasText: "Waiting for encrypted chats to sync to this device…",
        })
      ).toHaveCount(0);
      await expect(
        b2.page.getByRole("heading", { name: "No encrypted chats yet" })
      ).toHaveCount(0);
      await expect(
        b2.page.getByRole("link", { name: "Check device setup" })
      ).toHaveAttribute("href", "/preferences?tab=security");
    } finally {
      allowAddition.resolve();
      await Promise.all(
        existingDevices.map(({ context }) =>
          context.unroute(entries, holdAddition)
        )
      );
    }
    await openChat(a, dm);
    await openChat(b, dm);
    await expect(
      timelineNotice(a.page, `${b.user.handle} added a new device:`),
      "B's new device was never added to the DM"
    ).toBeVisible({ timeout: DEVICE_ADD_TIMEOUT_MS });
    await openChatFromList(b2, dm, a.user.handle, DEVICE_ADD_TIMEOUT_MS);

    const combinedNotice = b.page.getByRole("group", {
      name: /was authorized to read your encrypted DMs and sign posts as you/u,
    });
    await expect(combinedNotice).toBeVisible({
      timeout: DEVICE_ADD_TIMEOUT_MS,
    });
    await combinedNotice.getByRole("button", { name: /^This was me/u }).click();
    await expect(combinedNotice).toHaveCount(0, { timeout: UI_TIMEOUT_MS });
    // Watch for a new request so a refetch already in flight cannot satisfy it.
    const [reopenedNotices] = await Promise.all([
      b.page.waitForRequest(
        (request) =>
          request.method() === "GET" &&
          new URL(request.url()).pathname === "/api/device-security-notices",
        { timeout: UI_TIMEOUT_MS }
      ),
      openChat(b, dm),
    ]);
    expect((await reopenedNotices.response())?.ok()).toBe(true);
    await expect(combinedNotice).toHaveCount(0);

    await test.step("The pinned order syncs to the second trusted device", async () => {
      await checkOrderSync(current, b2, groupName);
    });
    await Promise.all([openChat(b, dm), openChat(b2, dm)]);

    await sendEncrypted(a, beforeRevoke);
    await expectDecrypted(b, beforeRevoke);
    await expectDecrypted(b2, beforeRevoke);
    // B2's own errors count until it is revoked; afterwards they are expected.
    expect(
      e2eeConsoleProblems(b2),
      "B (second device): engine or WebAssembly console errors"
    ).toEqual([]);
    const b2Mark = diagnosticsMark(b2);

    await revokeOtherDevice(b);
    await openChat(b, dm);
    await expect(
      timelineNotice(a.page, `${b.user.handle} removed a device:`),
      "A never saw B's revoked device leave the DM"
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });

    await sendEncrypted(a, afterRevoke);
    await expectDecrypted(b, afterRevoke);
    // The revoked device still shows the chat; give it time to poll.
    await b2.page.waitForTimeout(REVOKED_DEVICE_GRACE_MS);
    await expect(
      b2.page.getByText(afterRevoke),
      "the revoked device decrypted a message sent after its revocation"
    ).toHaveCount(0);
    await b2.page.reload({ waitUntil: "domcontentloaded" });
    await expectEnrollmentCard(b2);
    await expect(b2.page.getByText(afterRevoke)).toHaveCount(0);
    await expectNothingUndecryptable(a);
    await expectNothingUndecryptable(b);

    expectPrivateAndClean(
      [a, b, b2],
      needles({ beforeRevoke, afterRevoke }),
      new Map([[b2, b2Mark]])
    );
  });
  test("a synced 100,000-message photo history stays bounded and responsive", async ({}, testInfo) => {
    const current = requireWorld();
    const { a, b } = current;
    const dm = await ensureDm(current);
    if (!a.user.profileId) throw new Error("Missing QA profile");
    await openChat(a, dm);
    // Each worker may start here after an earlier failure; create our own real
    // delivered text and photo instead of depending on another test's history.
    const historySeed = qaMessage(current.runId, "history seed");
    await sendEncrypted(a, historySeed);
    const image = createQaImage(current.runId);
    await attachFile(a, {
      name: image.name,
      mimeType: "image/png",
      buffer: image.buffer,
    });
    const photoCaption = qaMessage(current.runId, "history photo seed");
    await sendEncrypted(a, photoCaption);
    await openChat(b, dm);
    await expectDecrypted(b, photoCaption);
    const preparing = performance.now();
    const fixture = await seedProcessedHistory(a.page, dm, a.user.profileId);
    await testInfo.attach("long-history-fixture.json", {
      body: Buffer.from(
        JSON.stringify({
          ...fixture,
          preparationMs: performance.now() - preparing,
        })
      ),
      contentType: "application/json",
    });
    const blobRequests: string[] = [];
    const logCursors: number[] = [];
    a.page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() === "GET" && /e2ee\/blobs\//u.test(url.pathname))
        blobRequests.push(url.pathname);
      if (url.pathname === `/api/e2ee/groups/${dm}/log`)
        logCursors.push(Number(url.searchParams.get("after_seq") ?? 0));
    });
    const upgrading = performance.now();
    // A one-time 100k-record schema upgrade has its own budget; warm opens retain the normal timeout.
    await openChat(a, dm, 5 * 60_000);
    const input = a.page.getByRole("textbox", { name: "Encrypted message" });
    await expect(input).toBeEnabled({ timeout: 5 * 60_000 });
    await expect(
      a.page
        .getByRole("list", { name: "Messages" })
        .locator("[data-e2ee-row]")
        .first()
    ).toBeAttached({
      timeout: 5 * 60_000,
    });
    const migrationMs = performance.now() - upgrading;
    await a.page.goto("https://staging.6529.io/api/version");
    // A caught-up group skips its log. Leave a real server entry for the
    // returning device so this test can verify the incremental cursor.
    const missedMessage = qaMessage(current.runId, "history catch-up");
    const delivered = b.page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname ===
          `/api/e2ee/groups/${dm}/messages` &&
        response.ok(),
      { timeout: SYNC_TIMEOUT_MS }
    );
    await Promise.all([delivered, sendEncrypted(b, missedMessage)]);
    const opened = performance.now();
    await openChat(a, dm);
    await expect(input).toBeEnabled({ timeout: UI_TIMEOUT_MS });
    await expect(
      a.page
        .getByRole("list", { name: "Messages" })
        .locator("[data-e2ee-row]")
        .first()
    ).toBeAttached({
      timeout: UI_TIMEOUT_MS,
    });
    const openingMs = performance.now() - opened;
    const typing = performance.now();
    await input.pressSequentially(
      "Typing stays responsive while a large saved photo history is open."
    );
    const typingMs = performance.now() - typing;
    await expect(input).toHaveText(
      "Typing stays responsive while a large saved photo history is open."
    );
    await input.fill("");
    const snapshot = await browserPerformanceSnapshot(a.page);
    expect(snapshot.placeholders).toBeLessThanOrEqual(200);
    expect(snapshot.renderedRows).toBeLessThan(60);
    expect(blobRequests.length).toBeLessThan(10);
    expect(typingMs).toBeLessThan(2000);
    await expect
      .poll(() => logCursors.length, { timeout: UI_TIMEOUT_MS })
      .toBeGreaterThan(0);
    expect(logCursors.every((cursor) => cursor >= fixture.originalCursor)).toBe(
      true
    );
    await expectDecrypted(a, missedMessage);
    await testInfo.attach("long-history-opening.json", {
      body: Buffer.from(
        JSON.stringify({
          fixture,
          migrationMs,
          openingMs,
          typingMs,
          ...snapshot,
          blobRequests: blobRequests.length,
          logCursors,
        })
      ),
      contentType: "application/json",
    });
    const scroll = a.page.getByRole("list", { name: "Messages" });
    await scroll.evaluate((element) => {
      const container = element.closest<HTMLElement>("[data-e2ee-scroll]")!;
      container.scrollTop = 0;
    });
    const anchor = await a.page
      .getByRole("list", { name: "Messages" })
      .locator("[data-e2ee-row]")
      .first()
      .evaluate((element) => ({
        id: (element as HTMLElement).dataset["e2eeRow"]!,
        top: element.getBoundingClientRect().top,
      }));
    await a.page.getByRole("button", { name: "Load older messages" }).click();
    await expect
      .poll(() =>
        a.page
          .getByRole("list", { name: "Messages" })
          .locator("[data-e2ee-row]")
          .count()
      )
      .toBeGreaterThan(100);
    expect(
      await a.page
        .getByRole("list", { name: "Messages" })
        .locator("[data-e2ee-row]")
        .count()
    ).toBeLessThanOrEqual(200);
    await expect
      .poll(() =>
        scroll.evaluate((element, saved) => {
          const row = [
            ...element.querySelectorAll<HTMLElement>("[data-e2ee-row]"),
          ].find((item) => item.dataset["e2eeRow"] === saved.id);
          return row
            ? Math.abs(row.getBoundingClientRect().top - saved.top)
            : Number.POSITIVE_INFINITY;
        }, anchor)
      )
      .toBeLessThan(4);
    await expect(input).toBeEnabled();
    const searching = performance.now();
    await a.page.getByRole("button", { name: "Search this chat" }).click();
    await a.page
      .getByRole("searchbox", { name: "Search messages on this device" })
      .fill("performance fixture 0");
    await expect(a.page.getByText("1 result", { exact: true })).toBeVisible({
      timeout: UI_TIMEOUT_MS,
    });
    await a.page.getByText("performance fixture 0", { exact: true }).click();
    const oldestRow = messageRow(a.page, "performance fixture 0");
    await expect(oldestRow).toBeVisible({ timeout: UI_TIMEOUT_MS });
    const oldestPhotos = oldestRow.getByRole("img", { name: /^Image:/u });
    await expect(oldestPhotos).toHaveCount(fixture.photoAttachmentCount, {
      timeout: UI_TIMEOUT_MS,
    });
    for (const oldestPhoto of await oldestPhotos.all()) {
      await expect(oldestPhoto).toBeVisible({ timeout: UI_TIMEOUT_MS });
      await expect(oldestPhoto).toHaveAttribute("src", /^blob:/u);
    }
    const searchJumpMs = performance.now() - searching;
    await testInfo.attach("long-history-performance.json", {
      body: Buffer.from(
        JSON.stringify(
          {
            fixture,
            migrationMs,
            openingMs,
            typingMs,
            searchJumpMs,
            ...snapshot,
            blobRequests: blobRequests.length,
            logCursors,
          },
          null,
          2
        )
      ),
      contentType: "application/json",
    });
    await a.page.screenshot({ path: testInfo.outputPath("long-history.png") });
    expectPrivateAndClean(
      [a, b],
      needles({
        historySeed,
        photoCaption,
        missedMessage,
        imageMarker: image.marker,
        imageBytes: image.buffer,
      })
    );
  });

  test("a receiver catches up with a real imported staging backlog", async ({}, testInfo) => {
    test.setTimeout(30 * 60_000);
    const { a, b } = requireWorld();
    const result = await measureStagingCatchUp(a, b);
    await testInfo.attach("real-mls-catch-up-performance.json", {
      body: Buffer.from(JSON.stringify(result, null, 2)),
      contentType: "application/json",
    });
  });
});
