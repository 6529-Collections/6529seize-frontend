import { loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";
import { openapi, referenceSourceOptions } from "@/lib/openapi";

// Guides live in content/docs; their order is content/docs/meta.json.
const docs = defineDocs({ dir: "content/docs" });

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    openapi: await openapi.staticSource(referenceSourceOptions),
  },
  {
    baseUrl: "/",
    plugins: [openapi.loaderPlugin()],
  }
);
