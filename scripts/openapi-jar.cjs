const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const version = "7.10.0";
const generatorPin = {
  bytes: 30147456,
  digest:
    "615e014705af34861e789e0b2a11075d3c80db134f881e937265479a4a83996e",
};
const url = `https://repo.maven.apache.org/maven2/org/openapitools/openapi-generator-cli/${version}/openapi-generator-cli-${version}.jar`;

const cachePath = `node_modules/@openapitools/openapi-generator-cli/versions/${version}.jar`;
const replaceHint = `Replace ${cachePath} with a verified copy.`;

function verify(data, { bytes, digest }, cached = false) {
  if (
    data.length !== bytes ||
    createHash("sha256").update(data).digest("hex") !== digest
  ) {
    const hint = cached ? ` ${replaceHint}` : "";
    throw new Error(
      `OpenAPI Generator ${version} failed SHA-256 verification.${hint}`
    );
  }
}

// The workflows' shortest backoff is 30 seconds. If Maven asks for more,
// stop this job instead of sending another request before that deadline.
class RetryLaterError extends Error {
  name = "RetryLaterError";
}

async function download(pin) {
  const { bytes } = pin;
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(90_000),
  });
  if (response.status !== 200 || response.redirected || !response.body) {
    await response.body?.cancel();
    const retry = response.headers.get("retry-after");
    const advice = /^\d+$/.test(retry) ? ` (Retry-After: ${retry})` : "";
    const message = `OpenAPI Generator HTTP ${response.status}${advice}`;
    if (retry !== null && (!advice || Number(retry) > 30)) {
      throw new RetryLaterError(message);
    }
    throw new Error(message);
  }

  const size = response.headers.get("content-length");
  if (size !== null && size !== String(bytes)) {
    await response.body.cancel();
    throw new Error("Unexpected OpenAPI Generator content length");
  }

  const data = Buffer.alloc(bytes);
  let offset = 0;
  for await (const chunk of response.body) {
    if (offset + chunk.length > bytes) {
      throw new Error("OpenAPI Generator download exceeded the pinned size");
    }
    data.set(chunk, offset);
    offset += chunk.length;
  }
  verify(data.subarray(0, offset), pin);
  return data;
}

// Keep the CLI's own versions directory so verified local installs work offline.
// Do not invoke even "version" before verifying the executable.
async function prepareOpenApiJar(cliDir, config, pin) {
  if (
    config.version !== version ||
    config.storageDir !== undefined ||
    config.useDocker
  ) {
    throw new Error(
      "Update the pinned OpenAPI Generator and its checksum together"
    );
  }
  const dir = path.join(fs.realpathSync(cliDir), "versions");
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.lstatSync(dir).isDirectory()) {
    throw new Error("Unexpected OpenAPI Generator storage");
  }
  const jar = path.join(dir, `${version}.jar`);
  if (verifyCachedJar(jar, pin)) return;
  await install(dir, jar, pin);
  if (!verifyCachedJar(jar, pin)) {
    throw new Error(`Missing OpenAPI Generator file. ${replaceHint}`);
  }
}

function openJar(jar) {
  return fs.openSync(
    jar,
    fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW ?? 0) |
      (fs.constants.O_NONBLOCK ?? 0)
  );
}

function verifyCachedJar(jar, pin) {
  let fd;
  try {
    fd = openJar(jar);
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  try {
    const info = fs.fstatSync(fd, { bigint: true });
    if (!info.isFile() || info.size !== BigInt(pin.bytes)) {
      throw new Error(`Invalid OpenAPI Generator file. ${replaceHint}`);
    }
    verify(fs.readFileSync(fd), pin, true);
    verifyInstalledPath(jar, info);
    return true;
  } finally {
    fs.closeSync(fd);
  }
}

function verifyInstalledPath(jar, verified) {
  // Windows may report device 0 for lstat and the volume ID for fstat.
  // Compare like descriptors and independently reject links at the CLI path.
  const current = openJar(jar);
  try {
    const reopened = fs.fstatSync(current, { bigint: true });
    const entry = fs.lstatSync(jar, { bigint: true });
    if (
      !entry.isFile() ||
      !reopened.isFile() ||
      entry.ino !== reopened.ino ||
      reopened.dev !== verified.dev ||
      reopened.ino !== verified.ino
    ) {
      throw new Error("OpenAPI Generator file changed during verification");
    }
  } finally {
    fs.closeSync(current);
  }
}

async function install(dir, jar, pin) {
  if (["true", "1"].includes(process.env["npm_config_offline"])) {
    throw new Error(
      `Offline mode requires a verified OpenAPI Generator at ${cachePath}`
    );
  }

  const data = await download(pin);
  const scratch = fs.mkdtempSync(path.join(dir, ".verified-"));
  const temp = path.join(scratch, "generator.jar");
  try {
    fs.writeFileSync(temp, data, { flag: "wx" });
    try {
      fs.linkSync(temp, jar);
    } catch (error) {
      // A concurrent winner is verified by the caller before the CLI runs.
      if (error.code !== "EEXIST") throw error;
    }
  } finally {
    fs.rmSync(temp, { force: true });
    fs.rmdirSync(scratch);
  }
}

function preparePinnedOpenApiJar() {
  return prepareOpenApiJar(
    path.resolve(
      __dirname,
      "../node_modules/@openapitools/openapi-generator-cli"
    ),
    require("../openapitools.json")["generator-cli"],
    generatorPin
  );
}

if (require.main === module) {
  require("./require-6529-command.cjs");
  preparePinnedOpenApiJar().catch((error) => {
    console.error(error.message);
    process.exitCode = error instanceof RetryLaterError ? 78 : 1;
  });
}

module.exports = { prepareOpenApiJar, preparePinnedOpenApiJar };
