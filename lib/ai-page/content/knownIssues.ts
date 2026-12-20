import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
// What is known about the test release: the bugs and limits known so far,
// each with its fix and its cause, and what hasn't been tested yet, by
// system. From 6529 AI's install guides, their notes on what was tested,
// its notes on updates, and its walk-through of real use. It runs
// models on the person's own computer only and hides the network, so
// nothing here is about the network. Text may hold **bold**, *italic*,
// `code` and [links](/path).

import type { AiCode } from "./guide";

/** The day this list last changed, `YYYY-MM-DD`. */
export const AI_KNOWN_ISSUES_UPDATED = "2026-11-22";

type AiSystemKey = "mac" | "windows" | "linux" | "everywhere";

/** A bug or limit: what you see, what to do, and why, in a line. */
type AiKnownBug = {
  readonly system: AiSystemKey;
  readonly symptom: string;
  readonly fix: string;
  /** Commands for the fix, each with a copy button. */
  readonly code?: readonly AiCode[] | undefined;
  readonly cause: string;
};

export function getAiKnownBugs(locale: MessageLocale): readonly AiKnownBug[] {
  return [
    {
      system: "everywhere",
      symptom: t(locale, "ai.knownIssues.bugs.symptom1", {
        code1: "`nemotron-3-nano-omni-30b`",
        screen2: "**Models**",
        screen3: "**Can't run here**",
      }),
      fix: t(locale, "ai.knownIssues.bugs.fix1"),
      cause: t(locale, "ai.knownIssues.bugs.cause1"),
    },
    {
      system: "everywhere",
      symptom: t(locale, "ai.knownIssues.bugs.symptom2"),
      fix: t(locale, "ai.knownIssues.bugs.fix2"),
      cause: t(locale, "ai.knownIssues.bugs.cause2"),
    },
    {
      system: "everywhere",
      symptom: t(locale, "ai.knownIssues.bugs.symptom3"),
      fix: t(locale, "ai.knownIssues.bugs.fix3", {
        link1: "[" + t(locale, "ai.knownIssues.bugs.fix3Link1") + "](/ai)",
      }),
      cause: t(locale, "ai.knownIssues.bugs.cause3"),
    },
    {
      system: "mac",
      symptom: t(locale, "ai.knownIssues.bugs.symptom4"),
      fix: t(locale, "ai.knownIssues.bugs.fix4", {
        link1: "[" + t(locale, "ai.knownIssues.bugs.fix4Link1") + "](/ai)",
      }),
      cause: t(locale, "ai.knownIssues.bugs.cause4"),
    },
    {
      system: "windows",
      symptom: t(locale, "ai.knownIssues.bugs.symptom5"),
      fix: t(locale, "ai.knownIssues.bugs.fix5"),
      cause: t(locale, "ai.knownIssues.bugs.cause5"),
    },
    {
      system: "linux",
      symptom: t(locale, "ai.knownIssues.bugs.symptom6", {
        code1: "`.tar.gz`",
      }),
      fix: t(locale, "ai.knownIssues.bugs.fix6", {
        code1: "`.tar.gz`",
        screen2: "**Another distribution**",
        link3:
          "[" + t(locale, "ai.knownIssues.bugs.fix6Link3") + "](/ai/guide)",
      }),
      cause: t(locale, "ai.knownIssues.bugs.cause6", { code1: "`.deb`" }),
    },
    {
      system: "linux",
      symptom: t(locale, "ai.knownIssues.bugs.symptom7", { code1: "`.deb`" }),
      fix: t(locale, "ai.knownIssues.bugs.fix7", {
        code1: "`6529-ai-cuda`",
        link2: "[" + t(locale, "ai.knownIssues.bugs.fix4Link1") + "](/ai)",
        code3: "`6529-ai`",
      }),
      cause: t(locale, "ai.knownIssues.bugs.cause7", { code1: "`.deb`" }),
    },
  ];
}
export const AI_KNOWN_BUGS = getAiKnownBugs(DEFAULT_LOCALE);

/** The release that fixed the bugs below, and what it fixed. */
export const AI_FIXED_IN = "0.1.0-rc.3";

export function getAiFixedBugs(locale: MessageLocale): readonly string[] {
  return [
    t(locale, "ai.knownIssues.fixed.fixed1"),
    t(locale, "ai.knownIssues.fixed.fixed2", { screen1: "**Restarting**" }),
    t(locale, "ai.knownIssues.fixed.fixed3"),
    t(locale, "ai.knownIssues.fixed.fixed4"),
  ];
}
export const AI_FIXED_BUGS = getAiFixedBugs(DEFAULT_LOCALE);

export type AiKnownIssue = {
  /** The issue, in a line. */
  readonly issue: string;
  /** What to do about it, when there is something. */
  readonly workaround?: string | undefined;
  /** Commands or paths for the workaround, each with a copy button. */
  readonly code?: readonly AiCode[] | undefined;
};

export type AiKnownIssueGroup = {
  readonly key: AiSystemKey;
  readonly title: string;
  readonly issues: readonly AiKnownIssue[];
};

/** What hasn't been tested yet, by system. */
export function getAiKnownIssues(
  locale: MessageLocale
): readonly AiKnownIssueGroup[] {
  return [
    {
      key: "mac",
      title: "Mac",
      issues: [
        { issue: t(locale, "ai.knownIssues.mac.issue1") },
        {
          issue: t(locale, "ai.knownIssues.mac.issue2"),
        },
        {
          issue: t(locale, "ai.knownIssues.mac.issue3"),
          workaround: t(locale, "ai.knownIssues.mac.workaround1"),
          code: [
            {
              label: "Terminal",
              code: '"/Applications/6529 AI.app/Contents/MacOS/6529-ai-app" alone',
            },
          ],
        },
      ],
    },
    {
      key: "windows",
      title: "Windows",
      issues: [
        { issue: t(locale, "ai.knownIssues.windows.issue1") },
        {
          issue: t(locale, "ai.knownIssues.windows.issue2"),
          workaround: t(locale, "ai.knownIssues.windows.workaround1", {
            screen1: "**On the CPU only**",
          }),
          code: [
            {
              label: t(locale, "ai.knownIssues.windows.label1"),
              code: String.raw`C:\Program Files\6529 AI\6529-ai.toml`,
            },
          ],
        },
        {
          issue: t(locale, "ai.knownIssues.windows.issue3"),
        },
      ],
    },
    {
      key: "linux",
      title: "Linux",
      issues: [
        {
          issue: t(locale, "ai.knownIssues.linux.issue1"),
          workaround: t(locale, "ai.knownIssues.linux.workaround1", {
            code1: "`.tar.gz`",
          }),
        },
        {
          issue: t(locale, "ai.knownIssues.linux.issue2"),
        },
        {
          issue: t(locale, "ai.knownIssues.linux.issue3"),
        },
      ],
    },
    {
      key: "everywhere",
      title: t(locale, "ai.knownIssues.everywhere.title1"),
      issues: [
        {
          issue: t(locale, "ai.knownIssues.everywhere.issue1", {
            code1: "127.0.0.1",
          }),
        },
        {
          issue: t(locale, "ai.knownIssues.everywhere.issue2", {
            screen1: "**Record**",
          }),
        },
        {
          issue: t(locale, "ai.knownIssues.everywhere.issue3", {
            screen1: "**Models from other companies**",
          }),
        },
        {
          issue: t(locale, "ai.knownIssues.everywhere.issue4"),
        },
        {
          issue: t(locale, "ai.knownIssues.everywhere.issue5"),
          workaround: t(locale, "ai.knownIssues.everywhere.workaround1"),
          code: [
            {
              label: t(locale, "ai.knownIssues.everywhere.label1"),
              code: "~/Library/Logs/6529-ai.log",
            },
            {
              label: t(locale, "ai.knownIssues.everywhere.label2"),
              code: String.raw`%LOCALAPPDATA%\6529-ai\logs\6529-ai.log`,
            },
            {
              label: t(locale, "ai.knownIssues.everywhere.label3"),
              code: "journalctl -u 6529-ai",
            },
          ],
        },
      ],
    },
  ];
}
export const AI_KNOWN_ISSUES = getAiKnownIssues(DEFAULT_LOCALE);
