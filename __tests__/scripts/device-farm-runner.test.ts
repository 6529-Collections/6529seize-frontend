import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const source = "tests/device-farm";
const runner = "lib/device-suite.cjs";

function withSuite(check: (directory: string) => void) {
  const temp = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(temp, "device-suite-"));
  try {
    fs.mkdirSync(path.join(directory, "lib"));
    fs.copyFileSync(path.join(source, runner), path.join(directory, runner));
    check(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function runNode(directory: string, args: string[]) {
  const result = spawnSync(process.execPath, args, {
    cwd: directory,
    encoding: "utf8",
    timeout: 10_000,
    windowsHide: true,
    env: { NODE_ENV: "test", SystemRoot: process.env["SystemRoot"] },
  });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

it("lists the four Device Farm suites in order without opening a session", () => {
  withSuite((directory) => {
    for (const folder of ["fixtures", "specs"]) {
      fs.cpSync(path.join(source, folder), path.join(directory, folder), {
        recursive: true,
      });
    }
    fs.copyFileSync(
      path.join(source, "lib/driver.cjs"),
      path.join(directory, "lib/driver.cjs")
    );
    fs.mkdirSync(path.join(directory, "node_modules"));
    fs.writeFileSync(
      path.join(directory, "node_modules/webdriverio.js"),
      'exports.remote = () => { throw new Error("Unexpected session"); };'
    );

    const { status, output } = runNode(directory, [
      "-e",
      `const fs = require("node:fs");
       const files = fs.readdirSync("specs").filter(file => file.endsWith(".spec.cjs")).sort();
       console.log(JSON.stringify(Object.fromEntries(files.map(file => [file, require("./specs/" + file)]))));`,
    ]);
    expect(status).toBe(0);
    expect(JSON.parse(output)).toEqual({
      "e2ee-capabilities.probe.spec.cjs": [
        "records E2EE engine capabilities on the signed-out home page",
      ],
      "legacy-browser-notice.probe.spec.cjs": [
        "records whether the legacy-browser notice shows",
      ],
      "native-android.smoke.spec.cjs": [
        "launches the shell app",
        "boots the remote 6529 frontend inside the WebView",
        "navigates via mobile6529:// deep links",
      ],
      "web.smoke.spec.cjs": [
        "renders / without crashing",
        "renders /the-memes without crashing",
        "renders /network without crashing",
        "renders /waves/05b14183-e153-4e47-bc66-42a0f49102d4 without crashing",
        "serves the 6529 app shell on the home page",
        "keeps the mobile viewport free of horizontal overflow",
        "long-press on a wave message opens the touch action sheet",
      ],
    });
  });
});

function exercise(mode: string) {
  withSuite((directory) => {
    const fixture = `
      const { deviceSuite } = require("./lib/device-suite.cjs");
      const mode = ${JSON.stringify(mode)};
      let sessions = 0;
      let attempts = 0;
      const log = (step) => console.log("event:" + step);
      deviceSuite(module, {
        title: "fixture",
        retry: mode !== "probe",
        async start() {
          const id = ++sessions;
          log("open" + id);
          if (mode === "startup") throw new Error("could not start");
          return { id, async deleteSession() {
            log("close" + id);
            if (id === 1 && mode === "lost") throw new Error("offline");
            if (id === 1 && mode === "stalled") await new Promise(() => {});
          } };
        },
        onFailure: mode === "probe" ? undefined : async (driver, label) => {
          log("screenshot-" + label + driver.id);
          if (mode === "captureTimeout") await new Promise(() => {});
          if (mode === "screenshot") throw new Error("capture error");
        },
      }, (it) => {
        it("first case", async (driver) => {
          log("try" + driver.id);
          if (++attempts === 1 && ["timeout", "lost", "stalled"].includes(mode)) {
            await new Promise(() => {});
          }
          if (attempts === 1 || ["terminal", "screenshot", "captureTimeout"].includes(mode)) {
            throw new Error("original test error");
          }
        });
        it("next case", async (driver) => { log("next" + driver.id); });
      }, 200);
    `;
    fs.writeFileSync(path.join(directory, "fixture.cjs"), fixture);
    const { output, status } = runNode(directory, [
      "--test",
      "--test-concurrency=1",
      "--test-reporter=spec",
      "fixture.cjs",
    ]);
    expect(status).toBe(
      ["once", "timeout", "lost", "stalled"].includes(mode) ? 0 : 1
    );
    if (mode === "lost" || mode === "stalled") {
      expect(output).toContain(
        "Could not confirm the timed-out session closed"
      );
    }
    if (mode === "screenshot" || mode === "captureTimeout") {
      expect(output).toContain("Could not save the failure screenshot");
      expect(output).toContain("original test error");
    }
    expect(output.match(/event:[\w-]+/g)?.map((item) => item.slice(6))).toEqual(
      expectedEvents[mode]
    );
  });
}

const retryAfterTimeout = [
  "open1",
  "try1",
  "close1",
  "open2",
  "try2",
  "next2",
  "close2",
];
const finalFailure = [
  "open1",
  "try1",
  "try1",
  "screenshot-first-case1",
  "next1",
  "close1",
];
const expectedEvents: Record<string, string[]> = {
  once: ["open1", "try1", "try1", "next1", "close1"],
  terminal: finalFailure,
  screenshot: finalFailure,
  captureTimeout: [
    "open1",
    "try1",
    "try1",
    "screenshot-first-case1",
    "close1",
    "open2",
    "next2",
    "close2",
  ],
  probe: ["open1", "try1", "next1", "close1"],
  startup: ["open1"],
  timeout: retryAfterTimeout,
  lost: retryAfterTimeout,
  stalled: retryAfterTimeout,
};

it.each(Object.keys(expectedEvents))(
  "handles %s failures in a serial suite",
  exercise
);
