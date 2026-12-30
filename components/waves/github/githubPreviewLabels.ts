import "@/i18n/namespaces/wave-link-previews";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { getLocalizedGithubFileKindLabel } from "@/lib/link-preview/filePreviewI18n";
import type {
  GithubPreviewLabel,
  GithubPreviewResponse,
} from "@/services/api/github-preview-api";
import {
  GITHUB_ACCENTS,
  type GithubAccent,
  type GithubLinkKind,
  type ParsedGithubLink,
} from "./githubPreviewParser";

const PULL_REQUEST_TYPE = "github.pull_request";
const ISSUE_TYPE = "github.issue";

const STATUS_KEYS = new Map<string, MessageKey>([
  ["open", "waves.linkPreview.gitHub.open"],
  ["closed", "waves.linkPreview.gitHub.closed"],
  ["answered", "waves.linkPreview.gitHub.status.answered"],
  ["draft", "waves.linkPreview.gitHub.draft"],
  ["prerelease", "waves.linkPreview.gitHub.status.prerelease"],
  ["published", "waves.linkPreview.gitHub.fact.published"],
  ["completed", "waves.linkPreview.gitHub.completed"],
  ["in_progress", "waves.linkPreview.gitHub.status.inProgress"],
  ["queued", "waves.linkPreview.gitHub.status.queued"],
  ["requested", "waves.linkPreview.gitHub.status.requested"],
  ["waiting", "waves.linkPreview.gitHub.status.waiting"],
  ["success", "waves.linkPreview.gitHub.status.success"],
  ["failure", "waves.linkPreview.gitHub.status.failure"],
  ["pending", "waves.linkPreview.gitHub.status.pending"],
  ["neutral", "waves.linkPreview.gitHub.status.neutral"],
  ["skipped", "waves.linkPreview.gitHub.status.skipped"],
  ["cancelled", "waves.linkPreview.gitHub.status.cancelled"],
  ["timed_out", "waves.linkPreview.gitHub.status.timedOut"],
  ["action_required", "waves.linkPreview.gitHub.status.actionRequired"],
  ["stale", "waves.linkPreview.gitHub.status.stale"],
  ["unknown", "waves.linkPreview.gitHub.status.unknown"],
  ["public", "waves.linkPreview.gitHub.status.public"],
  ["private", "waves.linkPreview.gitHub.status.private"],
  ["internal", "waves.linkPreview.gitHub.status.internal"],
]);

export const getStatusLabel = (
  locale: SupportedLocale,
  value: string | null | undefined,
  titleCase = false
): string | null => {
  if (!value) return null;
  const key = STATUS_KEYS.get(value);
  if (key && locale !== DEFAULT_LOCALE && locale !== "en-GB")
    return t(locale, key);
  const normalized = value.replaceAll("_", " ");
  return titleCase
    ? normalized.replace(/\b\w/g, (letter) => letter.toUpperCase())
    : normalized;
};

export const getKindLabel = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  let effectiveKind = link.kind;
  if (preview?.type === PULL_REQUEST_TYPE) {
    effectiveKind = "pull";
  } else if (preview?.type === ISSUE_TYPE) {
    effectiveKind = "issue";
  }

  switch (effectiveKind) {
    case "pull":
      return t(locale, "waves.linkPreview.gitHub.kind.pullRequest");
    case "issue":
      return t(locale, "waves.linkPreview.gitHub.kind.issue");
    case "file":
      return t(locale, "waves.linkPreview.gitHub.kind.file");
    case "directory":
      return t(locale, "waves.linkPreview.gitHub.kind.directory");
    case "commit":
      return t(locale, "waves.linkPreview.gitHub.kind.commit");
    case "release":
      return t(locale, "waves.linkPreview.gitHub.kind.release");
    case "actions":
      return t(locale, "waves.linkPreview.gitHub.kind.actions");
    case "discussion":
      return t(locale, "waves.linkPreview.gitHub.kind.discussion");
    case "repository":
      return t(locale, "waves.linkPreview.gitHub.kind.repository");
    case "github":
      return "GitHub";
  }
};

export const getKindLabelFromPreview = (
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string | null => {
  switch (preview?.type) {
    case ISSUE_TYPE:
      return t(locale, "waves.linkPreview.gitHub.kind.issue");
    case PULL_REQUEST_TYPE:
      return t(locale, "waves.linkPreview.gitHub.kind.pullRequest");
    case "github.repository":
      return t(locale, "waves.linkPreview.gitHub.kind.repository");
    case "github.file": {
      if (!preview.fileKind) {
        return t(locale, "waves.linkPreview.gitHub.kind.file");
      }
      return getLocalizedGithubFileKindLabel(locale, preview.fileKind);
    }
    case "github.directory":
      return t(locale, "waves.linkPreview.gitHub.kind.directory");
    case "github.commit":
      return t(locale, "waves.linkPreview.gitHub.kind.commit");
    case "github.release":
      return t(locale, "waves.linkPreview.gitHub.kind.release");
    case "github.actions":
      return t(locale, "waves.linkPreview.gitHub.kind.actions");
    case "github.discussion":
      return t(locale, "waves.linkPreview.gitHub.kind.discussion");
    case undefined:
      return null;
  }
};

const getAccentKind = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null
): GithubLinkKind => {
  switch (preview?.type) {
    case ISSUE_TYPE:
      return "issue";
    case PULL_REQUEST_TYPE:
      return "pull";
    case "github.repository":
      return "repository";
    case "github.file":
      return "file";
    case "github.directory":
      return "directory";
    case "github.commit":
      return "commit";
    case "github.release":
      return "release";
    case "github.actions":
      return "actions";
    case "github.discussion":
      return "discussion";
    case undefined:
      return link.kind;
  }
};

export const getAccent = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null
): GithubAccent => {
  const kind = getAccentKind(link, preview);
  return { kind, ...GITHUB_ACCENTS[kind] };
};

const getFallbackTitle = (
  link: ParsedGithubLink,
  locale: SupportedLocale
): string => {
  switch (link.kind) {
    case "pull":
      return t(locale, "waves.linkPreview.gitHub.title.pull", {
        number: link.number ?? "",
      });
    case "issue":
      return t(locale, "waves.linkPreview.gitHub.title.issue", {
        number: link.number ?? "",
      });
    case "repository":
      return `${link.owner}/${link.repo}`;
    case "file":
      return link.pathLabel ?? t(locale, "waves.linkPreview.gitHub.kind.file");
    case "directory":
      return (
        link.pathLabel ?? t(locale, "waves.linkPreview.gitHub.kind.directory")
      );
    case "commit":
      return t(locale, "waves.linkPreview.gitHub.title.commit", {
        ref: link.pathLabel ?? "",
      }).trim();
    case "release":
      return (
        link.pathLabel ?? t(locale, "waves.linkPreview.gitHub.kind.release")
      );
    case "actions":
      return (
        link.pathLabel ?? t(locale, "waves.linkPreview.gitHub.kind.actions")
      );
    case "discussion":
      return t(locale, "waves.linkPreview.gitHub.title.discussion", {
        ref: link.pathLabel ?? "",
      }).trim();
    case "github":
      // Unknown GitHub subroutes intentionally skip metadata fetching.
      return link.pathLabel ?? `${link.owner}/${link.repo}`;
  }
};

export const getCardTitle = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  const title = preview?.title?.trim();
  return title && title.length > 0 ? title : getFallbackTitle(link, locale);
};

export const getPreviewLabels = (
  preview: GithubPreviewResponse | null
): readonly GithubPreviewLabel[] => {
  if (preview?.type === ISSUE_TYPE || preview?.type === PULL_REQUEST_TYPE) {
    return preview.labels ?? [];
  }

  if (preview?.type === "github.repository") {
    return (
      preview.topics?.map((topic) => ({
        name: topic,
        color: null,
      })) ?? []
    );
  }

  return [];
};

export const getAriaLabel = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  const kindLabel = (
    getKindLabelFromPreview(preview, locale) ??
    getKindLabel(link, preview, locale)
  ).toLocaleLowerCase(locale);
  const title = getCardTitle(link, preview, locale);
  return t(locale, "waves.linkPreview.gitHub.openCard", {
    kind: kindLabel,
    title,
  });
};
