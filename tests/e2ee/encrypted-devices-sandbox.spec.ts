import type { Page } from "@playwright/test";

import { expect, test } from "../testHelpers";
import {
  closeE2eeUsers,
  E2EE_SYNC_TIMEOUT_MS,
  E2EE_UI_TIMEOUT_MS,
  type E2eeUserSession,
  openE2eeUser,
  resetE2eeSandbox,
} from "../support/e2ee/e2eeSandboxSession";
import {
  closeChatInfo,
  confirmDialog,
  enroll,
  enrollButton,
  enrollmentHeading,
  INBOX_ROUTE,
  expectEnrollmentCard,
  expectMessage,
  gotoPath,
  conversationListRow,
  messageRow,
  notice,
  NO_BACKUP_WARNING,
  openChatInfo,
  openConversation,
  openConversationFromList,
  sendMessage,
  startChat,
} from "../support/e2ee/e2eeUi";
import { DEVICES_SECURITY_MESSAGES } from "../../i18n/messages/devices-security";
import { e2eeMessage, NEW_DEVICE_NOTICE } from "../support/e2ee/e2eeCopy";
import { isMobileWebProject } from "../support/surfaceSimulation";

/** First visit compiles routes and loads the MLS WebAssembly module. */
const FIRST_LOAD_TIMEOUT_MS = 120_000;

/** Other members add a new device after a random 5-30 s delay (8.4). */
const DEVICE_ADD_TIMEOUT_MS = 30_000 + 2 * E2EE_SYNC_TIMEOUT_MS;
/**
 * A new device waits 2 minutes to be added to its siblings' self group
 * before it makes its own (P60 §2 rule 1); then a sync pass carries it.
 */
const SELF_GROUP_JOIN_TIMEOUT_MS = 2 * 60_000 + 2 * E2EE_SYNC_TIMEOUT_MS;

/**
 * Several devices per person in real browsers, each with its own storage
 * (D109 stories 5, 6 and the device notices of 12).
 */
test.describe("Encrypted messages devices @medium @local-only @e2ee", () => {
  test.describe.configure({ timeout: 420_000 });
  test.skip(
    process.env["PLAYWRIGHT_E2EE_SANDBOX"] !== "1" ||
      process.env["PLAYWRIGHT_ENV"] !== "local",
    "Encrypted messages sandbox requires the local E2EE mock API runner."
  );

  let sessions: E2eeUserSession[] = [];

  test.beforeEach(({}, testInfo) => {
    testInfo.skip(
      isMobileWebProject(testInfo.project.name),
      "Desktop covers devices; the DM spec is the mobile representative."
    );
  });

  test.afterEach(async () => {
    const open = sessions;
    sessions = [];
    await closeE2eeUsers(open);
  });

  test("a second device receives too, both are listed, and one revokes the other", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bobPhone = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.bob,
      "bob phone"
    );
    sessions = [alice, bobPhone];
    await enroll(alice);
    await enroll(bobPhone);
    const g = await startChat(alice, ["bob"]);
    await sendMessage(alice.page, "Before your second device.");
    await openConversationFromList(bobPhone.page, "alice");
    await expectMessage(bobPhone.page, "Before your second device.");
    const inboxTime = bobPhone.page
      .getByRole("list", { name: "Encrypted chats" })
      .getByRole("listitem")
      .filter({ hasText: "Before your second device." })
      .getByRole("time");
    await expect(inboxTime).toBeVisible();
    const beforeDevice = await inboxTime.getAttribute("datetime");
    expect(beforeDevice).toBeTruthy();

    // A second browser with separate storage is a new device: one prompt.
    const bobLaptop = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.bob,
      "bob laptop"
    );
    sessions.push(bobLaptop);
    await enroll(bobLaptop);

    // Bob's phone adds his own new device in its background maintenance,
    // which runs for every chat on the first sync after this page load
    // (never because a chat was opened), and tells him a new device can
    // read his messages.
    await openConversation(bobPhone.page, g);
    await expect(bobPhone.page.getByText(NEW_DEVICE_NOTICE)).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await openConversationFromList(bobLaptop.page, "alice");
    // Every member sees the new device by name, and so does bob on the
    // device that added it (D258).
    await expect(notice(alice.page, "bob added a new device:")).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(notice(bobPhone.page, "You added a new device:")).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(inboxTime).toHaveAttribute("datetime", beforeDevice!);
    await expect(
      messageRow(bobLaptop.page, "Before your second device.")
    ).toHaveCount(0);

    await sendMessage(alice.page, "Both of your devices get this.");
    await expectMessage(bobPhone.page, "Both of your devices get this.");
    await expectMessage(bobLaptop.page, "Both of your devices get this.");

    // The former devices page opens Devices & security, which lists both:
    // this browser pinned, the phone as another device. The laptop revokes
    // the phone.
    await gotoPath(bobLaptop.page, `${INBOX_ROUTE}/encrypted/devices`);
    await expect(bobLaptop.page).toHaveURL(/\/preferences\?tab=security$/u, {
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    await expect(thisDeviceCard(bobLaptop.page)).toHaveCount(1, {
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    // Encrypted messages are running in this tab (the backup card shows its
    // real state), so the revoke signs with this device and members see
    // the removal. Before that, Revoke goes through the grant instead.
    await expect(
      bobLaptop.page
        .getByRole("main")
        .getByRole("region", { name: /^Encrypted backup/u })
        .getByRole("button", { name: e2eeMessage("e2ee.backup.action.turnOn") })
    ).toBeVisible({ timeout: FIRST_LOAD_TIMEOUT_MS });
    const phoneRow = otherEncryptedDeviceRows(bobLaptop.page);
    await expect(phoneRow).toHaveCount(1, { timeout: E2EE_UI_TIMEOUT_MS });
    const pinned = bobLaptop.page
      .getByRole("region")
      .filter({ has: bobLaptop.page.getByText("This device", { exact: true }) })
      .last();
    const actions = pinned.getByRole("button", {
      name: "More actions for this browser",
    });
    await actions.press("Enter");
    const menu = bobLaptop.page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText(["Rename", "Revoke"]);
    await bobLaptop.page.keyboard.press("Escape");
    await expect(actions).toBeFocused();
    await phoneRow.getByRole("button", { name: /^More actions for /u }).click();
    await expect(menu.getByRole("menuitem")).toHaveText(["Rename", "Revoke"]);
    const revokePhone = menu.getByRole("menuitem", { name: /^Revoke /u });
    const revokeLabel = await revokePhone.getAttribute("aria-label");
    const phoneLabel = revokeLabel?.replace(/^Revoke /u, "") ?? "";
    expect(phoneLabel).toBeTruthy();
    await revokePhone.click();
    // The combined sign-in granted the phone both permissions, so revoking
    // it ends both.
    const dialog = confirmDialog(
      bobLaptop.page,
      DEVICES_SECURITY_MESSAGES["devicesSecurity.revoke.title"].replace(
        "{label}",
        phoneLabel
      )
    );
    await expect(dialog).toContainText(
      DEVICES_SECURITY_MESSAGES["devicesSecurity.revoke.bothSigned"]
    );
    await dialog
      .getByRole("button", { name: e2eeMessage("e2ee.devices.revokeConfirm") })
      .click();
    await expect(otherEncryptedDeviceRows(bobLaptop.page)).toHaveCount(0, {
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    await expect(
      bobLaptop.page.getByRole("button", {
        name: new RegExp(
          `^${DEVICES_SECURITY_MESSAGES["devicesSecurity.history.title"]}`,
          "u"
        ),
      })
    ).toBeVisible();

    // The revoked phone falls back to enrollment; the others see the removal.
    await bobPhone.page.reload({ waitUntil: "domcontentloaded" });
    await expect(enrollmentHeading(bobPhone.page)).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(notice(alice.page, "bob removed a device:")).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await sendMessage(alice.page, "Only the laptop now.");
    await openConversation(bobLaptop.page, g);
    await expectMessage(bobLaptop.page, "Only the laptop now.");

    expect(alice.signatureCount()).toBe(1);
    expect(bobPhone.signatureCount()).toBe(1);
    expect(bobLaptop.signatureCount()).toBe(1);
  });

  test("read badges and private pins sync across a profile's devices", async ({
    baseURL,
    browser,
  }, testInfo) => {
    test.skip(
      process.env["NEXT_PUBLIC_E2EE_READ_SYNC"] === "false",
      "Read-state sync is off for this run."
    );
    test.setTimeout(600_000);
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bobPhone = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.bob,
      "bob phone"
    );
    const bobLaptop = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.bob,
      "bob laptop"
    );
    sessions = [alice, bobPhone, bobLaptop];
    await enroll(alice);
    await enroll(bobPhone);
    await enroll(bobLaptop);
    // Both of Bob's devices are enrolled, so both join the chat at once.
    await startChat(alice, ["bob"]);
    await openConversationFromList(bobPhone.page, "alice");
    await openConversationFromList(bobLaptop.page, "alice");

    await gotoPath(bobPhone.page, INBOX_ROUTE);
    await gotoPath(bobLaptop.page, INBOX_ROUTE);
    await sendMessage(alice.page, "Read me on one device.");
    for (const device of [bobPhone, bobLaptop]) {
      await expect(unreadBadge(device.page, "alice")).toHaveCount(1, {
        timeout: E2EE_SYNC_TIMEOUT_MS,
      });
    }

    // Reading on the laptop, then leaving the page, sends the position. The
    // laptop first waits to be added to the phone's self group and makes its
    // own if that stalls (P60 §2); the sandbox has no WebSocket hints that
    // would add it at once, so allow for that wait.
    await openConversationFromList(bobLaptop.page, "alice");
    await expectMessage(bobLaptop.page, "Read me on one device.");
    const info = await openChatInfo(bobLaptop.page);
    await info
      .getByRole("button", { name: e2eeMessage("e2ee.info.pin") })
      .click();
    await expect(
      info.getByRole("button", { name: e2eeMessage("e2ee.info.unpin") })
    ).toBeVisible();
    await closeChatInfo(bobLaptop.page);
    await hidePage(bobLaptop.page);
    await expect(unreadBadge(bobPhone.page, "alice")).toHaveCount(0, {
      timeout: SELF_GROUP_JOIN_TIMEOUT_MS,
    });
    const pinned = conversationListRow(bobPhone.page, "alice").getByText(
      e2eeMessage("e2ee.list.pinned"),
      { exact: true }
    );
    await expect(pinned).toHaveCount(1, { timeout: E2EE_SYNC_TIMEOUT_MS });

    // A newer message stays unread on the phone.
    await sendMessage(alice.page, "And this one is new.");
    await expect(unreadBadge(bobPhone.page, "alice")).toHaveCount(1, {
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await gotoPath(alice.page, INBOX_ROUTE);
    await expect(conversationListRow(alice.page, "bob")).toBeVisible();
    await expect(
      conversationListRow(alice.page, "bob").getByText(
        e2eeMessage("e2ee.list.pinned"),
        { exact: true }
      )
    ).toHaveCount(0);

    await openChatInfo(bobLaptop.page);
    await info
      .getByRole("button", { name: e2eeMessage("e2ee.info.unpin") })
      .click();
    await expect(
      info.getByRole("button", { name: e2eeMessage("e2ee.info.pin") })
    ).toBeVisible();
    await closeChatInfo(bobLaptop.page);
    await hidePage(bobLaptop.page);
    await expect(pinned).toHaveCount(0, { timeout: E2EE_SYNC_TIMEOUT_MS });
  });

  test("Devices & security starts encrypted messages on a cold visit", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    // A fresh browser that never opened encrypted messages: no enrollment
    // marker, no visit to /messages. The tab itself must start the engine.
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions = [alice];
    await gotoPath(alice.page, "/preferences?tab=security");
    const backup = alice.page
      .getByRole("main")
      .getByRole("region", { name: /^Encrypted backup/u });
    // A real state, not "Checking your backup…": encrypted DMs are off here.
    await expect(backup).toContainText(
      DEVICES_SECURITY_MESSAGES["devicesSecurity.backup.needsDms"],
      { timeout: FIRST_LOAD_TIMEOUT_MS }
    );
    await backup.getByRole("button", { name: /^Turn on/u }).click();
    await enrollButton(alice.page).click();
    // Setup ends with backup's one more step, which starts the backup steps.
    const nextStep = confirmDialog(
      alice.page,
      e2eeMessage("e2ee.setupDone.titleBoth")
    );
    await expect(nextStep).toContainText(
      e2eeMessage("e2ee.setupDone.backupTitle"),
      { timeout: E2EE_UI_TIMEOUT_MS }
    );
    await nextStep
      .getByRole("link", { name: e2eeMessage("e2ee.backup.action.turnOn") })
      .click();
    const why = confirmDialog(
      alice.page,
      e2eeMessage("e2ee.backup.setup.why.title")
    );
    // The dialog root is a zero-size wrapper; its title is what renders.
    await expect(
      why.getByRole("heading", {
        name: e2eeMessage("e2ee.backup.setup.why.title"),
      })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await why
      .getByRole("button", { name: e2eeMessage("e2ee.backup.setup.notNow") })
      .click();
    // Not now: the card is the backup itself, off.
    await expect(
      backup.getByRole("button", {
        name: e2eeMessage("e2ee.backup.action.turnOn"),
      })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await expect(backup).toContainText(
      DEVICES_SECURITY_MESSAGES["devicesSecurity.backup.pill.off"]
    );
    await expect(thisDeviceCard(alice.page)).toHaveCount(1);
    expect(alice.signatureCount()).toBe(1);
  });

  test("cleared browser storage re-enrolls once and starts without the old history", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];
    await enroll(alice);
    await enroll(bob);
    const g = await startChat(alice, ["bob"]);
    const oldHistory = "Kept only on the browser that gets cleared.";
    await sendMessage(alice.page, oldHistory);
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, oldHistory);

    // Clearing site data loses this device; a fresh browser is a new device.
    await alice.close();
    sessions = [bob];
    const aliceAgain = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.alice,
      "alice after clearing data"
    );
    sessions.push(aliceAgain);
    await expectEnrollmentCard(aliceAgain.page);
    await expect(aliceAgain.page.getByText(NO_BACKUP_WARNING)).toBeVisible();
    await enroll(aliceAgain);
    // A replacement device needs an invitation to the existing chat.
    await expect(
      aliceAgain.page.getByRole("heading", {
        name: e2eeMessage("e2ee.list.awaitingInvitation.title"),
        exact: true,
      })
    ).toBeVisible();

    // Bob's device adds alice's new device to the chat (8.4); it joins from
    // now on and never receives the history it lost.
    await openConversation(bob.page, g);
    await openConversationFromListWithin(aliceAgain.page, "bob");
    await expect(notice(bob.page, "alice added a new device:")).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await sendMessage(bob.page, "Welcome back, alice.");
    await expectMessage(aliceAgain.page, "Welcome back, alice.");
    await expect(messageRow(aliceAgain.page, oldHistory)).toHaveCount(0);
    expect(aliceAgain.signatureCount()).toBe(1);
  });
});

/** The unread-count badge of a chat in the list (its screen-reader text). */
function unreadBadge(page: Page, title: string) {
  return conversationListRow(page, title).getByText(/\d+ unread messages?/u);
}

/**
 * The page goes to the background, as when the user switches devices or
 * apps: the engine sends read positions still waiting (P60 §4).
 */
async function hidePage(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

/** This browser's pinned card on Devices & security (its one chip). */
function thisDeviceCard(page: Page) {
  return page.getByRole("main").getByText("This device", { exact: true });
}

/** Other devices with active encrypted DMs, including earlier setups. */
function otherEncryptedDeviceRows(page: Page) {
  return page
    .getByRole("region", { name: "Devices", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByText("Encrypted DMs", { exact: true }) });
}

async function openConversationFromListWithin(page: Page, title: string) {
  await gotoPath(page, INBOX_ROUTE);
  await expect(
    page
      .getByRole("list", { name: "Encrypted chats" })
      .last()
      .getByRole("link")
      .filter({ hasText: title })
  ).toBeVisible({ timeout: DEVICE_ADD_TIMEOUT_MS });
  await openConversationFromList(page, title);
}
