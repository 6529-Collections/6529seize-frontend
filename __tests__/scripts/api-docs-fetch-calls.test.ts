import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MODULE = pathToFileURL(
  path.join(process.cwd(), "standalone/api-docs/scripts/fetch-calls.mjs")
).href;

type FetchCall = {
  url: string;
  method?: string;
  error?: "url" | "escape" | "quoted-substitution" | "method";
};

/**
 * Reads each `fetch(...)` source with the docs check's reader, in Node, since
 * the reader is an ES module of the docs site.
 */
function read(sources: readonly string[]): FetchCall[] {
  const script = `
    import { readFetchCall } from ${JSON.stringify(MODULE)};
    const sources = JSON.parse(process.argv[1]);
    console.log(JSON.stringify(sources.map((text) =>
      readFetchCall(text, text.indexOf("("), text.search(/["'\`]/))
    )));
  `;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script, JSON.stringify(sources)],
    { encoding: "utf8" }
  );
  if (result.status !== 0) throw new Error(result.stderr);
  return JSON.parse(result.stdout) as FetchCall[];
}

const URL = "https://api.6529.io/api/waves";

describe("API docs check: reading fetch() calls", () => {
  it("reads the method from the options object's own method key", () => {
    const calls = read([
      `fetch("${URL}")`,
      `fetch("${URL}", { headers: { a: "b" } })`,
      `fetch("${URL}", { method: "post" })`,
      `fetch("${URL}", { headers: { method: "GET", "X-Label": ")" }, method: "POST" })`,
      `fetch("${URL}", {\n  // method: "GET",\n  method: "PUT",\n})`,
      `fetch("${URL}", { body: JSON.stringify(x)// don't, ok\n, method: "POST" })`,
      `fetch("${URL}", { headers: h()/* a, b */, method: "POST" })`,
      `fetch("${URL}", { method: "GET", method: "DELETE" })`,
      `fetch("${URL}", { get: 1, set: 2, async: 3, method: "PATCH" })`,
      `fetch("${URL}", { headers: { get x() { return 1; }, ["y"]: 2 } })`,
    ]);
    expect(calls.map((call) => call.method ?? call.error)).toEqual([
      "GET",
      "GET",
      "POST",
      "POST",
      "PUT",
      "POST",
      "POST",
      "DELETE",
      "PATCH",
      "GET",
    ]);
  });

  it("refuses a method it cannot be sure of", () => {
    const calls = read([
      `fetch("${URL}", init)`,
      `fetch("${URL}", { method: verb })`,
      `fetch("${URL}", { method: "GET" + suffix })`,
      `fetch("${URL}", { method: \`GE\${t}\` })`,
      `fetch("${URL}", { method: "GET", ...options })`,
      `fetch("${URL}", { method: "GET", ["method"]: "POST" })`,
      `fetch("${URL}", { method })`,
      `fetch("${URL}", { method() { return "POST"; } })`,
      `fetch("${URL}", { get method() { return "POST"; } })`,
      `fetch("${URL}", { get /* comment */ method() { return "POST"; } })`,
      `fetch("${URL}", { get ["method"]() { return "POST"; } })`,
      `fetch("${URL}", { async *method() {} })`,
      `fetch("${URL}", { "meth\\u006fd": "POST" })`,
    ]);
    expect(calls.map((call) => call.error)).toEqual(Array(13).fill("method"));
  });

  it("reads the URL literal, and refuses one JavaScript would not send as written", () => {
    const calls = read([
      `fetch(\`https://api.6529.io/api/v2/waves?name=\${encodeURIComponent(name)}&page_size=50\`)`,
      `fetch("${URL}" + query)`,
      `fetch("${URL}/\${id}")`,
      `fetch('${URL}/\${id')`,
      `fetch("${URL}?name=abc\\u0026page_szie=50")`,
      `fetch(\`${URL}?name=\${name}\\u0026page_szie=50\`)`,
      `fetch(\`${URL}?name=\${name.replace(/\\s/g, "")}\`)`,
    ]);
    expect(calls[0]).toEqual({
      url: "https://api.6529.io/api/v2/waves?name=${}&page_size=50",
      method: "GET",
    });
    expect(calls[1]).toEqual({ url: URL, error: "url" });
    // A quoted string sends `${id}` as text, and a lone `${` stays inside it.
    expect(calls[2]).toEqual({
      url: `${URL}/\${id}`,
      error: "quoted-substitution",
    });
    expect(calls[3]).toEqual({
      url: `${URL}/\${id`,
      error: "quoted-substitution",
    });
    // An escape can send characters the check would not read, such as `&`.
    expect(calls[4]).toMatchObject({ error: "escape" });
    expect(calls[5]).toMatchObject({ error: "escape" });
    // A backslash in a substitution's code is not part of the URL text.
    expect(calls[6]).toEqual({ url: `${URL}?name=\${}`, method: "GET" });
  });
});
