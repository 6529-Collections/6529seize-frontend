import { load } from "js-yaml";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-static";

export async function GET(): Promise<Response> {
  const yaml = await readFile(join(process.cwd(), "openapi.yaml"), "utf8");
  const spec = load(yaml) as {
    paths?: {
      "/drops"?: {
        post?: { "x-6529-signed-chat-drop-node-example"?: unknown };
      };
    };
  };
  const example =
    spec.paths?.["/drops"]?.post?.["x-6529-signed-chat-drop-node-example"];
  if (typeof example !== "string" || example.trim().length === 0) {
    throw new Error("Missing the POST /drops Node.js example in openapi.yaml");
  }

  return new Response(example, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="signed-chat-drop.mjs"',
    },
  });
}
