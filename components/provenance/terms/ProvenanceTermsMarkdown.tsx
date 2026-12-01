import type { ComponentProps } from "react";
import Markdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { headingSlugger, resolveTermLink } from "@/lib/provenance-terms/links";

interface HastNode {
  readonly type: string;
  readonly value?: string;
  readonly children?: readonly HastNode[];
}

function textOf(node: HastNode | undefined): string {
  if (node === undefined) return "";
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

const LINK =
  "hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300 tw-underline tw-decoration-primary-300/50 tw-underline-offset-4";

/**
 * One page of the 6529 Provenance profile, as Markdown. Headings carry GitHub's anchors, so a term
 * ID's fragment or a link written for GitHub lands on its heading; links resolve with
 * `resolveTermLink`, which keeps visitors on 6529.io and off GitHub.
 */
export default function ProvenanceTermsMarkdown({
  markdown,
  page,
}: {
  readonly markdown: string;
  readonly page: string;
}) {
  const slug = headingSlugger();
  const heading = (Tag: "h1" | "h2" | "h3" | "h4", className: string) => {
    function TermHeading({
      node,
      children,
    }: ComponentProps<"h1"> & ExtraProps) {
      return (
        <Tag
          id={slug(textOf(node as HastNode | undefined))}
          className={className}
        >
          {children}
        </Tag>
      );
    }
    TermHeading.displayName = `TermHeading(${Tag})`;
    return TermHeading;
  };
  const components: Components = {
    h1: heading(
      "h1",
      "tw-mb-4 tw-mt-2 tw-text-3xl tw-font-semibold tw-leading-tight tw-text-iron-50"
    ),
    h2: heading(
      "h2",
      "tw-mb-3 tw-mt-8 tw-scroll-mt-24 tw-text-xl tw-font-semibold tw-text-iron-50"
    ),
    h3: heading(
      "h3",
      "tw-mb-2 tw-mt-6 tw-scroll-mt-24 tw-text-lg tw-font-semibold tw-text-iron-100"
    ),
    h4: heading(
      "h4",
      "tw-mb-2 tw-mt-5 tw-scroll-mt-24 tw-text-base tw-font-semibold tw-text-iron-100"
    ),
    p: ({ children }) => (
      <p className="tw-mb-4 tw-leading-7 tw-text-iron-300">{children}</p>
    ),
    ul: ({ children }) => (
      <ul className="tw-mb-4 tw-list-disc tw-space-y-2 tw-pl-6 tw-text-iron-300">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="tw-mb-4 tw-list-decimal tw-space-y-2 tw-pl-6 tw-text-iron-300">
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="tw-leading-7">{children}</li>,
    a: ({ href, children }) => {
      const link = resolveTermLink(href, page);
      if (link.kind === "text") return <>{children}</>;
      const external = link.kind === "external";
      return (
        <a
          href={link.href}
          target={external ? "_blank" : undefined}
          rel={external ? "nofollow noopener noreferrer" : undefined}
          className={LINK}
        >
          {children}
        </a>
      );
    },
    blockquote: ({ children }) => (
      <blockquote className="tw-my-5 tw-border-l-4 tw-border-iron-700 tw-pl-4 tw-text-iron-300">
        {children}
      </blockquote>
    ),
    code: ({ children }) => (
      <code className="tw-rounded tw-bg-iron-900 tw-px-1.5 tw-py-0.5 tw-font-mono tw-text-sm tw-text-iron-100">
        {children}
      </code>
    ),
    pre: ({ children }) => (
      <pre className="tw-my-5 tw-overflow-x-auto tw-rounded-md tw-bg-iron-950 tw-p-4 tw-font-mono tw-text-sm tw-text-iron-100">
        {children}
      </pre>
    ),
    table: ({ children }) => (
      <div className="tw-my-5 tw-overflow-x-auto">
        <table className="tw-w-full tw-border-collapse tw-text-left tw-text-sm tw-text-iron-300">
          {children}
        </table>
      </div>
    ),
    th: ({ children }) => (
      <th className="tw-border-b tw-border-iron-700 tw-px-3 tw-py-2 tw-font-semibold tw-text-iron-100">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="tw-border-b tw-border-iron-800 tw-px-3 tw-py-2 tw-align-top">
        {children}
      </td>
    ),
  };
  return (
    <div className="tw-w-full tw-break-words">
      <Markdown
        rehypePlugins={[[rehypeSanitize]]}
        remarkPlugins={[remarkGfm]}
        components={components}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
