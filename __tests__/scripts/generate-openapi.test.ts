/** @jest-environment node */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { runGenerator } = require("../../scripts/generate-openapi.cjs") as {
  runGenerator: (
    jar: string,
    directory: string,
    javaOpts: string | undefined,
    spawn: typeof import("node:child_process").spawnSync
  ) => string;
};

let directory: string;
let models: string;
let model: string;
const jar = "C:\\build cache\\.openapi-generator\\7.10.0.jar";

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "openapi generator-"));
  models = path.join(directory, "tmp_gen_outp", "models");
  model = path.join(models, "ApiDrop.ts");
  fs.mkdirSync(models, { recursive: true });
});

afterEach(() => {
  fs.rmSync(directory, { recursive: true, force: true });
});

test("passes the exact JAR path, quoted JVM flags and model settings to Java", () => {
  const spawn = jest.fn().mockReturnValue({ status: 0 });
  fs.writeFileSync(model, "export interface ApiDrop {}");
  const options =
    '-Xmx1g -Dlabel="two words" --add-opens java.base/java.time=ALL-UNNAMED';

  expect(runGenerator(jar, directory, options, spawn)).toBe(models);
  expect(spawn).toHaveBeenCalledTimes(1);
  expect(spawn).toHaveBeenCalledWith(
    "java",
    [
      "-Xmx1g",
      "-Dlabel=two words",
      "--add-opens=java.base/java.time=ALL-UNNAMED",
      "-jar",
      jar,
      "generate",
      "-i",
      "openapi.yaml",
      "-g",
      "typescript",
      "-o",
      "tmp_gen_outp",
      "--additional-properties=modelPropertyNaming=snake_case",
    ],
    { cwd: directory, stdio: "inherit", shell: false }
  );
});

test("requires a nonempty model even when Java exits successfully", () => {
  const spawn = jest.fn().mockReturnValue({ status: 0 });
  const generate = () => runGenerator(jar, directory, undefined, spawn);
  expect(generate).toThrow(/ApiDrop/);
  fs.writeFileSync(model, "");
  expect(generate).toThrow(/ApiDrop/);
});

test.each([
  "-jar other.jar",
  "--module=other",
  "main",
  "@args",
  "-Xmx1g | other",
  "--add-opens",
  "--add-opens -jar",
  '-Dname="unclosed',
])("rejects invalid JAVA_OPTS before spawning Java (%#)", (options) => {
  const spawn = jest.fn();
  expect(() => runGenerator(jar, directory, options, spawn)).toThrow(
    /JAVA_OPTS/
  );
  expect(spawn).not.toHaveBeenCalled();
});

test.each([
  [{ error: new Error("missing java"), status: null }, /missing java/],
  [{ signal: "SIGTERM", status: null }, /SIGTERM/],
  [{ status: 2 }, /status 2/],
] as const)(
  "propagates Java launch and generation failures (%#)",
  (result, error) => {
    const spawn = jest.fn().mockReturnValue(result);
    expect(() => runGenerator(jar, directory, undefined, spawn)).toThrow(error);
  }
);
