import "next/dist/compiled/server-only";

import {
  defaultTreeAdapter,
  parse,
  type DefaultTreeAdapterTypes,
} from "parse5";

import { matchesDomainOrSubdomain } from "@/lib/url/domains";

import type { TweetPreview, TwitterOEmbedResponse } from "./types";
import { parseTweetUrl } from "./url";

const readString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeUrlCandidate = (value: string): string => {
  const trimmed = value.trim();
  return /^[a-z][a-z\d+\-.]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

const normalizeTweetText = (value: string): string | undefined => {
  const normalized = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  return readString(normalized);
};

const parseHandleFromUrl = (url: string | undefined): string | undefined => {
  if (!url) {
    return undefined;
  }

  try {
    const parsed = new URL(url);
    const firstSegment = parsed.pathname
      .split("/")
      .map((segment) => segment.trim())
      .find((segment) => segment.length > 0);
    return firstSegment && firstSegment.toLowerCase() !== "i"
      ? firstSegment
      : undefined;
  } catch {
    return undefined;
  }
};

const isPicTwitterUrl = (value: string): boolean => {
  try {
    const parsed = new URL(normalizeUrlCandidate(value));
    return matchesDomainOrSubdomain(parsed.hostname, "pic.twitter.com");
  } catch {
    return false;
  }
};

const isTcoUrl = (value: string): boolean => {
  try {
    const parsed = new URL(normalizeUrlCandidate(value));
    return matchesDomainOrSubdomain(parsed.hostname, "t.co");
  } catch {
    return false;
  }
};

interface TweetLink {
  readonly href: string;
  readonly inParagraph: boolean;
  text: string;
}

interface EmbedScope {
  readonly inQuote: boolean;
  readonly paragraph?: DefaultTreeAdapterTypes.Element | undefined;
  readonly link?: TweetLink | undefined;
}

interface PendingNode {
  readonly node: DefaultTreeAdapterTypes.ChildNode;
  readonly scope: EmbedScope;
}

function enqueueChildren(
  parent: DefaultTreeAdapterTypes.ParentNode,
  scope: EmbedScope,
  pending: PendingNode[]
) {
  const { childNodes } = "content" in parent ? parent.content : parent;
  // A template owns a separate document fragment. Its elements cannot match
  // a blockquote or paragraph outside it. Link text still includes descendants.
  const childScope =
    "content" in parent ? { inQuote: false, link: scope.link } : scope;
  // Reverse the push order so the stack yields nodes in document order.
  for (let index = childNodes.length - 1; index >= 0; index -= 1) {
    const node = childNodes[index];
    if (node) {
      pending.push({ node, scope: childScope });
    }
  }
}

function enterElement(
  element: DefaultTreeAdapterTypes.Element,
  scope: EmbedScope,
  links: TweetLink[]
): EmbedScope {
  const inQuote = scope.inQuote || element.tagName === "blockquote";
  const paragraph =
    inQuote && element.tagName === "p" ? element : scope.paragraph;
  let link = scope.link;
  if (inQuote && element.tagName === "a") {
    link = {
      href: element.attrs.find(({ name }) => name === "href")?.value ?? "",
      inParagraph: !!paragraph,
      text: "",
    };
    links.push(link);
  }
  return { inQuote, paragraph, link };
}

function readText(
  node: DefaultTreeAdapterTypes.ChildNode,
  inFirstParagraph: boolean
) {
  if (defaultTreeAdapter.isTextNode(node)) {
    return node.value;
  }
  return inFirstParagraph && node.nodeName === "br" ? "\n" : "";
}

// Visit the oEmbed document once, without recursing into the remote markup.
// Only direct text and breaks from the first quoted paragraph form the tweet.
// A link's label also includes text in nested elements.
function readTweetMarkup(html: string) {
  const pending: PendingNode[] = [];
  enqueueChildren(parse(html), { inQuote: false }, pending);
  const links: TweetLink[] = [];
  let firstParagraph: DefaultTreeAdapterTypes.Element | undefined;
  let text = "";
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    const { node, scope } = entry;
    if (defaultTreeAdapter.isElementNode(node) && node.tagName !== "br") {
      // A nested post cannot supply the outer post's attachment or timestamp.
      if (scope.inQuote && node.tagName === "blockquote") {
        continue;
      }
      const childScope = enterElement(node, scope, links);
      firstParagraph ??= childScope.paragraph;
      enqueueChildren(node, childScope, pending);
      continue;
    }

    const value = readText(
      node,
      firstParagraph !== undefined && scope.paragraph === firstParagraph
    );
    if (firstParagraph && node.parentNode === firstParagraph) {
      text += value;
    }
    if (scope.link) {
      scope.link.text += value;
    }
  }

  const media = links.find(
    ({ href, inParagraph, text: label }) =>
      inParagraph &&
      (isPicTwitterUrl(href) || (isTcoUrl(href) && isPicTwitterUrl(label)))
  );
  return {
    text: normalizeTweetText(text),
    lastLink: links.at(-1),
    mediaLink: readString(media?.href) ?? readString(media?.text),
  };
}

export function parseTwitterOEmbed(
  oembed: TwitterOEmbedResponse,
  sourceUrl: string,
  tweetId: string
): TweetPreview {
  const { text, lastLink, mediaLink } = readTweetMarkup(oembed.html ?? "");
  const tweetUrl = readString(lastLink?.href) ?? sourceUrl;
  const createdAtText = readString(lastLink?.text);
  const authorUrl = readString(oembed.author_url);
  const parsedSource = parseTweetUrl(sourceUrl);
  const authorHandle =
    parseHandleFromUrl(authorUrl) ??
    parseHandleFromUrl(tweetUrl) ??
    parsedSource?.authorHandle;
  const authorName = readString(oembed.author_name);

  return {
    tweetId,
    url: tweetUrl,
    ...(authorName ? { authorName } : {}),
    ...(authorUrl ? { authorUrl } : {}),
    ...(authorHandle ? { authorHandle } : {}),
    ...(text ? { text } : {}),
    ...(mediaLink ? { mediaLink } : {}),
    ...(createdAtText ? { createdAtText } : {}),
  };
}
