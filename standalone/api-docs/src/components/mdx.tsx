import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import { DocsLabel } from "@/components/docs-label";

/** Opens a public, anonymous GET in a new tab so the reader sees live JSON. */
function OpenLiveJson({ href }: Readonly<{ href: string }>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="not-prose border-fd-border bg-fd-card text-fd-foreground hover:bg-fd-accent focus-visible:outline-fd-ring inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <DocsLabel name="apiDocs.liveJson" />
      <span aria-hidden="true">↗</span>
      <span className="sr-only">
        <DocsLabel name="apiDocs.newTab" />
      </span>
    </a>
  );
}

export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    OpenLiveJson,
    ...components,
  } satisfies MDXComponents;
}
