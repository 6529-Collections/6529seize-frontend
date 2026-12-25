/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";

/**
 * tests/support/chainOps.ts is test data, generated from the 6529
 * validator's schema: the Transactions page reads GET /v1/ops live. No
 * file the site builds (app/, components/, lib/) may import it, or any
 * other test support.
 */

const ROOT = path.join(__dirname, "..", "..", "..");
const SOURCE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "node_modules" ? [] : sources(full);
    }
    return SOURCE.test(entry.name) ? [full] : [];
  });
}

describe("the site's code", () => {
  it("never imports the test data or other test support", () => {
    const files = ["app", "components", "lib"].flatMap((dir) =>
      sources(path.join(ROOT, dir))
    );
    expect(files.length).toBeGreaterThan(100);
    const importing = files.filter((file) =>
      /from\s+["'][^"']*tests\/support\/|import\(\s*["'][^"']*tests\/support\/|require\(\s*["'][^"']*tests\/support\/|chainOps["']/.test(
        fs.readFileSync(file, "utf8")
      )
    );
    expect(importing.map((file) => path.relative(ROOT, file))).toEqual([]);
  });
});
