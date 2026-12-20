import "@/i18n/namespaces/wave-link-previews";
import {
  formatDate as formatLocalizedDate,
  formatNumber,
  selectPluralCategory,
} from "@/i18n/format";
import { withDisplayTimeZoneDate } from "@/lib/display-time-zone/displayTimeZone";
import { getCurrentDisplayTimeZone } from "@/lib/display-time-zone/displayTimeZoneStore";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import {
  formatFileSizeLabel,
  getLocalizedFileKindLabel,
  getLocalizedGithubFileKindLabel,
} from "@/lib/link-preview/filePreviewI18n";
import type {
  GithubContentPreviewResponse,
  GithubPreviewChecks,
  GithubPreviewLabel,
  GithubPreviewResponse,
  GithubStatusPreviewResponse,
} from "@/services/api/github-preview-api";
import {
  GITHUB_ACCENTS,
  type GithubAccent,
  type GithubFact,
  type GithubLinkKind,
  type ParsedGithubLink,
} from "./githubPreviewParser";

export const shouldFetchGithubPreview = (link: ParsedGithubLink): boolean =>
  link.kind !== "github";

export const isStatusPreview = (
  preview: GithubPreviewResponse | null
): preview is GithubStatusPreviewResponse =>
  preview?.type === "github.issue" || preview?.type === "github.pull_request";

const formatCompactNumber = (
  value: number | null | undefined,
  locale: SupportedLocale
): string | null =>
  typeof value === "number"
    ? formatNumber(locale, value, {
        notation: "compact",
        maximumFractionDigits: 1,
      })
    : null;

const formatInteger = (
  value: number | null | undefined,
  locale: SupportedLocale
): string | null =>
  typeof value === "number" ? formatNumber(locale, value) : null;

const formatDate = (
  value: string | null | undefined,
  locale: SupportedLocale
): string | null => {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return formatLocalizedDate(
    locale,
    date,
    withDisplayTimeZoneDate(getCurrentDisplayTimeZone(), {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  );
};

const formatCount = (
  locale: SupportedLocale,
  value: number | null | undefined,
  one: MessageKey,
  other: MessageKey
): string | null => {
  if (typeof value !== "number") return null;
  const key = selectPluralCategory(locale, value) === "one" ? one : other;
  return t(locale, key, { count: formatNumber(locale, value) });
};

const formatDiff = (
  additions: number | null | undefined,
  deletions: number | null | undefined,
  locale: SupportedLocale
): string | null => {
  if (typeof additions !== "number" && typeof deletions !== "number") {
    return null;
  }

  return `+${formatInteger(additions ?? 0, locale)} / -${formatInteger(deletions ?? 0, locale)}`;
};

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

const getStatusLabel = (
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

const joinDetailParts = (
  parts: readonly (string | null | undefined)[]
): string => parts.filter((part): part is string => Boolean(part)).join(" - ");

const joinMetaParts = (parts: readonly (string | null | undefined)[]): string =>
  parts.filter((part): part is string => Boolean(part)).join(" / ");

const getChecksLabel = (
  checks: GithubPreviewChecks | null | undefined,
  locale: SupportedLocale
): string | null => {
  if (!checks) {
    return null;
  }

  if (checks.state === "success" && typeof checks.total === "number") {
    return t(locale, "waves.linkPreview.gitHub.checks.passing", {
      count: formatNumber(locale, checks.total),
    });
  }

  if (checks.state === "failure" && typeof checks.failed === "number") {
    return t(locale, "waves.linkPreview.gitHub.checks.failing", {
      count: formatNumber(locale, checks.failed),
    });
  }

  if (checks.state === "pending" && typeof checks.pending === "number") {
    return t(locale, "waves.linkPreview.gitHub.checks.pending", {
      count: formatNumber(locale, checks.pending),
    });
  }

  return getStatusLabel(locale, checks.state, true);
};

const getChecksTone = (
  checks: GithubPreviewChecks | null | undefined
): GithubFact["tone"] => {
  switch (checks?.state) {
    case "success":
      return "success";
    case "failure":
      return "danger";
    case "pending":
      return "warning";
    default:
      return "default";
  }
};

const compactFacts = (
  facts: readonly (GithubFact | null)[]
): readonly GithubFact[] =>
  facts.filter(
    (fact): fact is GithubFact => fact !== null && fact.value.trim().length > 0
  );

export const getKindLabel = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  let effectiveKind = link.kind;
  if (preview?.type === "github.pull_request") {
    effectiveKind = "pull";
  } else if (preview?.type === "github.issue") {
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
    case "github.issue":
      return t(locale, "waves.linkPreview.gitHub.kind.issue");
    case "github.pull_request":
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
    case "github.issue":
      return "issue";
    case "github.pull_request":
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

type GithubPreviewOf<TType extends GithubPreviewResponse["type"]> = Extract<
  GithubPreviewResponse,
  { readonly type: TType }
>;

const getRepositoryDetail = (
  repoLabel: string,
  preview: GithubPreviewOf<"github.repository">,
  locale: SupportedLocale
): string =>
  joinDetailParts([
    repoLabel,
    preview.description,
    preview.language,
    preview.archived ? t(locale, "waves.linkPreview.gitHub.archived") : null,
    preview.stars !== null
      ? t(locale, "waves.linkPreview.gitHub.detail.stars", {
          count: formatCompactNumber(preview.stars, locale) ?? "",
        })
      : null,
    preview.forks !== null
      ? t(locale, "waves.linkPreview.gitHub.detail.forks", {
          count: formatCompactNumber(preview.forks, locale) ?? "",
        })
      : null,
  ]);

const getFileDetail = (
  repoLabel: string,
  preview: GithubContentPreviewResponse,
  locale: SupportedLocale
): string =>
  joinDetailParts([
    repoLabel,
    preview.path,
    preview.fileKind
      ? getLocalizedFileKindLabel(locale, preview.fileKind)
      : null,
    preview.ref,
    formatFileSizeLabel(preview.size, locale),
  ]);

const getDirectoryDetail = (
  repoLabel: string,
  preview: GithubContentPreviewResponse,
  locale: SupportedLocale
): string =>
  joinDetailParts([
    repoLabel,
    preview.path,
    preview.ref,
    formatCount(
      locale,
      preview.itemCount,
      "waves.linkPreview.gitHub.count.item.one",
      "waves.linkPreview.gitHub.count.item.other"
    ),
  ]);

const getFallbackDetail = (
  link: ParsedGithubLink,
  repoLabel: string,
  locale: SupportedLocale
): string => {
  if (link.kind === "pull" && link.number) {
    return t(locale, "waves.linkPreview.gitHub.detail.request", {
      repo: repoLabel,
      number: link.number,
    });
  }
  if (link.kind === "issue" && link.number) {
    return t(locale, "waves.linkPreview.gitHub.detail.issue", {
      repo: repoLabel,
      number: link.number,
    });
  }
  return link.pathLabel ? `${repoLabel} - ${link.pathLabel}` : repoLabel;
};

export const getDetailText = (
  link: ParsedGithubLink,
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  const repoLabel = `${link.owner}/${link.repo}`;

  switch (preview?.type) {
    case "github.pull_request":
      return t(locale, "waves.linkPreview.gitHub.detail.request", {
        repo: repoLabel,
        number: preview.number,
      });
    case "github.issue":
      return t(locale, "waves.linkPreview.gitHub.detail.issue", {
        repo: repoLabel,
        number: preview.number,
      });
    case "github.repository":
      return getRepositoryDetail(repoLabel, preview, locale);
    case "github.file":
      return getFileDetail(repoLabel, preview, locale);
    case "github.directory":
      return getDirectoryDetail(repoLabel, preview, locale);
    case "github.commit":
      return joinDetailParts([
        repoLabel,
        preview.shortSha,
        preview.author ? `@${preview.author}` : null,
        formatDate(preview.committedAt, locale),
      ]);
    case "github.release":
      return joinDetailParts([
        repoLabel,
        preview.tagName,
        getStatusLabel(locale, preview.state),
        formatDate(preview.publishedAt, locale),
      ]);
    case "github.actions":
      return joinDetailParts([
        repoLabel,
        preview.runNumber
          ? t(locale, "waves.linkPreview.gitHub.detail.run", {
              number: formatNumber(locale, preview.runNumber),
            })
          : null,
        getStatusLabel(locale, preview.conclusion ?? preview.status),
        preview.event,
      ]);
    case "github.discussion":
      return joinDetailParts([
        repoLabel,
        preview.number
          ? t(locale, "waves.linkPreview.gitHub.detail.discussion", {
              number: preview.number,
            })
          : null,
        preview.category,
        getStatusLabel(locale, preview.state),
        formatCount(
          locale,
          preview.comments,
          "waves.linkPreview.gitHub.count.comment.one",
          "waves.linkPreview.gitHub.count.comment.other"
        ),
      ]);
    case undefined:
      return getFallbackDetail(link, repoLabel, locale);
  }
};

const formatGithubAuthor = (
  author: string | null | undefined,
  locale: SupportedLocale
): string | null =>
  author ? t(locale, "waves.linkPreview.gitHub.meta.author", { author }) : null;

const formatGithubDate = (
  locale: SupportedLocale,
  key: MessageKey,
  value: string | null | undefined
): string | null => {
  const date = formatDate(value, locale);
  return date ? t(locale, key, { date }) : null;
};

const formatGithubBranches = (
  headRef: string | null | undefined,
  baseRef: string | null | undefined
): string | null => (headRef && baseRef ? `${headRef} -> ${baseRef}` : null);

const formatGithubPrefix = (
  locale: SupportedLocale,
  key: MessageKey,
  value: string | null | undefined
): string | null => (value ? t(locale, key, { value }) : null);

export const getMetaText = (
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string | null => {
  switch (preview?.type) {
    case "github.pull_request":
      return joinMetaParts([
        formatGithubAuthor(preview.author, locale),
        formatGithubDate(
          locale,
          "waves.linkPreview.gitHub.meta.updated",
          preview.updatedAt
        ),
        formatGithubBranches(preview.headRef, preview.baseRef),
      ]);
    case "github.issue":
      return joinMetaParts([
        formatGithubAuthor(preview.author, locale),
        formatGithubDate(
          locale,
          "waves.linkPreview.gitHub.meta.updated",
          preview.updatedAt
        ),
      ]);
    case "github.repository":
      return joinMetaParts([
        getStatusLabel(locale, preview.visibility),
        formatGithubPrefix(
          locale,
          "waves.linkPreview.gitHub.meta.default",
          preview.defaultBranch
        ),
        formatGithubDate(
          locale,
          "waves.linkPreview.gitHub.meta.pushed",
          preview.pushedAt
        ),
      ]);
    case "github.file":
    case "github.directory":
      return joinMetaParts([
        preview.path,
        formatGithubPrefix(
          locale,
          "waves.linkPreview.gitHub.meta.ref",
          preview.ref
        ),
      ]);
    default:
      return null;
  }
};

const getAssigneeLabel = (
  assignees: readonly string[] | null | undefined,
  locale: SupportedLocale
): string | null => {
  if (!assignees || assignees.length === 0) {
    return null;
  }

  const [firstAssignee, ...rest] = assignees;
  if (!firstAssignee) {
    return null;
  }

  return rest.length > 0
    ? `@${firstAssignee} +${formatNumber(locale, rest.length, { useGrouping: false })}`
    : `@${firstAssignee}`;
};

export const getPreviewLabels = (
  preview: GithubPreviewResponse | null
): readonly GithubPreviewLabel[] => {
  if (
    preview?.type === "github.issue" ||
    preview?.type === "github.pull_request"
  ) {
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

const createFact = (
  label: string,
  value: string | null | undefined,
  tone?: GithubFact["tone"]
): GithubFact | null => (value ? { label, value, tone } : null);

const getReviewFact = (
  reviewState: GithubPreviewOf<"github.pull_request">["reviewState"],
  locale: SupportedLocale
): GithubFact | null => {
  if (reviewState === "none") {
    return null;
  }
  const changesRequested = reviewState === "changes_requested";
  return {
    label: t(locale, "waves.linkPreview.gitHub.fact.review"),
    value: changesRequested
      ? t(locale, "waves.linkPreview.gitHub.changesRequested")
      : t(locale, "waves.linkPreview.gitHub.approved"),
    tone: changesRequested ? "danger" : "success",
  };
};

const getPullRequestFacts = (
  preview: GithubPreviewOf<"github.pull_request">,
  locale: SupportedLocale
): readonly GithubFact[] => {
  const checksLabel = getChecksLabel(preview.checks, locale);
  return compactFacts([
    checksLabel
      ? {
          label: t(locale, "waves.linkPreview.gitHub.fact.checks"),
          value: checksLabel,
          tone: getChecksTone(preview.checks),
        }
      : null,
    getReviewFact(preview.reviewState, locale),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.diff"),
      formatDiff(preview.additions, preview.deletions, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.files"),
      formatCount(
        locale,
        preview.changedFiles,
        "waves.linkPreview.gitHub.count.file.one",
        "waves.linkPreview.gitHub.count.file.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.commits"),
      formatCount(
        locale,
        preview.commits,
        "waves.linkPreview.gitHub.count.commit.one",
        "waves.linkPreview.gitHub.count.commit.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.comments"),
      formatCount(
        locale,
        preview.comments,
        "waves.linkPreview.gitHub.count.comment.one",
        "waves.linkPreview.gitHub.count.comment.other"
      )
    ),
  ]);
};

const getIssueFacts = (
  preview: GithubPreviewOf<"github.issue">,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.assignees"),
      getAssigneeLabel(preview.assignees, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.comments"),
      formatCount(
        locale,
        preview.comments,
        "waves.linkPreview.gitHub.count.comment.one",
        "waves.linkPreview.gitHub.count.comment.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.closed"),
      formatDate(preview.closedAt, locale)
    ),
  ]);

const getRepositoryFacts = (
  preview: GithubPreviewOf<"github.repository">,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.language"),
      preview.language
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.stars"),
      formatCompactNumber(preview.stars, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.forks"),
      formatCompactNumber(preview.forks, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.open"),
      formatCount(
        locale,
        preview.openIssues,
        "waves.linkPreview.gitHub.count.issue.one",
        "waves.linkPreview.gitHub.count.issue.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.license"),
      preview.license
    ),
  ]);

const getLineAnchor = (
  preview: GithubContentPreviewResponse
): string | null => {
  if (!preview.lineStart) {
    return null;
  }
  if (preview.lineEnd && preview.lineEnd !== preview.lineStart) {
    return `L${preview.lineStart}-L${preview.lineEnd}`;
  }
  return `L${preview.lineStart}`;
};

const getFileFacts = (
  preview: GithubContentPreviewResponse,
  locale: SupportedLocale
): readonly GithubFact[] => {
  const showMimeType =
    preview.mimeType &&
    preview.fileKind !== "code" &&
    preview.fileKind !== "text";
  return compactFacts([
    preview.fileKind
      ? {
          label: t(locale, "linkPreview.github.fact.type"),
          value: getLocalizedFileKindLabel(locale, preview.fileKind),
        }
      : null,
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.language"),
      preview.language
    ),
    showMimeType
      ? {
          label: t(locale, "linkPreview.github.fact.mime"),
          value: preview.mimeType,
        }
      : null,
    createFact(t(locale, "waves.linkPreview.gitHub.fact.ref"), preview.ref),
    createFact(
      t(locale, "linkPreview.file.fact.size"),
      formatFileSizeLabel(preview.size, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.lines"),
      formatCount(
        locale,
        preview.lineCount,
        "waves.linkPreview.gitHub.count.line.one",
        "waves.linkPreview.gitHub.count.line.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.anchor"),
      getLineAnchor(preview)
    ),
  ]);
};

const getDirectoryFacts = (
  preview: GithubContentPreviewResponse,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    createFact(t(locale, "waves.linkPreview.gitHub.fact.ref"), preview.ref),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.items"),
      formatCount(
        locale,
        preview.itemCount,
        "waves.linkPreview.gitHub.count.item.one",
        "waves.linkPreview.gitHub.count.item.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.files"),
      formatCount(
        locale,
        preview.fileCount,
        "waves.linkPreview.gitHub.count.file.one",
        "waves.linkPreview.gitHub.count.file.other"
      )
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.folders"),
      formatCount(
        locale,
        preview.directoryCount,
        "waves.linkPreview.gitHub.count.folder.one",
        "waves.linkPreview.gitHub.count.folder.other"
      )
    ),
  ]);

const getCommitFacts = (
  preview: GithubPreviewOf<"github.commit">,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    { label: "SHA", value: preview.shortSha },
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.author"),
      preview.author ? `@${preview.author}` : null
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.date"),
      formatDate(preview.committedAt, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.diff"),
      formatDiff(preview.additions, preview.deletions, locale)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.files"),
      formatCount(
        locale,
        preview.changedFiles,
        "waves.linkPreview.gitHub.count.file.one",
        "waves.linkPreview.gitHub.count.file.other"
      )
    ),
  ]);

const getReleaseFacts = (
  preview: GithubPreviewOf<"github.release">,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    createFact(t(locale, "waves.linkPreview.gitHub.fact.tag"), preview.tagName),
    {
      label: t(locale, "waves.linkPreview.gitHub.fact.state"),
      value: getStatusLabel(locale, preview.state, true) ?? preview.state,
    },
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.published"),
      formatDate(preview.publishedAt, locale)
    ),
  ]);

const getActionsTone = (
  conclusion: GithubPreviewOf<"github.actions">["conclusion"]
): GithubFact["tone"] => {
  if (conclusion === "success") {
    return "success";
  }
  return conclusion ? "danger" : "default";
};

const getActionsFacts = (
  preview: GithubPreviewOf<"github.actions">,
  locale: SupportedLocale
): readonly GithubFact[] => {
  const status = getStatusLabel(
    locale,
    preview.conclusion ?? preview.status,
    true
  );
  return compactFacts([
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.run"),
      preview.runNumber ? `#${formatInteger(preview.runNumber, locale)}` : null
    ),
    status
      ? {
          label: t(locale, "waves.linkPreview.gitHub.fact.status"),
          value: status,
          tone: getActionsTone(preview.conclusion),
        }
      : null,
    createFact(t(locale, "waves.linkPreview.gitHub.fact.event"), preview.event),
  ]);
};

const getDiscussionFacts = (
  preview: GithubPreviewOf<"github.discussion">,
  locale: SupportedLocale
): readonly GithubFact[] =>
  compactFacts([
    createFact(
      t(locale, "waves.linkPreview.gitHub.kind.discussion"),
      preview.number ? `#${preview.number}` : null
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.category"),
      preview.category
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.state"),
      getStatusLabel(locale, preview.state, true)
    ),
    createFact(
      t(locale, "waves.linkPreview.gitHub.fact.comments"),
      formatCount(
        locale,
        preview.comments,
        "waves.linkPreview.gitHub.count.comment.one",
        "waves.linkPreview.gitHub.count.comment.other"
      )
    ),
  ]);

export const getPreviewFacts = (
  preview: GithubPreviewResponse | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): readonly GithubFact[] => {
  if (!preview) {
    return [];
  }

  switch (preview.type) {
    case "github.pull_request":
      return getPullRequestFacts(preview, locale);
    case "github.issue":
      return getIssueFacts(preview, locale);
    case "github.repository":
      return getRepositoryFacts(preview, locale);
    case "github.file":
      return getFileFacts(preview, locale);
    case "github.directory":
      return getDirectoryFacts(preview, locale);
    case "github.commit":
      return getCommitFacts(preview, locale);
    case "github.release":
      return getReleaseFacts(preview, locale);
    case "github.actions":
      return getActionsFacts(preview, locale);
    case "github.discussion":
      return getDiscussionFacts(preview, locale);
  }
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
