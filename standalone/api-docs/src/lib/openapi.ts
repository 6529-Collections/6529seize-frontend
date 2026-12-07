import { readFile } from "node:fs/promises";
import path from "node:path";
import { createOpenAPI } from "fumadocs-openapi/server";
import type { OpenAPISourceOptions } from "fumadocs-openapi/server";
import { parse } from "yaml";
import { REFERENCE_CHAPTERS } from "@/lib/reference-chapters";

/** The public API the reference describes. */
export const PUBLIC_API_BASE = "https://api.6529.io/api";

/**
 * The frontend's copy of the backend contract. Frontend PRs update it (for
 * example with `scripts/refresh-api.sh`); nothing syncs it automatically.
 * The build runs from this folder, two levels below the repo.
 */
const CONTRACT_PATH = path.resolve(process.cwd(), "../../openapi.yaml");

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
] as const;

type HttpMethod = (typeof HTTP_METHODS)[number];
type OpenAPIDocument = {
  servers?: { url: string; description?: string }[];
  paths?: Record<string, Record<string, unknown>>;
  components?: Record<string, Record<string, unknown>>;
  tags?: { name: string }[];
};

function missingOperationError(operationId: string): Error {
  return new Error(
    `The API reference selects ${operationId}, but openapi.yaml no longer has it. ` +
      "Update standalone/api-docs/content/reference.json " +
      "(see ops/skills/api-docs/SKILL.md)."
  );
}

/** Every `#/components/<type>/<name>` reference inside `value`. */
function collectComponentRefs(value: unknown, found: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectComponentRefs(item, found);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (
      key === "$ref" &&
      typeof child === "string" &&
      child.startsWith("#/components/")
    ) {
      found.add(child);
    } else {
      collectComponentRefs(child, found);
    }
  }
}

/**
 * Keeps the selected operations and every component they reach, following
 * references transitively, so each page embeds a small document in which
 * all `$ref`s still resolve, not the whole contract.
 */
function selectOperations(document: OpenAPIDocument): OpenAPIDocument {
  const paths: Record<string, Record<string, unknown>> = {};
  const usedTags = new Set<string>();
  for (const chapter of REFERENCE_CHAPTERS) {
    for (const { operationId } of chapter.operations) {
      const found = findOperation(document, operationId);
      if (!found) throw missingOperationError(operationId);
      const { "x-6529-router": _internal, ...operation } =
        found.operation as Record<string, unknown>;
      // Path-level fields (shared parameters, summary) apply to every method.
      const pathItem = document.paths?.[found.path] ?? {};
      const shared = Object.fromEntries(
        Object.entries(pathItem).filter(
          ([key]) => !(HTTP_METHODS as readonly string[]).includes(key)
        )
      );
      paths[found.path] = {
        ...shared,
        ...paths[found.path],
        [found.method]: operation,
      };
      for (const tag of (operation["tags"] as string[] | undefined) ?? []) {
        usedTags.add(tag);
      }
    }
  }

  const components: Record<string, Record<string, unknown>> = {
    // Security requirements name schemes instead of referencing them.
    ...(document.components?.["securitySchemes"]
      ? { securitySchemes: document.components["securitySchemes"] }
      : {}),
  };
  const pending = new Set<string>();
  collectComponentRefs(paths, pending);
  const done = new Set<string>();
  while (pending.size > 0) {
    const [ref] = pending;
    pending.delete(ref!);
    if (done.has(ref!)) continue;
    done.add(ref!);
    const [, , type, name] = ref!.split("/");
    const component = document.components?.[type!]?.[name!];
    if (component === undefined) continue;
    const group = components[type!] ?? {};
    group[name!] = component;
    components[type!] = group;
    collectComponentRefs(component, pending);
  }

  return {
    ...document,
    paths,
    components,
    tags: document.tags?.filter((tag) => usedTags.has(tag.name)),
  };
}

/**
 * The contract, read in full so every nested `$ref` resolves, then narrowed
 * to the selected operations. Two changes for readers: the server is the
 * public API (the contract says `/api`, relative to wherever it is served),
 * and the backend's internal `x-6529-router` metadata is left out.
 */
async function loadContract(): Promise<OpenAPIDocument> {
  const contract = parse(
    await readFile(CONTRACT_PATH, "utf8")
  ) as OpenAPIDocument;
  const document = selectOperations(contract);
  document.servers = [{ url: PUBLIC_API_BASE, description: "Public 6529 API" }];
  return document;
}

export const openapi = createOpenAPI({
  input: { "6529": loadContract as () => Promise<never> },
});

interface FoundOperation {
  path: string;
  method: HttpMethod;
  operation: { description?: string; deprecated?: boolean };
}

function findOperation(
  document: OpenAPIDocument,
  operationId: string
): FoundOperation | undefined {
  for (const [routePath, pathItem] of Object.entries(document.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method] as
        | { operationId?: string; description?: string; deprecated?: boolean }
        | undefined;
      if (operation?.operationId === operationId) {
        return { path: routePath, method, operation };
      }
    }
  }
  return undefined;
}

/**
 * One page per selected operation, grouped by chapter in the order of
 * `REFERENCE_CHAPTERS`. A missing operation stops the build.
 */
export const referenceSourceOptions: OpenAPISourceOptions = {
  baseDir: "reference",
  meta: true,
  per: "custom",
  toPages(builder) {
    const document = builder.document as OpenAPIDocument;
    for (const chapter of REFERENCE_CHAPTERS) {
      const entries = chapter.operations.map(({ operationId, slug, title }) => {
        const found = findOperation(document, operationId);
        if (!found) throw missingOperationError(operationId);
        return {
          type: "operation" as const,
          schemaId: builder.id,
          path: `${chapter.slug}/${slug}.mdx`,
          item: { path: found.path, method: found.method },
          info: {
            title,
            description: found.operation.description,
            deprecated: found.operation.deprecated,
          },
        };
      });
      builder.create({
        type: "group",
        schemaId: builder.id,
        path: chapter.slug,
        info: { title: chapter.title },
        entries,
      });
    }
  },
};

/**
 * Text added to an endpoint page's search entry: method, full path and
 * operation ID, so searching `session-login` or `getWavesV2` finds it.
 */
export function referenceSearchText(
  operations: { path: string; method: string }[],
  document: { paths?: unknown }
): string {
  const paths = (document.paths ?? {}) as OpenAPIDocument["paths"];
  return operations
    .map(({ path: routePath, method }) => {
      const operation = paths?.[routePath]?.[method] as
        | { operationId?: string }
        | undefined;
      return [
        method.toUpperCase(),
        `/api${routePath}`,
        operation?.operationId ?? "",
      ].join(" ");
    })
    .join("\n");
}
