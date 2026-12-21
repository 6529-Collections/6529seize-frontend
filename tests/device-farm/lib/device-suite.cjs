"use strict";

const TIMEOUT_MS = 900_000;

class DeviceTimeout extends Error {
  constructor(name, timeout) {
    super(`Device Farm timed out after ${timeout} ms in ${name}`);
  }
}

async function timed(name, task, timeout) {
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new DeviceTimeout(name, timeout)),
        timeout
      );
    });
    return await Promise.race([deadline, task()]);
  } finally {
    clearTimeout(timer);
  }
}

function runSuite({ title, start, retry, onFailure }, cases, timeout) {
  const { after, before, describe, it } = require("node:test");

  describe(title, { concurrency: false }, () => {
    let driver;

    before(getSession);

    after(
      async () => {
        if (driver) await driver.deleteSession().catch(() => {});
      },
      { timeout }
    );

    async function getSession() {
      if (driver) return driver;
      const pending = Promise.resolve().then(start);
      try {
        driver = await timed("start session", () => pending, timeout);
        return driver;
      } catch (error) {
        if (error instanceof DeviceTimeout) {
          // Appium may finish creating a session after the hook has failed.
          void pending.then((late) => late.deleteSession()).catch(() => {});
        }
        throw error;
      }
    }

    async function attempt({ name, run }, last, context) {
      const session = await getSession();
      try {
        await timed(name, () => run(session), timeout);
      } catch (error) {
        let expired = error instanceof DeviceTimeout;
        if (last && onFailure) {
          const label = name.replace(/[^a-z0-9]+/gi, "-");
          try {
            await timed(
              "failure screenshot",
              () => onFailure(session, label),
              timeout
            );
          } catch (captureError) {
            expired ||= captureError instanceof DeviceTimeout;
            context.diagnostic("Could not save the failure screenshot");
          }
        }
        if (expired) {
          // A lost connection can also reject the close request. Wait for it
          // within the hook budget, then never reuse the old driver.
          driver = undefined;
          try {
            await timed(
              "deleteSession",
              () => session.deleteSession(),
              timeout
            );
          } catch {
            context.diagnostic(
              "Could not confirm the timed-out session closed"
            );
          }
        }
        throw error;
      }
    }

    for (const test of cases) {
      it(test.name, async (context) => {
        if (retry) {
          try {
            await attempt(test, false, context);
            return;
          } catch {
            context.diagnostic(`Retrying ${test.name} once`);
          }
        }
        await attempt(test, true, context);
      });
    }
  });
}

// The package check imports every spec to list its cases. Open a session
// only when Node runs the spec as the entry point.
function deviceSuite(entry, options, register, timeout = TIMEOUT_MS) {
  const cases = [];
  register((name, run) => {
    if (
      !name ||
      typeof run !== "function" ||
      cases.some((item) => item.name === name)
    ) {
      throw new Error(
        `Invalid or duplicate Device Farm case in ${options.title}: ${name}`
      );
    }
    cases.push({ name, run });
  });
  if (!cases.length) throw new Error(`No cases in ${options.title}`);
  if (entry === require.main) runSuite(options, cases, timeout);
  return cases.map(({ name }) => name);
}

module.exports = { deviceSuite };
