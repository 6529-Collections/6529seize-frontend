import { createFromSource } from "fumadocs-core/search/server";
import { referenceSearchText } from "@/lib/openapi";
import { source } from "@/lib/source";

// Exported once at build time as search.json; the browser searches it.
export const dynamic = "force-static";
export const revalidate = false;

export const { staticGET: GET } = createFromSource(source, {
  buildIndex(page) {
    const index = {
      id: page.url,
      url: page.url,
      title: page.data.title ?? "",
      description: page.data.description,
      structuredData: page.data.structuredData,
    };
    if (page.type !== "openapi") return index;

    // Endpoint pages are also found by method, path and operation ID.
    const props = page.data.getOpenAPIPageProps();
    const text = referenceSearchText(
      props.operations ?? [],
      page.data.getSchema().bundled
    );
    return {
      ...index,
      keywords: text,
      structuredData: {
        ...index.structuredData,
        contents: [
          ...index.structuredData.contents,
          { heading: undefined, content: text },
        ],
      },
    };
  },
});
