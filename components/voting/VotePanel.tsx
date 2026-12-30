"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  hasSavedVote,
  VoteEditorAction,
  type ViewerVote,
} from "./VoteEditorAction";
import clsx from "clsx";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { SingleWaveDropVoteMode } from "@/components/waves/drop/SingleWaveDropVote.types";
import type { VoteControlVariant } from "./VoteControl.styles";

interface VotePanelProps {
  readonly children: ReactNode;
  readonly mode: SingleWaveDropVoteMode;
  readonly modeControl?: ReactNode;
  readonly variant?: VoteControlVariant | undefined;
  readonly hidden?: boolean | undefined;
  readonly inlineVote?: ViewerVote | undefined;
}

export function VotePanel({
  children,
  mode,
  modeControl,
  variant = "default",
  hidden,
  inlineVote,
}: VotePanelProps) {
  const locale = useBrowserLocale();
  const mini = variant === "compact";
  const panel = useRef<HTMLDivElement>(null);
  const content = (
    <>
      <div
        data-vote-panel-header
        className={clsx(
          "tw-flex tw-min-h-[30px] tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-gap-y-2",
          mini && "tw-mb-2"
        )}
      >
        <span
          className={clsx(
            "tw-font-medium tw-text-iron-400",
            mini ? "tw-text-xs" : "tw-text-sm"
          )}
        >
          {t(locale, "competitions.voteValue")}
        </span>
        {modeControl}
      </div>
      {children}
    </>
  );
  return (
    <div
      ref={panel}
      role="group"
      aria-label={t(locale, "waves.vote.controlsLegend")}
      hidden={hidden}
      data-vote-mode={mode}
      className={clsx(
        "is-vote-panel tw-group/inline-vote tw-min-w-0 tw-@container/vote [&[hidden]]:tw-hidden",
        mini
          ? "is-mini tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-3"
          : "tw-space-y-4"
      )}
    >
      {mini && inlineVote ? (
        <InlineVoteEditor
          vote={inlineVote}
          onOpen={() => {
            requestAnimationFrame(() =>
              panel.current
                ?.querySelector<HTMLInputElement>(
                  "[data-vote-input-area] input"
                )
                ?.focus({ preventScroll: true })
            );
          }}
        >
          {content}
        </InlineVoteEditor>
      ) : (
        content
      )}
    </div>
  );
}

// Only collapse a saved vote when the card first loads. Keep the editor mounted
// while saving so the draft, keyboard focus and confirmation stay in place.
function InlineVoteEditor({
  vote,
  onOpen,
  children,
}: {
  readonly vote: ViewerVote;
  readonly onOpen: () => void;
  readonly children: ReactNode;
}) {
  const saved = hasSavedVote(vote);
  const [open, setOpen] = useState(!saved);
  if (open) return children;
  if (!saved) {
    // A reset elsewhere opens this editor just like clicking Edit vote.
    setOpen(true);
    return children;
  }
  return (
    <VoteEditorAction
      vote={vote}
      onClick={() => {
        setOpen(true);
        onOpen();
      }}
    />
  );
}
