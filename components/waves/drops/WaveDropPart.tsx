"use client";

import React, { memo, useEffect, useRef } from "react";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import type { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import type { ApiMentionedWave } from "@/generated/models/ApiMentionedWave";
import WaveDropPartDrop from "./WaveDropPartDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { ImageScale } from "@/helpers/image.helpers";
import type { DropContentPresentation } from "./dropContentPresentation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useLongPressClickSuppression from "@/hooks/useLongPressClickSuppression";
import { getMessageLocale, t } from "@/i18n/messages";
import { isDropCardSurfaceClick } from "./isDropCardSurfaceClick";

interface WaveDropPartProps {
  readonly drop: ExtendedDrop;
  readonly activePartIndex: number;
  readonly setActivePartIndex: (index: number) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
  readonly onQuoteClick: (drop: ApiDrop) => void;
  readonly onLongPress: () => void;
  readonly setLongPressTriggered: (triggered: boolean) => void;
  readonly isEditing?: boolean | undefined;
  readonly isSaving?: boolean | undefined;
  readonly onSave?:
    | ((
        newContent: string,
        mentions?: ApiDropMentionedUser[],
        mentionedGroups?: ApiDropGroupMention[],
        mentionedWaves?: ApiMentionedWave[]
      ) => void)
    | undefined;
  readonly onCancel?: (() => void) | undefined;
  readonly isCompetitionDrop?: boolean | undefined;
  readonly mediaImageScale?: ImageScale | undefined;
  readonly mediaContainerHeightClassName?: string | undefined;
  readonly fullWidthMedia?: boolean | undefined;
  readonly fullWidthLinkPreviews?: boolean | undefined;
  readonly hasTouch?: boolean | undefined;
  readonly onLinkCardActionsActiveChange?:
    | ((href: string, active: boolean) => void)
    | undefined;
  readonly contentPresentation?: DropContentPresentation | undefined;
  readonly proposalCardTextFooter?: React.ReactNode;
  readonly embedPath?: readonly string[] | undefined;
  readonly quotePath?: readonly string[] | undefined;
  readonly embedDepth?: number | undefined;
  readonly maxEmbedDepth?: number | undefined;
}

const LONG_PRESS_DURATION = 500; // milliseconds
const MOVE_THRESHOLD = 10; // pixels

const WaveDropPart: React.FC<WaveDropPartProps> = memo(
  ({
    drop,
    activePartIndex,
    setActivePartIndex,
    onDropContentClick,
    onQuoteClick,
    onLongPress,
    setLongPressTriggered,
    isEditing = false,
    isSaving = false,
    onSave,
    onCancel,
    isCompetitionDrop = false,
    mediaImageScale = ImageScale.AUTOx450,
    mediaContainerHeightClassName,
    fullWidthMedia = false,
    fullWidthLinkPreviews = false,
    hasTouch = false,
    onLinkCardActionsActiveChange,
    contentPresentation = "default",
    proposalCardTextFooter,
    embedPath,
    quotePath,
    embedDepth,
    maxEmbedDepth,
  }) => {
    const activePart = drop.parts[activePartIndex];

    const isStorm = drop.parts.length > 1;
    const havePreviousPart = activePartIndex > 0;
    const haveNextPart = activePartIndex < drop.parts.length - 1;

    const isTemporaryDrop = drop.id.startsWith("temp-");
    const isInteractive =
      !isTemporaryDrop && !isEditing && !!onDropContentClick;
    const hasProposalCardTextFooter =
      contentPresentation === "proposalCard" &&
      !isEditing &&
      proposalCardTextFooter !== null &&
      proposalCardTextFooter !== undefined;
    // A proposal's inline action already owns keyboard activation.
    const isContentButton = isInteractive && !hasProposalCardTextFooter;
    const contentId = React.useId();
    const locale = useBrowserLocale();

    const longPressTimeout = useRef<NodeJS.Timeout | null>(null);
    const touchStartX = useRef(0);
    const touchStartY = useRef(0);
    const {
      markNextClickForSuppression,
      releaseSuppressionAfterTouchEnd,
      clearSuppression,
      handleClickCapture,
    } = useLongPressClickSuppression();

    useEffect(() => {
      if (hasTouch && !isEditing) {
        return;
      }

      if (longPressTimeout.current) {
        clearTimeout(longPressTimeout.current);
        longPressTimeout.current = null;
      }
      setLongPressTriggered(false);
      clearSuppression();
    }, [hasTouch, isEditing, clearSuppression, setLongPressTriggered]);

    useEffect(() => {
      return () => {
        if (longPressTimeout.current) {
          clearTimeout(longPressTimeout.current);
          longPressTimeout.current = null;
        }
      };
    }, []);

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
      if (isTemporaryDrop || !hasTouch || isEditing) return;

      touchStartX.current = e.touches[0]!.clientX;
      touchStartY.current = e.touches[0]!.clientY;

      longPressTimeout.current = setTimeout(() => {
        markNextClickForSuppression();
        setLongPressTriggered(true);
        onLongPress();
      }, LONG_PRESS_DURATION);
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
      if (!hasTouch) return;
      const touchX = e.touches[0]!.clientX;
      const touchY = e.touches[0]!.clientY;

      const deltaX = Math.abs(touchX - touchStartX.current);
      const deltaY = Math.abs(touchY - touchStartY.current);

      if (
        (deltaX > MOVE_THRESHOLD || deltaY > MOVE_THRESHOLD) &&
        longPressTimeout.current
      ) {
        clearTimeout(longPressTimeout.current);
        longPressTimeout.current = null;
      }
    };

    const handleTouchEnd = () => {
      if (longPressTimeout.current) {
        clearTimeout(longPressTimeout.current);
        longPressTimeout.current = null;
      }
      releaseSuppressionAfterTouchEnd();
      setLongPressTriggered(false);
    };

    const handleClick = (
      event:
        | React.MouseEvent<HTMLElement>
        | React.KeyboardEvent<HTMLButtonElement>
    ) => {
      const selection = globalThis.getSelection?.() ?? null;
      if (selection?.toString()) {
        return;
      }
      if (isTemporaryDrop || isEditing || !onDropContentClick) return;

      event.stopPropagation();
      onDropContentClick(drop);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (
        !isInteractive ||
        event.target !== event.currentTarget ||
        event.defaultPrevented
      )
        return;
      const isActivationKey =
        event.key === "Enter" || event.key === " " || event.key === "Space";

      if (!isActivationKey) {
        return;
      }

      event.preventDefault();
      handleClick(event);
    };

    if (!activePart) {
      return null;
    }

    return (
      <div
        onClickCapture={handleClickCapture}
        onClick={(event) => {
          if (isDropCardSurfaceClick(event)) handleClick(event);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`touch-select-none tw-relative tw-no-underline ${
          isInteractive ? "tw-cursor-pointer" : "tw-cursor-default"
        }`}
        role={
          isInteractive || hasProposalCardTextFooter
            ? "presentation"
            : undefined
        }
        data-horizontal-swipe-content={isContentButton ? "true" : undefined}
      >
        {/* Leave hit testing to the surface so links, selection and gestures work. */}
        {isContentButton && (
          <button
            type="button"
            lang={getMessageLocale(locale, "waves.leaderboard.grid.openNamed")}
            aria-label={t(locale, "waves.leaderboard.grid.openNamed", {
              title: t(locale, "waves.publicDrop.title", {
                number: drop.serial_no,
              }),
            })}
            aria-describedby={contentId}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            className="tw-pointer-events-none tw-absolute tw-inset-0 tw-z-10 tw-m-0 tw-h-full tw-w-full tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          />
        )}
        <div
          id={isContentButton ? contentId : undefined}
          className="tw-relative tw-overflow-hidden"
        >
          <WaveDropPartDrop
            drop={drop}
            activePart={activePart}
            havePreviousPart={havePreviousPart}
            haveNextPart={haveNextPart}
            isStorm={isStorm}
            activePartIndex={activePartIndex}
            setActivePartIndex={setActivePartIndex}
            onQuoteClick={onQuoteClick}
            isEditing={isEditing}
            isSaving={isSaving}
            onSave={onSave}
            onCancel={onCancel}
            isCompetitionDrop={isCompetitionDrop}
            mediaImageScale={mediaImageScale}
            mediaContainerHeightClassName={mediaContainerHeightClassName}
            fullWidthMedia={fullWidthMedia}
            fullWidthLinkPreviews={fullWidthLinkPreviews}
            onLinkCardActionsActiveChange={onLinkCardActionsActiveChange}
            contentPresentation={contentPresentation}
            proposalCardTextFooter={proposalCardTextFooter}
            embedPath={embedPath}
            quotePath={quotePath}
            embedDepth={embedDepth}
            maxEmbedDepth={maxEmbedDepth}
          />
        </div>
      </div>
    );
  }
);

WaveDropPart.displayName = "WaveDropPart";

export default WaveDropPart;
