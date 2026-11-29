import {
  Children,
  cloneElement,
  isValidElement,
  type AnchorHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

interface MuseumMarkdownProps {
  readonly children: string;
  readonly className?: string | undefined;
  readonly documentHeadings?: boolean | undefined;
  readonly nestedDocumentHeadings?: boolean | undefined;
  readonly embeddedDocument?: boolean | undefined;
  /** The exact source commit; repository-relative links cite it. */
  readonly sourceCommit: string | null;
  /** The document's repository path; relative links resolve against it. */
  readonly sourcePath?: string | undefined;
  /** Site addresses for repository paths, keyed by the resolved path. */
  readonly workHrefs?: Readonly<Record<string, string>> | undefined;
  /**
   * The Museum page for a repository path or an old `/museum/network/…`
   * address. When given, relative links and Museum addresses resolve only
   * through it, and a link it cannot place renders as plain words.
   */
  readonly resolveLink?: LinkResolver | undefined;
  /**
   * Gives the text's top-level headings (`#` and `##`) ids, this prefix
   * and the heading's slug, so a contents list can link to them.
   */
  readonly headingIdPrefix?: string | undefined;
}

type LinkResolver = (target: string) => string | null;

const MUSEUM_PATH_PREFIX = "/museum/network";
const MUSEUM_HOSTS: ReadonlySet<string> = new Set(["6529.io", "www.6529.io"]);

const EMPTY_WORK_HREFS: Readonly<Record<string, string>> = {};

const INLINE_CODE_SAFE_BREAK_DELIMITER = /^[/:._#?&=\-]$/u;
const INLINE_CODE_LONG_HEX = /^(?:0x)?[0-9a-f]{24,}$/iu;

/**
 * Preserve the exact selected value while exposing mobile line-break
 * opportunities at identifier delimiters and fixed eight-character hash
 * groups. A word-break element has no text content, so copying the code still
 * returns the canonical value byte-for-byte.
 */
function renderInlineCodeWithSafeBreaks(codeText: string): ReactNode[] {
  const segments = codeText.split(/((?:0x)?[0-9a-f]{24,}|[/:._#?&=\-])/giu);
  const rendered: ReactNode[] = [];

  segments.forEach((segment, segmentIndex) => {
    if (!segment) {
      return;
    }

    if (INLINE_CODE_SAFE_BREAK_DELIMITER.test(segment)) {
      rendered.push(segment, <wbr key={`delimiter-${segmentIndex}`} />);
      return;
    }

    if (INLINE_CODE_LONG_HEX.test(segment)) {
      const hasPrefix = /^0x/iu.test(segment);
      const prefix = hasPrefix ? segment.slice(0, 2) : "";
      const hex = hasPrefix ? segment.slice(2) : segment;
      const groups = hex.match(/.{1,8}/gu) ?? [hex];
      if (prefix !== "") rendered.push(prefix);
      groups.forEach((group, groupIndex) => {
        rendered.push(group);
        if (groupIndex < groups.length - 1) {
          rendered.push(<wbr key={`hex-${segmentIndex}-${groupIndex}`} />);
        }
      });
      return;
    }

    rendered.push(segment);
  });

  return rendered;
}

function withoutEmbeddedDocumentTitle(markdown: string): string {
  const lines = markdown.replace(/^\uFEFF/u, "").split(/\r?\n/u);
  if (!/^#\s+\S/u.test(lines[0] ?? "")) {
    return markdown;
  }

  lines.shift();
  while (lines[0]?.trim() === "") {
    lines.shift();
  }
  return lines.join("\n");
}

const CURATORIAL_PUBLICATION_STANDARD_PATH =
  "docs/curatorial-publication-standard.md";
const INSTITUTIONAL_SOURCE_INVENTORY_PATH =
  "docs/institutional-source-inventory.json";

const MUSEUM_SOURCE_REPOSITORY_URL =
  "https://github.com/6529-Collections/6529networkmuseum";
const CITABLE_SOURCE_EXTENSIONS = [
  ".avif",
  ".gif",
  ".jpeg",
  ".jpg",
  ".json",
  ".md",
  ".pdf",
  ".png",
  ".svg",
  ".txt",
  ".webp",
] as const;

function isExactGitCommit(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[a-f0-9]{40}$/u.test(value);
}

function isCitableRepositoryPath(path: string): boolean {
  if (
    path.length === 0 ||
    path.length > 512 ||
    path.startsWith("/") ||
    /[\\%:?#\s\u0000-\u001f\u007f]/u.test(path) ||
    !CITABLE_SOURCE_EXTENSIONS.some((suffix) => path.endsWith(suffix))
  ) {
    return false;
  }
  return path
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== "." &&
        segment !== ".." &&
        segment !== ".git"
    );
}

/** The source file at the exact commit, or null when it cannot be cited. */
function immutableSourceUrl(
  commit: string | null | undefined,
  repositoryPath: string,
  hash: string
): string | null {
  if (
    !isExactGitCommit(commit) ||
    (hash.length > 0 && !hash.startsWith("#")) ||
    !isCitableRepositoryPath(repositoryPath)
  ) {
    return null;
  }
  const encodedPath = repositoryPath
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  return `${MUSEUM_SOURCE_REPOSITORY_URL}/blob/${commit}/${encodedPath}${hash}`;
}

function hasUnsafeRelativePath(url: string): boolean {
  const withoutFragment = url.split("#", 1)[0] ?? "";
  const path = withoutFragment.split("?", 1)[0] ?? "";
  try {
    const decodedPath = decodeURIComponent(path);
    return decodedPath.includes("\\") || decodedPath.split("/").includes("..");
  } catch {
    return true;
  }
}

function sourceBoundary(sourcePath: string): string {
  const segments = sourcePath.split("/");
  if (segments[0] === "records" && segments[1] === "institutional-practice") {
    return "records/institutional-practice/";
  }
  if (
    segments[0] === "records" &&
    segments[1] === "accessions" &&
    segments[2]
  ) {
    return `records/accessions/${segments[2]}/`;
  }
  return segments[0] ? `${segments[0]}/` : "";
}

function resolveRepositoryPath(
  url: string,
  sourcePath: string,
  bounded = true
): string | null {
  try {
    if (url.includes("\\")) {
      return null;
    }
    const base = new URL(`/${sourcePath}`, "https://museum-source.invalid/");
    const resolved = new URL(url, base);
    if (resolved.origin !== "https://museum-source.invalid") {
      return null;
    }
    const normalizedPath = decodeURIComponent(resolved.pathname).replace(
      /^\/+/,
      ""
    );
    const withinInstitutionalPractice = sourcePath.startsWith(
      "records/institutional-practice/"
    );
    const isInstitutionalResearchDocument =
      withinInstitutionalPractice &&
      (normalizedPath === CURATORIAL_PUBLICATION_STANDARD_PATH ||
        normalizedPath === INSTITUTIONAL_SOURCE_INVENTORY_PATH);
    const isStandardRelatedPath =
      sourcePath === CURATORIAL_PUBLICATION_STANDARD_PATH &&
      (normalizedPath.startsWith("records/institutional-practice/") ||
        normalizedPath === "CONTRIBUTING.md");
    if (
      normalizedPath.length === 0 ||
      normalizedPath.includes("\\") ||
      normalizedPath.split("/").includes("..") ||
      (bounded &&
        !normalizedPath.startsWith(sourceBoundary(sourcePath)) &&
        !isInstitutionalResearchDocument &&
        !isStandardRelatedPath)
    ) {
      return null;
    }
    return normalizedPath;
  } catch {
    return null;
  }
}

function externalUrlTransform(url: string): string | null {
  try {
    const parsed = new URL(url);
    const allowed =
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:";
    return allowed ? url : "";
  } catch {
    return null;
  }
}

function repositoryRelativeUrlTransform(
  url: string,
  sourcePath?: string,
  sourceCommit?: string | null,
  workHrefs: Readonly<Record<string, string>> = EMPTY_WORK_HREFS
): string {
  if (!sourcePath) {
    return "";
  }
  const repositoryPath = resolveRepositoryPath(url, sourcePath);
  if (repositoryPath === null) {
    return "";
  }
  if (Object.hasOwn(workHrefs, repositoryPath)) {
    return workHrefs[repositoryPath] ?? "";
  }
  try {
    const hash = new URL(url, "https://museum-link.invalid/").hash;
    return immutableSourceUrl(sourceCommit, repositoryPath, hash) ?? "";
  } catch {
    return "";
  }
}

/** A Museum address on 6529.io, written as a full URL, as a site path. */
function museumSitePath(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!MUSEUM_HOSTS.has(parsed.hostname)) return null;
    return parsed.pathname.startsWith(MUSEUM_PATH_PREFIX)
      ? parsed.pathname
      : null;
  } catch {
    return null;
  }
}

/** A link through the resolver: a Museum page, or "" for plain words. */
function resolvedUrlTransform(
  url: string,
  resolveLink: LinkResolver,
  sourcePath?: string,
  workHrefs: Readonly<Record<string, string>> = EMPTY_WORK_HREFS
): string | null {
  if (url.startsWith("/")) {
    if (!url.startsWith(MUSEUM_PATH_PREFIX)) return null;
    return hasUnsafeRelativePath(url) ? "" : (resolveLink(url) ?? "");
  }
  const sitePath = museumSitePath(url);
  if (sitePath !== null) return resolveLink(sitePath) ?? "";
  if (externalUrlTransform(url) !== null) return null;
  if (!sourcePath) return "";
  // Links between texts may cross folders; only catalogue pages come out.
  const repositoryPath = resolveRepositoryPath(url, sourcePath, false);
  if (repositoryPath === null) return "";
  if (Object.hasOwn(workHrefs, repositoryPath)) {
    return workHrefs[repositoryPath] ?? "";
  }
  return resolveLink(repositoryPath) ?? "";
}

function safeUrlTransform(
  url: string,
  sourcePath?: string,
  sourceCommit?: string | null,
  workHrefs: Readonly<Record<string, string>> = EMPTY_WORK_HREFS,
  resolveLink?: LinkResolver
): string {
  if (url.startsWith("#")) {
    return url;
  }
  if (url.startsWith("//")) {
    return "";
  }
  if (resolveLink !== undefined) {
    const resolved = resolvedUrlTransform(
      url,
      resolveLink,
      sourcePath,
      workHrefs
    );
    if (resolved !== null) return resolved;
  }
  if (url.startsWith("/")) {
    return hasUnsafeRelativePath(url) ? "" : url;
  }

  const externalUrl = externalUrlTransform(url);
  if (externalUrl !== null) {
    return externalUrl;
  }
  return repositoryRelativeUrlTransform(
    url,
    sourcePath,
    sourceCommit,
    workHrefs
  );
}

function MuseumMarkdownLink({
  href,
  children,
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const safeHref = typeof href === "string" ? safeUrlTransform(href) : "";
  if (safeHref.length === 0) {
    return <span className="tw-text-iron-200">{children}</span>;
  }

  const external =
    safeHref.startsWith("http") || safeHref.startsWith("mailto:");
  return (
    <a
      href={safeHref}
      className="hover:tw-text-primary-200 tw-text-primary-300 tw-underline tw-underline-offset-4 focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

/** A separator between links in a navigation line: "·", "|" or a comma. */
const NAVIGATION_SEPARATOR = /^\s*[·|,][\s·|,]*$/u;
/** A navigation label before links ("Browse: ", " · See also: "). */
const NAVIGATION_LABEL = /^[\s·|,]*\p{Lu}[\p{L} ]{0,30}:\s*$/u;

type NavigationPart = "label" | "separator" | "space" | "deadLink";

/**
 * What one part of a paragraph is to a navigation line, or null when it
 * makes the paragraph something else: words, other inline content, or a
 * link that leads somewhere.
 */
function navigationPart(part: ReactNode): NavigationPart | null {
  if (typeof part === "string") {
    if (part.trim() === "") return "space";
    if (NAVIGATION_SEPARATOR.test(part)) return "separator";
    return NAVIGATION_LABEL.test(part) ? "label" : null;
  }
  if (!isValidElement(part) || part.type !== MuseumMarkdownLink) return null;
  const { href } = part.props as { readonly href?: unknown };
  const resolves = typeof href === "string" && safeUrlTransform(href) !== "";
  return resolves ? null : "deadLink";
}

/**
 * A paragraph or list item that is navigation of the repository the text
 * came from, with no page here to go to: links that all lead nowhere,
 * either after a label ("Browse: A", "See also: A · B") or two or more
 * separated by "·", "|" or commas ("A · B"). A paragraph with one dead link
 * and no label is not navigation: it keeps its words as plain text.
 */
function isDeadNavigation(children: ReactNode): boolean {
  const parts: NavigationPart[] = [];
  for (const child of Children.toArray(children)) {
    const part = navigationPart(child);
    if (part === null) return false;
    if (part !== "space") parts.push(part);
  }
  const links = parts.filter((part) => part === "deadLink").length;
  if (links === 0) return false;
  if (parts[0] === "label") return true;
  // Two links side by side, with only spaces between them, are not a list.
  const separated = parts.every(
    (part, index) => part !== "deadLink" || parts[index - 1] !== "deadLink"
  );
  return links >= 2 && separated;
}

interface MuseumMarkdownTableElementProps {
  readonly children?: ReactNode;
}

interface MuseumMarkdownTableCellProps extends MuseumMarkdownTableElementProps {
  readonly mobileLabel?: string;
}

function MuseumMarkdownTableHead({
  children,
}: MuseumMarkdownTableElementProps) {
  return (
    <thead className="tw-hidden tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-text-iron-100 lg:tw-table-header-group">
      {children}
    </thead>
  );
}

function MuseumMarkdownTableBody({
  children,
}: MuseumMarkdownTableElementProps) {
  return (
    <tbody className="tw-block tw-divide-y tw-divide-iron-800 lg:tw-table-row-group">
      {children}
    </tbody>
  );
}

function MuseumMarkdownTableRow({ children }: MuseumMarkdownTableElementProps) {
  return (
    <tr className="tw-block tw-border-b tw-border-iron-800 last:tw-border-b-0 lg:tw-table-row">
      {children}
    </tr>
  );
}

function MuseumMarkdownTableHeader({
  children,
}: MuseumMarkdownTableElementProps) {
  return (
    <th scope="col" className="tw-px-3 tw-py-3 tw-align-top tw-font-semibold">
      {children}
    </th>
  );
}

function MuseumMarkdownTableCell({
  children,
  mobileLabel,
}: MuseumMarkdownTableCellProps) {
  return (
    <td className="tw-block tw-whitespace-normal tw-break-words tw-px-3 tw-py-2 tw-align-top lg:tw-table-cell lg:tw-py-3">
      {mobileLabel ? (
        <span className="tw-mb-1 tw-block tw-text-[0.7rem] tw-font-semibold tw-uppercase tw-tracking-[0.08em] tw-text-iron-500 lg:tw-hidden">
          {mobileLabel}
        </span>
      ) : null}
      {children}
    </td>
  );
}

function tableElementWithChildren(
  element: ReactNode
): ReactElement<MuseumMarkdownTableElementProps> | null {
  return isValidElement(element)
    ? (element as ReactElement<MuseumMarkdownTableElementProps>)
    : null;
}

function markdownTextContent(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") {
        return String(child);
      }
      const element = tableElementWithChildren(child);
      if (!element) return "";
      return markdownTextContent(element.props.children);
    })
    .join("")
    .trim();
}

/** A heading's address fragment: lower case, words joined by "-". */
export function headingSlug(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");
}

type HeadingComponent = (props: { readonly children?: ReactNode }) => ReactNode;

/** The components with ids on the text's `#` and `##` headings. */
function withHeadingIds(components: Components, prefix: string): Components {
  const withId =
    (original: unknown): HeadingComponent =>
    ({ children }) => {
      const rendered = (original as HeadingComponent)({ children });
      if (!isValidElement<{ className?: string }>(rendered)) return rendered;
      const slug = headingSlug(markdownTextContent(children));
      return slug === ""
        ? rendered
        : cloneElement(rendered, {
            id: `${prefix}${slug}`,
            className: `${rendered.props.className ?? ""} tw-scroll-mt-24`,
          } as Partial<{ className?: string }>);
    };
  return {
    ...components,
    h1: withId(components.h1),
    h2: withId(components.h2),
  };
}

function tableHeaderLabels(children: ReactNode): string[] {
  const header = Children.toArray(children)
    .map(tableElementWithChildren)
    .find((element) => element?.type === MuseumMarkdownTableHead);
  if (!header) return [];

  const row = Children.toArray(header.props.children)
    .map(tableElementWithChildren)
    .find((element) => element?.type === MuseumMarkdownTableRow);
  if (!row) return [];

  return Children.toArray(row.props.children).map((cell) => {
    const element = tableElementWithChildren(cell);
    return element?.type === MuseumMarkdownTableHeader
      ? markdownTextContent(element.props.children)
      : "";
  });
}

function addMobileTableLabels(
  children: ReactNode,
  labels: readonly string[]
): ReactNode {
  return Children.toArray(children).map((section) => {
    const sectionElement = tableElementWithChildren(section);
    if (sectionElement?.type !== MuseumMarkdownTableBody) return section;

    const rows = Children.toArray(sectionElement.props.children).map((row) => {
      const rowElement = tableElementWithChildren(row);
      if (rowElement?.type !== MuseumMarkdownTableRow) return row;

      const cells = Children.toArray(rowElement.props.children).map(
        (cell, index) => {
          const cellElement = tableElementWithChildren(cell);
          if (cellElement?.type !== MuseumMarkdownTableCell) return cell;
          const mobileLabel = labels[index] ?? "";
          const mobileLabelProps =
            mobileLabel.length > 0 ? { mobileLabel } : {};
          return cloneElement(
            cellElement as ReactElement<MuseumMarkdownTableCellProps>,
            mobileLabelProps
          );
        }
      );
      return cloneElement(rowElement, { children: cells });
    });

    return cloneElement(sectionElement, { children: rows });
  });
}

function MuseumMarkdownTable({ children }: { readonly children?: ReactNode }) {
  const labels = tableHeaderLabels(children);
  const labelledChildren = addMobileTableLabels(children, labels);

  return (
    <div>
      <div
        aria-label={t(
          DEFAULT_LOCALE,
          "museum.network.markdown.scrollableTable"
        )}
        className="tw-max-w-full tw-overflow-x-auto focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        role="region"
        tabIndex={0}
      >
        <table className="tw-block tw-w-full tw-table-fixed tw-border-collapse tw-text-left tw-text-sm tw-leading-6 tw-text-iron-200 lg:tw-table lg:tw-table-auto">
          {labelledChildren}
        </table>
      </div>
    </div>
  );
}

const baseComponents: Components = {
  a: MuseumMarkdownLink,
  h1: ({ children }) => (
    <h2 className="tw-mt-8 tw-text-2xl tw-font-semibold tw-text-white">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="tw-mt-7 tw-text-xl tw-font-semibold tw-text-white">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="tw-mt-6 tw-text-lg tw-font-semibold tw-text-white">
      {children}
    </h4>
  ),
  p: ({ children }) =>
    isDeadNavigation(children) ? null : (
      <p className="tw-m-0 tw-leading-7 tw-text-iron-200">{children}</p>
    ),
  ul: ({ children }) => (
    <ul className="tw-m-0 tw-list-disc tw-space-y-2 tw-pl-5 tw-text-iron-200">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="tw-m-0 tw-list-decimal tw-space-y-2 tw-pl-5 tw-text-iron-200">
      {children}
    </ol>
  ),
  li: ({ children }) =>
    isDeadNavigation(children) ? null : <li className="tw-pl-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="tw-m-0 tw-border-l-2 tw-border-primary-500/60 tw-pl-4 tw-text-iron-300">
      {children}
    </blockquote>
  ),
  code: ({ children, className }) => {
    const codeText = Children.toArray(children)
      .filter((child): child is string => typeof child === "string")
      .join("");
    const isInline = !codeText.includes("\n");
    return (
      <code
        className={`tw-rounded-md tw-bg-iron-900 tw-px-1.5 tw-py-0.5 tw-text-sm tw-text-iron-100 ${isInline ? "tw-inline-block tw-max-w-full tw-whitespace-normal tw-align-bottom sm:tw-overflow-x-auto sm:tw-whitespace-nowrap" : ""} ${className ?? ""}`}
      >
        {isInline ? renderInlineCodeWithSafeBreaks(codeText) : children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="tw-max-w-full tw-overflow-x-auto tw-rounded-lg tw-border tw-border-white/10 tw-bg-iron-950 tw-p-4 tw-text-sm tw-text-iron-200">
      {children}
    </pre>
  ),
  table: MuseumMarkdownTable,
  thead: MuseumMarkdownTableHead,
  tbody: MuseumMarkdownTableBody,
  tr: MuseumMarkdownTableRow,
  th: MuseumMarkdownTableHeader,
  td: MuseumMarkdownTableCell,
  // Markdown is a source-record surface. Pages render verified media
  // separately; arbitrary Markdown image URLs stay inert.
  img: ({ alt }) => (
    <span className="tw-inline-flex tw-rounded-md tw-border tw-border-white/10 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-300">
      {t(DEFAULT_LOCALE, "museum.network.markdown.mediaOmitted", {
        suffix: alt ? `: ${alt}` : "",
      })}
    </span>
  ),
  hr: () => <hr className="tw-border-white/10" />,
};

const documentHeadingComponents: Components = {
  ...baseComponents,
  h1: ({ children }) => (
    <h2 className="tw-mt-10 tw-text-2xl tw-font-semibold tw-text-white">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="tw-mt-10 tw-text-2xl tw-font-semibold tw-text-white">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="tw-mt-8 tw-text-xl tw-font-semibold tw-text-white">
      {children}
    </h3>
  ),
};

const nestedDocumentHeadingComponents: Components = {
  ...baseComponents,
  h1: ({ children }) => (
    <h3 className="tw-mt-10 tw-text-2xl tw-font-semibold tw-text-white">
      {children}
    </h3>
  ),
  h2: ({ children }) => (
    <h3 className="tw-mt-10 tw-text-2xl tw-font-semibold tw-text-white">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="tw-mt-8 tw-text-xl tw-font-semibold tw-text-white">
      {children}
    </h4>
  ),
};

export function MuseumMarkdown({
  children,
  className = "",
  documentHeadings = false,
  nestedDocumentHeadings = false,
  embeddedDocument = false,
  sourceCommit,
  sourcePath,
  workHrefs = EMPTY_WORK_HREFS,
  resolveLink,
  headingIdPrefix,
}: MuseumMarkdownProps) {
  const markdown = embeddedDocument
    ? withoutEmbeddedDocumentTitle(children)
    : children;
  let markdownComponents = baseComponents;
  if (documentHeadings) markdownComponents = documentHeadingComponents;
  if (nestedDocumentHeadings) {
    markdownComponents = nestedDocumentHeadingComponents;
  }
  if (headingIdPrefix !== undefined) {
    markdownComponents = withHeadingIds(markdownComponents, headingIdPrefix);
  }
  const renderedMarkdown = (
    <ReactMarkdown
      components={markdownComponents}
      rehypePlugins={[rehypeSanitize]}
      remarkPlugins={[remarkGfm]}
      urlTransform={(url) =>
        safeUrlTransform(url, sourcePath, sourceCommit, workHrefs, resolveLink)
      }
    >
      {markdown}
    </ReactMarkdown>
  );

  return (
    <div className={`tw-space-y-4 tw-text-base ${className}`}>
      {renderedMarkdown}
    </div>
  );
}
