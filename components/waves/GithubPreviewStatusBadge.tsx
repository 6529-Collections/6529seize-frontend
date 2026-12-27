"use client";

import "@/i18n/namespaces/wave-link-previews";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useEffect, useMemo, useRef, useState } from "react";
import { SignalSlashIcon } from "@heroicons/react/24/outline";

import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import {
  fetchGithubPreview,
  type GithubStatusPreviewResponse,
} from "@/services/api/github-preview-api";

interface GithubPreviewStatusBadgeProps {
  readonly href: string;
  readonly initialPreview?: GithubStatusPreviewResponse | null | undefined;
  readonly compact?: boolean | undefined;
  readonly placement?: "absolute" | "inline" | undefined;
}

type BadgeTone = "green" | "purple" | "red" | "gray" | "amber";

interface BadgeViewModel {
  readonly label: string;
  readonly detail?: string | undefined;
  readonly tone: BadgeTone;
  readonly loading?: boolean | undefined;
}

interface GithubPreviewUrlInfo {
  readonly url: URL;
  readonly owner: string;
  readonly repo: string;
  readonly kind: "issue" | "pull";
}

interface GithubRepositoryLabel {
  readonly label: string;
  readonly ariaLabel: string;
}

interface KnownGithubRepositoryLabel {
  readonly label: string;
  readonly compactLabel: string;
}

const parseGithubPreviewUrl = (href: string): URL | null => {
  try {
    const url = new URL(href);
    const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
    if (hostname !== "github.com") {
      return null;
    }

    const [, , kind, number] = url.pathname.split("/").filter(Boolean);
    if ((kind !== "issues" && kind !== "pull") || !number) {
      return null;
    }

    return url;
  } catch {
    return null;
  }
};

const parseGithubPreviewUrlInfo = (
  href: string
): GithubPreviewUrlInfo | null => {
  const url = parseGithubPreviewUrl(href);
  if (!url) {
    return null;
  }

  const [owner, repo, kind] = url.pathname.split("/").filter(Boolean);
  if (!owner || !repo) {
    return null;
  }

  if (kind === "pull") {
    return { url, owner, repo, kind: "pull" };
  }

  if (kind === "issues") {
    return { url, owner, repo, kind: "issue" };
  }

  return null;
};

const KNOWN_6529_REPOSITORY_LABELS: Record<string, KnownGithubRepositoryLabel> =
  {
    "6529seize-frontend": { label: "Frontend", compactLabel: "FE" },
    "6529seize-backend": { label: "Backend", compactLabel: "BE" },
    "6529stream": { label: "Stream", compactLabel: "Stream" },
    "6529-safe-app": { label: "Safe App", compactLabel: "Safe" },
    "6529-reviewbot": { label: "Review Bot", compactLabel: "Bot" },
    "6529reviewbot": { label: "Review Bot", compactLabel: "Bot" },
  };

const getGithubRepositoryLabel = (
  githubInfo: GithubPreviewUrlInfo,
  compact: boolean
): GithubRepositoryLabel | null => {
  if (githubInfo.owner.toLowerCase() !== "6529-collections") {
    return null;
  }

  const repoKey = githubInfo.repo.toLowerCase();
  const knownLabel = KNOWN_6529_REPOSITORY_LABELS[repoKey];
  const ariaLabel = `6529-Collections/${githubInfo.repo}`;
  if (knownLabel) {
    return {
      label: compact ? knownLabel.compactLabel : knownLabel.label,
      ariaLabel,
    };
  }

  return {
    label: githubInfo.repo,
    ariaLabel,
  };
};

function getMergeabilityLabel(state: string, locale: SupportedLocale): string {
  switch (state) {
    case "clean":
      return t(locale, "waves.linkPreview.gitHub.mergeability.clean");
    case "blocked":
      return t(locale, "waves.linkPreview.gitHub.mergeability.blocked");
    case "behind":
      return t(locale, "waves.linkPreview.gitHub.mergeability.behind");
    case "dirty":
      return t(locale, "waves.linkPreview.gitHub.mergeability.dirty");
    case "unstable":
      return t(locale, "waves.linkPreview.gitHub.mergeability.unstable");
    case "has_hooks":
      return t(locale, "waves.linkPreview.gitHub.mergeability.hasHooks");
    case "draft":
      return t(locale, "waves.linkPreview.gitHub.mergeability.draft");
    default:
      return state.replaceAll("_", " ");
  }
}

const getBadgeViewModel = (
  preview: GithubStatusPreviewResponse,
  locale: SupportedLocale
): BadgeViewModel => {
  if (preview.type === "github.issue") {
    switch (preview.state) {
      case "open":
        return {
          label: t(locale, "waves.linkPreview.gitHub.open"),
          tone: "green",
        };
      case "closed_completed":
        return {
          label: t(locale, "waves.linkPreview.gitHub.completed"),
          tone: "purple",
        };
      case "closed_not_planned":
        return {
          label: t(locale, "waves.linkPreview.gitHub.notPlanned"),
          tone: "gray",
        };
      case "closed":
        return {
          label: t(locale, "waves.linkPreview.gitHub.closed"),
          tone: "red",
        };
    }
  }

  if (preview.state === "merged") {
    return {
      label: t(locale, "waves.linkPreview.gitHub.merged"),
      tone: "purple",
    };
  }

  if (preview.state === "draft") {
    return { label: t(locale, "waves.linkPreview.gitHub.draft"), tone: "gray" };
  }

  if (preview.state === "closed") {
    return { label: t(locale, "waves.linkPreview.gitHub.closed"), tone: "red" };
  }

  if (preview.reviewState === "changes_requested") {
    return {
      label: t(locale, "waves.linkPreview.gitHub.changesRequested"),
      tone: "red",
    };
  }

  if (preview.reviewState === "approved") {
    return {
      label: t(locale, "waves.linkPreview.gitHub.approved"),
      tone: "green",
    };
  }

  if (preview.mergeableState && preview.mergeableState !== "unknown") {
    return {
      label: t(locale, "waves.linkPreview.gitHub.open"),
      detail: getMergeabilityLabel(preview.mergeableState, locale),
      tone: preview.mergeableState === "clean" ? "green" : "amber",
    };
  }

  return { label: t(locale, "waves.linkPreview.gitHub.open"), tone: "green" };
};

const TONE_CLASSES: Record<BadgeTone, string> = {
  green:
    "tw-border-emerald-400/40 tw-bg-emerald-950/90 tw-text-emerald-100 tw-shadow-emerald-950/40",
  purple:
    "tw-border-violet-400/40 tw-bg-violet-950/90 tw-text-violet-100 tw-shadow-violet-950/40",
  red: "tw-border-iron-600/45 tw-bg-iron-950/70 tw-text-iron-400 tw-shadow-black/20",
  gray: "tw-border-iron-500/50 tw-bg-iron-950/90 tw-text-iron-100 tw-shadow-black/40",
  amber:
    "tw-border-amber-400/40 tw-bg-amber-950/90 tw-text-amber-100 tw-shadow-amber-950/40",
};

const VISIBLE_REFRESH_INTERVAL_MS = 30 * 1000;

type GithubStatusState =
  | { readonly type: "idle" }
  | { readonly type: "loading" }
  | { readonly type: "success"; readonly preview: GithubStatusPreviewResponse }
  | { readonly type: "error"; readonly message: string };

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return "Failed to get status";
};

const getStatusViewModel = (
  status: GithubStatusState,
  locale: SupportedLocale
): BadgeViewModel => {
  if (status.type === "success") {
    return getBadgeViewModel(status.preview, locale);
  }

  if (status.type === "error") {
    return {
      label: t(locale, "waves.linkPreview.gitHub.statusUnavailable"),
      tone: "red",
    };
  }

  return {
    label: t(locale, "waves.linkPreview.gitHub.loadingStatus"),
    tone: "gray",
    loading: true,
  };
};

const getBadgeTitle = (
  status: GithubStatusState,
  viewModel: BadgeViewModel,
  detail: string | undefined
): string => {
  if (status.type === "error") {
    return viewModel.label;
  }

  if (detail) {
    return `${viewModel.label} · ${detail}`;
  }

  return viewModel.label;
};

interface IssueAssigneeLabels {
  readonly mobile: string;
  readonly desktop: string;
}

const getIssueAssigneeLabels = (
  preview: GithubStatusPreviewResponse,
  locale: SupportedLocale
): IssueAssigneeLabels | null => {
  if (preview.type !== "github.issue") {
    return null;
  }

  const legacyAssignee =
    "assignee" in preview && typeof preview.assignee === "string"
      ? preview.assignee
      : null;
  const previewAssignees = Array.isArray(preview.assignees)
    ? preview.assignees
    : [];
  let assignees: readonly string[] = [];
  if (previewAssignees.length > 0) {
    assignees = previewAssignees;
  } else if (legacyAssignee) {
    assignees = [legacyAssignee];
  }

  const [firstAssignee, ...additionalAssignees] = assignees;
  if (!firstAssignee) {
    return {
      mobile: t(locale, "waves.linkPreview.gitHub.unassigned"),
      desktop: t(locale, "waves.linkPreview.gitHub.unassigned"),
    };
  }

  if (additionalAssignees.length === 1) {
    return {
      mobile: `@${firstAssignee} +1`,
      desktop: `@${firstAssignee}, @${additionalAssignees[0]}`,
    };
  }

  if (additionalAssignees.length > 0) {
    const compactLabel = `@${firstAssignee} +${formatInteger(locale, additionalAssignees.length)}`;
    return {
      mobile: compactLabel,
      desktop: compactLabel,
    };
  }

  return { mobile: `@${firstAssignee}`, desktop: `@${firstAssignee}` };
};

export default function GithubPreviewStatusBadge({
  href,
  initialPreview,
  compact = false,
  placement = "absolute",
}: GithubPreviewStatusBadgeProps) {
  const locale = useBrowserLocale();
  const githubInfo = useMemo(() => parseGithubPreviewUrlInfo(href), [href]);
  const badgeRef = useRef<HTMLSpanElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [status, setStatus] = useState<GithubStatusState>(() =>
    initialPreview
      ? { type: "success", preview: initialPreview }
      : { type: "idle" }
  );

  useEffect(() => {
    if (!githubInfo) {
      setIsVisible(false);
      return;
    }

    const badge = badgeRef.current;
    if (!badge || typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry?.isIntersecting === true),
      { threshold: 0.1 }
    );
    observer.observe(badge);

    return () => observer.disconnect();
  }, [githubInfo]);

  useEffect(() => {
    if (!githubInfo) {
      setStatus({ type: "idle" });
      return;
    }

    let active = true;

    if (initialPreview) {
      setStatus({ type: "success", preview: initialPreview });
      return () => {
        active = false;
      };
    }

    if (!isVisible) {
      return () => {
        active = false;
      };
    }

    setStatus({ type: "loading" });

    fetchGithubPreview(githubInfo.url.toString())
      .then((response) => {
        if (active) {
          if (
            response.type === "github.issue" ||
            response.type === "github.pull_request"
          ) {
            setStatus({ type: "success", preview: response });
          } else {
            setStatus({ type: "idle" });
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setStatus({
            type: "error",
            message: getErrorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [githubInfo, initialPreview, isVisible]);

  useEffect(() => {
    if (!githubInfo || !isVisible) {
      return;
    }

    let active = true;

    const refreshStatus = () => {
      fetchGithubPreview(githubInfo.url.toString(), { bypassCache: true })
        .then((response) => {
          if (active) {
            if (
              response.type === "github.issue" ||
              response.type === "github.pull_request"
            ) {
              setStatus({ type: "success", preview: response });
            } else {
              setStatus({ type: "idle" });
            }
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setStatus({
              type: "error",
              message: getErrorMessage(error),
            });
          }
        });
    };

    const interval = globalThis.setInterval(
      refreshStatus,
      VISIBLE_REFRESH_INTERVAL_MS
    );

    return () => {
      active = false;
      globalThis.clearInterval(interval);
    };
  }, [githubInfo, isVisible]);

  if (!githubInfo) {
    return null;
  }

  const viewModel = getStatusViewModel(status, locale);
  const detail = compact ? undefined : viewModel.detail;
  const issueAssigneeLabels =
    status.type === "success"
      ? getIssueAssigneeLabels(status.preview, locale)
      : null;
  const statusTitle = getBadgeTitle(
    status,
    viewModel,
    issueAssigneeLabels?.desktop ?? detail
  );
  const repoLabel = getGithubRepositoryLabel(githubInfo, compact);
  const title = repoLabel
    ? `${repoLabel.ariaLabel}: ${statusTitle}`
    : statusTitle;
  const placementClasses =
    placement === "absolute"
      ? "tw-absolute tw-right-2 tw-top-2 tw-z-20 tw-max-w-[calc(100%-1rem)]"
      : "tw-relative tw-max-w-full";
  const badge = (
    <span
      ref={badgeRef}
      className={`tw-pointer-events-auto tw-inline-flex tw-min-w-0 tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-solid tw-px-2.5 tw-py-1 tw-text-[11px] tw-font-semibold tw-leading-none tw-shadow-lg tw-backdrop-blur-md ${placementClasses} ${TONE_CLASSES[viewModel.tone]}`}
      data-testid="github-preview-status-badge"
      role="img"
      aria-label={title}
    >
      {repoLabel && (
        <span
          className="tw-inline-flex tw-max-w-28 tw-shrink-0 tw-items-center tw-rounded-full tw-border tw-border-solid tw-border-cyan-300/35 tw-bg-cyan-950/80 tw-px-1.5 tw-py-0.5 tw-text-[10px] tw-font-bold tw-uppercase tw-leading-none tw-text-cyan-100"
          data-testid="github-preview-repo-label"
          title={repoLabel.ariaLabel}
        >
          <span className="tw-truncate">{repoLabel.label}</span>
        </span>
      )}
      {viewModel.loading && (
        <span className="tw-h-2 tw-w-2 tw-animate-spin tw-rounded-full tw-border tw-border-solid tw-border-current tw-border-r-transparent" />
      )}
      {status.type === "error" ? (
        <SignalSlashIcon
          className="tw-h-3.5 tw-w-3.5"
          aria-hidden="true"
          strokeWidth={2}
        />
      ) : (
        <span className="tw-line-clamp-1 tw-min-w-0 tw-capitalize">
          {viewModel.label}
        </span>
      )}
      {detail && (
        <span className="tw-hidden tw-font-medium tw-normal-case tw-opacity-70 sm:tw-inline">
          {detail}
        </span>
      )}
      {issueAssigneeLabels && (
        <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-font-medium tw-normal-case tw-opacity-80">
          <span aria-hidden="true">·</span>
          {issueAssigneeLabels.mobile === issueAssigneeLabels.desktop ? (
            <span
              className="tw-line-clamp-1"
              data-testid="github-preview-assignee-label"
            >
              {issueAssigneeLabels.desktop}
            </span>
          ) : (
            <>
              <span
                className="tw-line-clamp-1 sm:tw-hidden"
                data-testid="github-preview-assignee-mobile-label"
              >
                {issueAssigneeLabels.mobile}
              </span>
              <span
                className="tw-line-clamp-1 tw-hidden sm:tw-inline"
                data-testid="github-preview-assignee-desktop-label"
              >
                {issueAssigneeLabels.desktop}
              </span>
            </>
          )}
        </span>
      )}
    </span>
  );

  if (status.type !== "error") {
    return badge;
  }

  if (placement === "inline") {
    return badge;
  }

  return (
    <CustomTooltip content={viewModel.label} placement="top" delayShow={200}>
      {badge}
    </CustomTooltip>
  );
}
