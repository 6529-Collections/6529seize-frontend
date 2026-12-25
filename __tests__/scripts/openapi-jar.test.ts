/** @jest-environment node */

import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";

type Options = {
  version: string;
  storageDir?: string;
  useDocker?: boolean;
};

const { preparePinnedOpenApiJar } =
  require("../../scripts/openapi-jar.cjs") as {
    preparePinnedOpenApiJar: (
      nodeModulesDir: string,
      settings: Options,
      pin: { bytes: number; digest: string }
    ) => Promise<string>;
  };

const sample = Buffer.from("fixture");
const pin = {
  bytes: sample.length,
  digest: createHash("sha256").update(sample).digest("hex"),
};
const config = { version: "7.10.0" };
const previous = process.env["npm_config_offline"];
let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "openapi-"));
  delete process.env["npm_config_offline"];
});

afterEach(() => {
  jest.restoreAllMocks();
  if (previous === undefined) delete process.env["npm_config_offline"];
  else process.env["npm_config_offline"] = previous;
  fs.rmSync(dir, { recursive: true, force: true });
});

function unexpectedFetch(): never {
  throw new Error("Unexpected network access");
}

function setup(respond: typeof fetch) {
  const request = jest.spyOn(globalThis, "fetch").mockImplementation(respond);
  const jar = path.join(
    fs.realpathSync(dir),
    ".openapi-generator",
    "7.10.0.jar"
  );
  const prepare = (settings: Options = config) =>
    preparePinnedOpenApiJar(dir, settings, pin);
  return { jar, prepare, request };
}

test("verifies a cold download and rechecks the cached bytes offline", async () => {
  const { jar, prepare, request } = setup(async (url, options) => {
    expect(url).toBe(
      "https://repo.maven.apache.org/maven2/org/openapitools/openapi-generator-cli/7.10.0/openapi-generator-cli-7.10.0.jar"
    );
    expect(options?.redirect).toBe("error");
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    return new Response("fixture");
  });
  await expect(prepare()).resolves.toBe(jar);
  expect(fs.readFileSync(jar)).toEqual(sample);
  process.env["npm_config_offline"] = "true";
  await expect(prepare()).resolves.toBe(jar);
  fs.writeFileSync(jar, "changed");
  await expect(prepare()).rejects.toThrow(/SHA-256/);
  expect(request).toHaveBeenCalledTimes(1);
});

test("requires an exact config and never downloads offline", async () => {
  const { prepare, request } = setup(unexpectedFetch);
  await expect(prepare({ version: "7.11.0" })).rejects.toThrow(/pinned/);
  await expect(prepare({ ...config, useDocker: true })).rejects.toThrow(
    /pinned/
  );
  await expect(prepare({ ...config, storageDir: "other" })).rejects.toThrow(
    /pinned/
  );
  process.env["npm_config_offline"] = "true";
  await expect(prepare()).rejects.toThrow(/Offline/);
  expect(request).toHaveBeenCalledTimes(0);
});

for (const [body, reason] of [
  ["short", /SHA-256/],
  ["changed", /SHA-256/],
  ["excess data", /pinned size/],
] as const) {
  test(`rejects ${body} without publishing the JAR`, async () => {
    const { jar, prepare } = setup(async () => new Response(body));
    await expect(prepare()).rejects.toMatchObject({
      name: "NonRetryableError",
      message: expect.stringMatching(reason),
    });
    expect(fs.existsSync(jar)).toBe(false);
  });
}

for (const status of [404, 429]) {
  test(`reports ${status} and respects Retry-After`, async () => {
    const { jar, prepare, request } = setup(async () => {
      return new Response(null, { status, headers: { "Retry-After": "5043" } });
    });
    await expect(prepare()).rejects.toMatchObject({
      name: "NonRetryableError",
      message: expect.stringMatching(/Retry-After: 5043/),
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(jar)).toBe(false);
  });
}

test("allows the workflow to retry after the requested short wait", async () => {
  const { prepare } = setup(async () => {
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "30" },
    });
  });
  await expect(prepare()).rejects.toMatchObject({
    name: "Error",
    message: expect.stringMatching(/Retry-After: 30/),
  });
});

for (const winner of ["fixture", "changed"]) {
  test(`does not overwrite a concurrent ${winner} installation`, async () => {
    let original: number | undefined;
    const { jar, prepare } = setup(async () => {
      const fd = fs.openSync(jar, "wx");
      try {
        fs.writeFileSync(fd, winner);
        original = fs.fstatSync(fd).ino;
      } finally {
        fs.closeSync(fd);
      }
      return new Response("fixture");
    });
    if (winner === "fixture") await prepare();
    else await expect(prepare()).rejects.toThrow(/SHA-256/);
    const fd = fs.openSync(jar, "r");
    try {
      expect(fs.readFileSync(fd, "utf8")).toBe(winner);
      expect(fs.fstatSync(fd).ino).toBe(original);
    } finally {
      fs.closeSync(fd);
    }
    expect(fs.readdirSync(path.dirname(jar))).toEqual(["7.10.0.jar"]);
  });
}

for (const changed of [false, true]) {
  test(`compares open file identities (device changed: ${changed})`, async () => {
    const { prepare } = setup(async () => new Response("fixture"));
    const actual = fs.fstatSync;
    let checks = 0;
    jest.spyOn(fs, "fstatSync").mockImplementation((fd, options) => {
      const info = actual(fd, options);
      if (typeof info.dev !== "bigint") return info;
      checks += 1;
      const dev = changed && checks === 2 ? 12n : 11n;
      return Object.assign(info, { dev });
    });

    if (changed) await expect(prepare()).rejects.toThrow(/file changed/);
    else await prepare();
    expect(checks).toBe(2);
  });
}

test("rejects mismatched Content-Length before writing", async () => {
  const { jar, prepare } = setup(async () => {
    return new Response("fixture", { headers: { "Content-Length": "2" } });
  });
  await expect(prepare()).rejects.toMatchObject({
    name: "NonRetryableError",
    message: expect.stringMatching(/content length/),
  });
  expect(fs.existsSync(jar)).toBe(false);
});

test("rejects a file in place of the cache directory", async () => {
  const { jar, prepare, request } = setup(unexpectedFetch);
  fs.writeFileSync(path.dirname(jar), "unrelated");
  await expect(prepare()).rejects.toBeDefined();
  expect(fs.readFileSync(path.dirname(jar), "utf8")).toBe("unrelated");
  expect(request).toHaveBeenCalledTimes(0);
});

test("rejects a linked cache directory before downloading", async () => {
  const { jar, prepare, request } = setup(unexpectedFetch);
  const other = path.join(dir, "other");
  fs.mkdirSync(other);
  fs.symlinkSync(other, path.dirname(jar), "junction");
  await expect(prepare()).rejects.toThrow(/storage/);
  expect(fs.readdirSync(other)).toEqual([]);
  expect(request).not.toHaveBeenCalled();
});

test("rejects a partial local JAR without downloading or overwriting", async () => {
  const { jar, prepare, request } = setup(unexpectedFetch);
  fs.mkdirSync(path.dirname(jar));
  fs.writeFileSync(jar, "short");
  await expect(prepare()).rejects.toThrow(/Invalid OpenAPI/);
  expect(request).toHaveBeenCalledTimes(0);
  expect(fs.readFileSync(jar, "utf8")).toBe("short");
});

test.each([
  ["app-pr-ci.yml", "app-checks"],
  ["production-build-artifact.yml", "build-production-artifact"],
] as const)("verifies the same cache before building in %s", (file, job) => {
  const workflow = fs.readFileSync(
    path.join(__dirname, "../../.github/workflows", file),
    "utf8"
  );
  const steps: { name?: string; run?: string }[] =
    YAML.parse(workflow).jobs[job].steps;
  const verifyIndex = steps.findIndex(
    (step) => step.name === "Fetch the OpenAPI generator jar"
  );
  const buildIndex = steps.findIndex((step) =>
    step.run?.includes("./bin/6529 run build:ci")
  );
  expect(verifyIndex).toBeGreaterThanOrEqual(0);
  expect(buildIndex).toBeGreaterThan(verifyIndex);
  expect(workflow).toContain("node_modules/.openapi-generator/$version.jar");
  expect(workflow).not.toContain("node_modules/@openapitools/");
  expect(steps[verifyIndex]?.run).toContain(
    "timeout 90 ./bin/6529 exec node scripts/openapi-jar.cjs"
  );
  expect(steps[verifyIndex]?.run).toContain('[ "$?" -eq 78 ]');
});
