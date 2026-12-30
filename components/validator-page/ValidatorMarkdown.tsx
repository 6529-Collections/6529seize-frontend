import type { ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(textOf).join("");
  }
  if (typeof node === "object" && node !== null && "props" in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
}

/** "Add 6529's two sentries" becomes "add-6529s-two-sentries". */
function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/['’]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

/** The page's second-level headings, for its table of contents. */
export function getMarkdownSections(
  markdown: string,
  sourceMarkdown?: string
): { readonly id: string; readonly title: string }[] {
  const ids = sourceMarkdown
    ?.split("\n")
    .filter((line) => line.startsWith("## "));
  return markdown
    .split("\n")
    .filter((line) => line.startsWith("## "))
    .map((line, index) => {
      const title = line.slice(3).trim();
      return {
        id: slugifyHeading(ids?.[index]?.slice(3).trim() ?? title),
        title,
      };
    });
}

type RenderHeading = (title: string) => ReactNode;
type RenderProse = (children: ReactNode) => ReactNode;

function Heading({
  renderHeading,
  level,
  id,
  children,
}: {
  readonly renderHeading?: RenderHeading | undefined;
  readonly level: "h2" | "h3";
  readonly id?: string | undefined;
  readonly children: ReactNode;
}) {
  const label =
    renderHeading && typeof children === "string"
      ? renderHeading(children)
      : children;
  return level === "h2" ? (
    <h2
      id={id ?? slugifyHeading(textOf(children))}
      className="tw-mb-4 tw-mt-12 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-leading-8 tw-tracking-tight tw-text-iron-50 first:tw-mt-0"
    >
      {label}
    </h2>
  ) : (
    <h3
      id={id ?? slugifyHeading(textOf(children))}
      className="tw-mb-3 tw-mt-8 tw-scroll-mt-24 tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50"
    >
      {label}
    </h3>
  );
}

const getComponents = (
  ids: ReadonlyMap<number | string, string>,
  renderHeading?: RenderHeading,
  renderProse?: RenderProse
): Components => ({
  h2: ({ node, children }) => (
    <Heading
      renderHeading={renderHeading}
      level="h2"
      id={ids.get(node?.position?.start.line ?? 0) ?? ids.get(textOf(children))}
    >
      {children}
    </Heading>
  ),
  h3: ({ node, children }) => (
    <Heading
      renderHeading={renderHeading}
      level="h3"
      id={ids.get(node?.position?.start.line ?? 0) ?? ids.get(textOf(children))}
    >
      {children}
    </Heading>
  ),
  p: ({ children }) => (
    <p className="tw-mb-4 tw-text-base tw-leading-7 tw-text-iron-300">
      {renderProse ? renderProse(children) : children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="tw-mb-5 tw-list-disc tw-space-y-2 tw-pl-6 tw-text-iron-300">
      {children}
    </ul>
  ),
  // Keep the source's numbers: known issues run 1 to 22 across sections,
  // and testers cite them by number.
  ol: ({ children, start }) => (
    <ol
      start={start}
      className="tw-mb-5 tw-list-decimal tw-space-y-3 tw-pl-6 tw-text-iron-300"
    >
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="tw-pl-1 tw-leading-7 marker:tw-text-iron-500">
      {renderProse ? renderProse(children) : children}
    </li>
  ),
  strong: ({ children }) => (
    <strong className="tw-font-semibold tw-text-iron-100">{children}</strong>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      className="tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-decoration-primary-300"
    >
      {renderProse && typeof children === "string"
        ? renderProse(children)
        : children}
    </a>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="tw-break-words tw-rounded tw-bg-iron-900 tw-px-1.5 tw-py-0.5 tw-font-mono tw-text-[0.85em] tw-text-iron-100">
        {children}
      </code>
    ),
  pre: ({ children }) => (
    <pre className="tw-mb-5 tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-bg-iron-950 tw-p-4 tw-font-mono tw-text-[13px] tw-leading-6 tw-text-iron-100">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="tw-mb-6 tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08]">
      <table className="tw-w-full tw-border-collapse tw-text-left tw-text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="tw-bg-iron-900/70 tw-text-iron-100">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.08] tw-px-3 tw-py-2 tw-font-semibold">
      {renderProse ? renderProse(children) : children}
    </th>
  ),
  td: ({ children }) => (
    <td className="tw-min-w-[9rem] tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] tw-px-3 tw-py-2 tw-align-top tw-leading-6 tw-text-iron-300">
      {renderProse ? renderProse(children) : children}
    </td>
  ),
  blockquote: ({ children }) => (
    <blockquote className="tw-my-5 tw-border-0 tw-border-l-4 tw-border-solid tw-border-primary-400/60 tw-pl-4 tw-text-iron-200">
      {children}
    </blockquote>
  ),
});

const components = getComponents(new Map());

// Localised headings still point to the original bookmarks. Desktop guide and
// issue headings are plain text with occasional inline code.
function headingComponents(
  markdown: string,
  source?: string,
  renderHeading?: RenderHeading,
  renderProse?: RenderProse
): Components {
  if (!source || source === markdown) {
    return renderHeading || renderProse
      ? getComponents(new Map(), renderHeading, renderProse)
      : components;
  }
  const canonical = source.split("\n").filter((line) => /^###? /.test(line));
  const ids = new Map<number | string, string>();
  let index = 0;
  for (const [line, value] of markdown.split("\n").entries()) {
    if (!/^###? /.test(value)) continue;
    const heading = canonical[index++];
    if (heading) {
      const id = slugifyHeading(heading.replaceAll("`", ""));
      ids.set(line + 1, id);
      ids.set(
        value
          .replace(/^###? /, "")
          .replaceAll("`", "")
          .trim(),
        id
      );
    }
  }
  return getComponents(ids, renderHeading, renderProse);
}

export default function ValidatorMarkdown({
  markdown,
  sourceMarkdown,
  lang,
  renderHeading,
  renderProse,
}: {
  readonly markdown: string;
  readonly sourceMarkdown?: string | undefined;
  readonly renderHeading?: RenderHeading | undefined;
  readonly renderProse?: RenderProse | undefined;
  readonly lang?: string | undefined;
}) {
  return (
    <div lang={lang} className="tw-w-full tw-min-w-0 tw-break-words">
      <Markdown
        rehypePlugins={[[rehypeSanitize]]}
        remarkPlugins={[remarkGfm]}
        components={headingComponents(
          markdown,
          sourceMarkdown,
          renderHeading,
          renderProse
        )}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
