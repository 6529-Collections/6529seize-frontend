"use client";

import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber, formatUtcDate } from "@/i18n/format";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/article";
import type { MigratedWordPressArticleLink } from "./types";

export function ArticleSection({ section }: { readonly section: string }) {
  const locale = useBrowserLocale();
  if (section !== "Blog" && section !== "News") return section;
  const key =
    section === "Blog" ? "article.section.blog" : "article.section.news";
  return <span lang={getMessageLocale(locale, key)}>{t(locale, key)}</span>;
}

export function ArticleByline({
  author,
  publishedAt,
  readingTimeMinutes,
}: {
  readonly author: MigratedWordPressArticleLink;
  readonly publishedAt: string;
  readonly readingTimeMinutes?: number | undefined;
}) {
  const locale = useBrowserLocale();
  return (
    <>
      <span lang={getMessageLocale(locale, "article.byline")}>
        {tRich<ReactNode>(locale, "article.byline", {
          author: (
            <a
              key="author"
              href={author.href}
              rel="noopener noreferrer"
              target="_blank"
            >
              {author.label}
            </a>
          ),
        })}
      </span>
      <span aria-hidden="true">/</span>
      <time lang={locale} dateTime={publishedAt}>
        {formatUtcDate(locale, publishedAt, {
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
      </time>
      {readingTimeMinutes !== undefined && (
        <>
          <span aria-hidden="true">/</span>
          <span lang={locale}>
            {formatNumber(locale, readingTimeMinutes, {
              style: "unit",
              unit: "minute",
              unitDisplay: "long",
            })}
          </span>
        </>
      )}
    </>
  );
}

export function ArticleVideoFallback() {
  const locale = useBrowserLocale();
  return (
    <span lang={getMessageLocale(locale, "article.videoFallback")}>
      {t(locale, "article.videoFallback")}
    </span>
  );
}
