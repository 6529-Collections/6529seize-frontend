import { randomBytes } from "node:crypto";

import type { PrivateKeyAccount } from "viem/accounts";

import {
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  keyHash,
} from "@/lib/e2ee/pq/records";
import { expect, test } from "../testHelpers";
import {
  closeE2eeUsers,
  E2EE_SYNC_TIMEOUT_MS,
  E2EE_UI_TIMEOUT_MS,
  e2eeSandboxControls,
  type E2eeUserSession,
  openE2eeUser,
  resetE2eeSandbox,
} from "../support/e2ee/e2eeSandboxSession";
import {
  enroll,
  ENCRYPTED_ROUTE,
  expectMessage,
  gotoPath,
  notice,
  openConversation,
  openConversationFromList,
  sendMessage,
  startChat,
} from "../support/e2ee/e2eeUi";
import { e2eeMessage, e2eeMessagePattern } from "../support/e2ee/e2eeCopy";
import { isMobileWebProject } from "../support/surfaceSimulation";

const APPROVAL_CODE = /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/u;
/** Other members add a new device after a random 5-30 s delay (8.4). */
const DEVICE_ADD_TIMEOUT_MS = 30_000 + 2 * E2EE_SYNC_TIMEOUT_MS;

type TypedData = Parameters<PrivateKeyAccount["signTypedData"]>[0];

/**
 * Post-quantum device approval (D258(b)) in real browsers: once the profile
 * has turned it on, a new device shows its code and joins chats only after
 * a device of the profile approves that code. Approvals are signed with
 * SLH-DSA in each browser's signing worker.
 */
test.describe("Encrypted messages post-quantum approval @medium @local-only @e2ee", () => {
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
      "Desktop covers device approval."
    );
  });

  test.afterEach(async () => {
    const open = sessions;
    sessions = [];
    await closeE2eeUsers(open);
  });

  test("a new device joins a chat once another device of the profile approves its code", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const laptop = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.alice,
      "alice laptop"
    );
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [laptop, bob];
    await enroll(laptop);
    await enroll(bob);
    const chat = await startChat(bob, ["alice"]);

    // The laptop announces its approval key on its own.
    let laptopKey = "";
    let laptopApprovalKey = "";
    await expect
      .poll(
        async () => {
          const { devices } = await e2eeSandboxControls.state(baseURL);
          const device = devices.find(
            (item) =>
              item.profile_id === users.alice.profileId &&
              item.revoked_at === null
          );
          laptopKey = device?.device_key ?? "";
          laptopApprovalKey = device?.approval_public_key ?? "";
          return laptopApprovalKey;
        },
        { timeout: E2EE_SYNC_TIMEOUT_MS }
      )
      .toMatch(/^0x[0-9a-f]{64}$/u);

    // Alice turns protection on for the laptop. The sandbox has no encrypted
    // backup to run the dialog with, so her wallet-signed enrolment (with a
    // root key nobody uses here) is stored directly.
    const { fields, deviceKeys } = buildEnrolmentFields({
      wallet: users.alice.wallet,
      profile: users.alice.profileId,
      rootKeyHash: keyHash(new Uint8Array(randomBytes(32))),
      controlKeyHash: keyHash(laptopApprovalKey),
      deviceKeys: [laptopKey],
      issuedAtSeconds: Math.floor(Date.now() / 1000),
    });
    const { id } = await e2eeSandboxControls.pqEnrol(baseURL, "alice", {
      enrolment: fields,
      device_keys: deviceKeys,
      wallet_signature: await users.alice.account.signTypedData(
        buildEnrolmentTypedData(fields) as TypedData
      ),
    });

    // On its next start the laptop pins the enrolment and signs its own
    // approval in its signing worker.
    await gotoPath(laptop.page, ENCRYPTED_ROUTE);
    await expect
      .poll(
        async () =>
          (await e2eeSandboxControls.state(baseURL)).pq_enrolments
            .find((enrolment) => enrolment.id === id)
            ?.grants.filter((grant) => grant.device_key === laptopKey).length,
        { timeout: E2EE_SYNC_TIMEOUT_MS }
      )
      .toBe(1);

    // A new device of Alice waits, with its code.
    const phone = await openE2eeUser(
      browser,
      testInfo,
      baseURL,
      users.alice,
      "alice phone"
    );
    sessions.push(phone);
    await enroll(phone);
    const waiting = phone.page.getByRole("heading", {
      name: e2eeMessage("e2ee.pq.waiting.title"),
    });
    await expect(waiting).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    const codeOutput = phone.page.getByRole("status", {
      name: e2eeMessage("e2ee.pq.waiting.codeLabel"),
    });
    await expect(codeOutput).toHaveText(APPROVAL_CODE, {
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    const code = (await codeOutput.textContent())?.trim() ?? "";

    // The laptop approves it with that code.
    await gotoPath(laptop.page, ENCRYPTED_ROUTE);
    await expect(
      laptop.page.getByText(e2eeMessagePattern("e2ee.pq.pending.title"))
    ).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    await laptop.page
      .getByLabel(e2eeMessagePattern("e2ee.pq.approve.labelFor"))
      .fill(code.toLowerCase().replaceAll("-", " "));
    await laptop.page
      .getByRole("button", {
        name: e2eeMessage("e2ee.pq.approve.submit"),
        exact: true,
      })
      .click();
    await expect(
      laptop.page.getByText(e2eeMessagePattern("e2ee.pq.approve.done"))
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });

    // The phone is approved, and the laptop adds it to the chat with Bob.
    const state = await e2eeSandboxControls.state(baseURL);
    const phoneKey = state.devices.find(
      (device) =>
        device.profile_id === users.alice.profileId &&
        device.device_key !== laptopKey &&
        device.revoked_at === null
    )?.device_key;
    expect(phoneKey).toBeTruthy();
    await expect
      .poll(
        async () =>
          (await e2eeSandboxControls.state(baseURL)).groups.some(
            (group) =>
              group.roster.some((entry) => entry.device_key === phoneKey) &&
              group.roster.some(
                (entry) => entry.profile_id === users.bob.profileId
              )
          ),
        { timeout: DEVICE_ADD_TIMEOUT_MS }
      )
      .toBe(true);
    await gotoPath(phone.page, ENCRYPTED_ROUTE);
    await expect(waiting).toHaveCount(0, { timeout: E2EE_SYNC_TIMEOUT_MS });
    await openConversationFromList(phone.page, "bob");
    await sendMessage(bob.page, "Welcome, new phone.");
    await expectMessage(phone.page, "Welcome, new phone.");

    // The notice is local to Bob. A cold load verifies the enrolment, and
    // another load reads the same line from this browser's saved history.
    const enrolled = notice(
      bob.page,
      e2eeMessagePattern("e2ee.notice.securityKeysEnrolled")
    );
    await openConversation(bob.page, chat);
    await expect(enrolled).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    await bob.page.reload();
    await expectMessage(bob.page, "Welcome, new phone.");
    await expect(enrolled).toHaveCount(1);
  });
});
