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
    env: { SystemRoot: process.env["SystemRoot"] },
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
          return { id, async deleteSession() { log("close" + id); } };
        },
        onFailure: mode === "probe" ? undefined : async (driver, label) => {
          log("screenshot-" + label + driver.id);
        },
      }, (it) => {
        it("first case", async (driver) => {
          log("try" + driver.id);
          if (++attempts === 1 && mode === "timeout") {
            await new Promise(() => {});
          }
          if (attempts === 1 || mode === "terminal") throw new Error("failure");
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
    expect(status).toBe(["once", "timeout"].includes(mode) ? 0 : 1);
    expect(output.match(/event:[\w-]+/g)?.map((item) => item.slice(6))).toEqual(
      expectedEvents[mode]
    );
  });
}

const expectedEvents: Record<string, string[]> = {
  once: ["open1", "try1", "try1", "next1", "close1"],
  terminal: [
    "open1",
    "try1",
    "try1",
    "screenshot-first-case1",
    "next1",
    "close1",
  ],
  probe: ["open1", "try1", "next1", "close1"],
  startup: ["open1"],
  timeout: ["open1", "try1", "close1", "open2", "try2", "next2", "close2"],
};

it.each(Object.keys(expectedEvents))(
  "handles %s failures in a serial suite",
  exercise
);
