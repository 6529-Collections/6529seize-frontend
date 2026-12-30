/**
 * Offline smoke test of the actual backup manager, WebCrypto, recovery field
 * and browser storage. The API and engine history boundary are local fixtures.
 * Run with 6529 exec node tests/support/e2ee/mobileBackupSmoke.cjs.
 */
const assert = require("node:assert/strict");
const path = require("node:path");
const { build } = require("esbuild");
const { chromium, devices } = require("playwright");
const { CHROMIUM_SANDBOX } = require("../chromiumSandbox.ts");

const url = "https://mobile-backup.invalid/";

async function bundle() {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export { createElement, useState } from "react";
        export { createRoot } from "react-dom/client";
        export { RecoveryCodeField } from "./components/e2ee/backup/RecoveryCodeField";
        export { E2eeBackupManager } from "./lib/e2ee/backup/manager";
        export { createMemoryBackupStateStore, getDefaultBackupStateStore } from "./lib/e2ee/backup/state";
        export { createFakeBackupServer } from "./__tests__/lib/e2ee/support/fakeBackupServer";
      `,
    },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    globalName: "backupSmoke",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        // Use the API's real error exports without bringing in the app's
        // transport, wallet singleton or environment configuration.
        name: "backup-error-exports",
        setup(builder) {
          builder.onResolve(
            { filter: /^(?:\.\.\/api|@\/lib\/e2ee\/api)$/ },
            () => ({
              path: path.resolve("lib/e2ee/api-errors.ts"),
            })
          );
        },
      },
    ],
  });
  return outputFiles[0].text;
}

async function run(name, browser, source) {
  const context = await browser.newContext({
    ...devices[name],
    serviceWorkers: "block",
    offline: true,
  });
  try {
    // No local server, internet or real accounts. A synthetic secure origin
    // gives this browser context its own WebCrypto and IndexedDB.
    await context.route("**/*", (route) =>
      route.request().url() === url
        ? route.fulfill({
            contentType: "text/html",
            body: '<meta name="viewport" content="width=device-width,initial-scale=1"><main></main>',
          })
        : route.abort()
    );
    const page = await context.newPage();
    await page.goto(url);
    await page.addScriptTag({ content: source });
    await page.evaluate(() => {
      const { createElement, createRoot, useState, RecoveryCodeField } =
        window.backupSmoke;
      function Entry() {
        const [value, set] = useState("");
        const [loading, setLoading] = useState(true);
        const [error, setError] = useState(null);
        window.changeLoading = setLoading;
        window.changeError = setError;
        return createElement(RecoveryCodeField, {
          label: "Recovery code",
          value,
          error,
          onChange: set,
          disabled: loading,
        });
      }
      createRoot(document.querySelector("main")).render(createElement(Entry));
    });
    const field = page.getByRole("textbox", { name: "Recovery code" });
    await field.waitFor();
    assert(await field.isDisabled());
    await page.evaluate(() => window.changeLoading(false));
    await field.tap();
    await field.fill("ABCD");
    assert.equal(await field.inputValue(), "ABCD");
    await page.evaluate(() => window.changeError("Check the recovery code."));
    await page.getByRole("alert").waitFor();
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    assert.equal(await field.getAttribute("autocomplete"), "off");
    assert(
      await page.evaluate(
        () => navigator.maxTouchPoints > 0 && innerWidth <= 430
      )
    );

    const result = await page.evaluate(async () => {
      const {
        E2eeBackupManager,
        getDefaultBackupStateStore,
        createMemoryBackupStateStore,
        createFakeBackupServer,
      } = window.backupSmoke;
      const profileId = "alice";
      const g = "0x" + "ab".repeat(16);
      const history = {
        groups: [
          {
            g,
            metadata: {
              v: 1,
              g,
              kind: "dm",
              name: null,
              admins: [],
              created_by: profileId,
            },
            members: [],
            epoch: 1,
            epochFp: "fp",
            createdAt: 1,
            joinedAt: 1,
            updatedAt: 1,
          },
        ],
        messages: [
          {
            id: "message-one",
            g,
            seq: 1,
            kind: "message",
            senderProfileId: profileId,
            senderDeviceKey: null,
            ts: 1,
            serverTs: 1,
            text: "saved locally",
            mentions: [],
            reply: null,
            attachments: [],
            editedAt: null,
            deleted: false,
            reactions: {},
            sigOk: true,
            undecryptable: false,
            epoch: 1,
            body: null,
            sig: null,
          },
        ],
      };
      const server = createFakeBackupServer(Date.now);
      let restored = [];
      const makeManager = (deviceKey, state) =>
        new E2eeBackupManager({
          profileId,
          state,
          api: server.clientFor(profileId),
          scheduler: { setTimeout: () => 0, clearTimeout: () => undefined },
          engine: {
            getStatus: () => "ready",
            getThisDevice: () => ({ deviceKey }),
            subscribe: () => () => undefined,
            backupHistory: async () => history,
            importBackupHistory: async (data) => {
              restored = data.messages;
              return {
                chats: data.groups.length,
                messages: data.messages.length,
              };
            },
          },
        });
      const sourceManager = makeManager(
        "original",
        createMemoryBackupStateStore()
      );
      await sourceManager.start();
      const prepared = await sourceManager.prepareBackup();
      const active = await sourceManager.confirmBackup(prepared);
      prepared.secret.fill(0);
      sourceManager.dispose();

      const state = getDefaultBackupStateStore();
      const phone = makeManager("restoring", state);
      await phone.start();
      const opened = await phone.unlockRecoverySecret(prepared.code);
      const same =
        opened.backupId === server.generations(profileId)[0].backup_id;
      opened.secret.fill(0);
      await phone.restore(prepared.code);
      phone.dispose();
      const saved = await state.get(profileId);
      const privateData = JSON.stringify(server.requests);
      const clean =
        !privateData.includes(prepared.code) &&
        !privateData.includes("saved locally");
      // A write request can succeed and still roll back. Verify the caller
      // sees an abort and the committed checkpoint survives the reload.
      const put = IDBObjectStore.prototype.put;
      let rejected = false;
      try {
        IDBObjectStore.prototype.put = function (...args) {
          const request = put.apply(this, args);
          request.addEventListener("success", () => this.transaction.abort(), {
            once: true,
          });
          return request;
        };
        await state.put({ ...saved, deviceKey: "uncommitted" });
      } catch {
        rejected = true;
      } finally {
        IDBObjectStore.prototype.put = put;
      }
      return {
        active,
        same,
        rejected,
        clean,
        history: restored.length === 1 && restored[0].text === "saved locally",
        saved:
          saved?.deviceKey === "restoring" &&
          saved.activated &&
          !saved.chunkKey.extractable,
      };
    });
    for (const [check, ok] of Object.entries(result))
      assert.equal(ok, true, check);
    await page.reload();
    await page.addScriptTag({ content: source });
    const persisted = await page.evaluate(async () => {
      const saved = await window.backupSmoke
        .getDefaultBackupStateStore()
        .get("alice");
      if (
        !saved?.activated ||
        saved.deviceKey !== "restoring" ||
        saved.chunkKey.extractable
      )
        return false;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const algorithm = { name: "AES-GCM", iv };
      const sealed = await crypto.subtle.encrypt(
        algorithm,
        saved.chunkKey,
        new Uint8Array([19])
      );
      const data = await crypto.subtle.decrypt(
        algorithm,
        saved.chunkKey,
        sealed
      );
      return new Uint8Array(data)[0] === 19;
    });
    assert.equal(persisted, true);
    console.log(
      name +
        " PASS recovery input, generation, restore, aborted write, persisted non-extractable key"
    );
  } finally {
    await context.close();
  }
}

async function main() {
  const source = await bundle();
  const browser = await chromium.launch({
    headless: true,
    chromiumSandbox: CHROMIUM_SANDBOX,
  });
  try {
    for (const name of ["Pixel 5", "iPhone SE"])
      await run(name, browser, source);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
