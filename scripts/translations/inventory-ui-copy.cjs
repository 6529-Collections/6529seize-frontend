"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const { isUiSource } = require("./ui-copy.cjs");
const { inventory } = require("./ui-copy-routes.cjs");

function main() {
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }
  );
  const sources = new Set(files.split("\0").filter(isUiSource).sort());
  const unregister = require("tsx/cjs/api").register();
  try {
    const { EN_US_MESSAGES } = require("../../i18n/messages/en-US.complete.ts");
    const result = inventory(
      sources,
      (file) => fs.readFileSync(file, "utf8"),
      EN_US_MESSAGES
    );
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } finally {
    unregister();
  }
}

if (require.main === module) main();
