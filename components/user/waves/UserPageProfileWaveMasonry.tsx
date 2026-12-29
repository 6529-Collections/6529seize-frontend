"use client";

import { useAuth } from "@/components/auth/Auth";
import { CompactMenu, type CompactMenuItem } from "@/components/compact-menu";
import CompactMenuMobileBottomSheet from "@/components/compact-menu/CompactMenuMobileBottomSheet";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import { Spinner } from "@/components/dotLoader/DotLoader";
import CommonIntersectionElement from "@/components/utils/CommonIntersectionElement";
import CommonConfirmationModal from "@/components/utils/modal/CommonConfirmationModal";
import { ApiDropType } from "@/generated/models/ApiDropType";
import CurationDropFooter from "@/components/waves/drops/CurationDropFooter";
import Drop, { DropLocation } from "@/components/waves/drops/Drop";
import DropMinimalIdentityRow from "@/components/waves/drops/DropMinimalIdentityRow";
import WaveDropContent from "@/components/waves/drops/WaveDropContent";
import WaveDropAuthorPfp from "@/components/waves/drops/WaveDropAuthorPfp";
import WaveDropMetadata from "@/components/waves/drops/WaveDropMetadata";
import WaveDropReply from "@/components/waves/drops/WaveDropReply";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { ImageScale } from "@/helpers/image.helpers";
import { areSameProfileIdentity } from "@/helpers/ProfileHelpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useCurationManagementPermission } from "@/hooks/useCurationManagementPermission";
import { useCurationPermissionProbe } from "@/hooks/useCurationPermissionProbe";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDropCurationMembershipMutation } from "@/hooks/drops/useDropCurationMembershipMutation";
import { useNavigateToDropWave } from "@/hooks/useNavigateToDropWave";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import {
  ChatBubbleOvalLeftIcon,
  EllipsisVerticalIcon,
  MinusCircleIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import {
  MasonryScroller,
  useContainerPosition,
  useResizeObserver,
  useScrollToIndex,
} from "masonic";
import { useWindowSize } from "react-use";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CurationOrganizeCard from "@/components/brain/my-stream/curations/CurationOrganizeCard";
import { useCurationOrganize } from "@/components/brain/my-stream/curations/CurationOrganize";
import type { CurationOrder } from "@/hooks/useCurationOrder";
import { useCurationMasonryPositioner } from "@/hooks/useCurationMasonryPositioner";
import { useCurationOrderReveal } from "@/hooks/useCurationOrderReveal";
import { useCurationPagination } from "@/hooks/useCurationPagination";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";
import { useWavesMovePhase } from "@/hooks/useWavesMovePhase";
import { isWavesWritePausedPhase } from "@/lib/waves-move/schedule";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import { editPostRefusal } from "@/components/brain/my-stream/editPostRequest";

interface UserPageProfileWaveMasonryProps {
  readonly order: CurationOrder;
  readonly curationId: string;
  readonly containerWidth: number;
  readonly drops: readonly ExtendedDrop[];
  readonly fetchNextPage: () => Promise<void>;
  readonly hasNextPage: boolean | undefined;
  readonly isFetchingNextPage: boolean;
  readonly showIdentity?: boolean | undefined;
  readonly profileIdentity?: ProfileIdentitySummary | undefined;
}

const noop = () => {};
const CURATION_CARD_CLASS_NAME =
  "tw-group tw-relative tw-isolate tw-rounded-xl";
const CURATION_CARD_HOVER_FRAME_CLASS_NAME =
  "tw-pointer-events-none tw-absolute tw-inset-0 tw-z-10 tw-rounded-xl tw-border tw-border-solid tw-border-transparent tw-transition-colors tw-duration-200 tw-ease-out desktop-hover:group-hover:tw-border-white/10 motion-reduce:tw-transition-none";
const CURATION_ACTION_TRIGGER_CLASS_NAME =
  "tw-flex tw-size-8 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-iron-400 tw-transition-colors tw-duration-200 tw-ease-out desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50";

export type ProfileIdentitySummary = {
  readonly id?: string | null | undefined;
  readonly handle?: string | null | undefined;
  readonly primary_address?: string | null | undefined;
};

type ProfileMasonryIdentityMode = "default" | "minimal" | "hidden";

type ProfileMasonryCardLayout = {
  readonly contentWrapperClassName: string;
  readonly identityMode: ProfileMasonryIdentityMode;
  readonly shouldUseInlineMinimalLayout: boolean;
  readonly showMinimalIdentityRow: boolean;
  readonly usesDefaultDropRenderer: boolean;
};

type ProfileMasonryItem = {
  readonly position: number;
  readonly drop: ExtendedDrop;
  readonly curationId: string;
  readonly canManageActiveCuration: boolean;
  readonly showIdentity: boolean;
  readonly profileIdentity: ProfileIdentitySummary | undefined;
};

const getProfileMasonryCardLayout = ({
  activePart,
  drop,
  profileIdentity,
  replyTo,
  showIdentity,
}: {
  readonly activePart: ExtendedDrop["parts"][number] | undefined;
  readonly drop: ExtendedDrop;
  readonly profileIdentity: ProfileIdentitySummary | undefined;
  readonly replyTo: ExtendedDrop["reply_to"];
  readonly showIdentity: boolean;
}): ProfileMasonryCardLayout => {
  const isOwnProfileDrop = areSameProfileIdentity({
    left: drop.author,
    right: profileIdentity,
  });
  let identityMode: ProfileMasonryIdentityMode = "default";
  if (!showIdentity) {
    identityMode = isOwnProfileDrop ? "hidden" : "minimal";
  }
  const hasContentPadding =
    Boolean(replyTo) ||
    Boolean(activePart?.content?.trim()) ||
    Boolean(activePart?.quoted_drop?.drop_id) ||
    (activePart?.media.length ?? 0) === 0;
  const showMinimalIdentityRow = identityMode === "minimal";
  const shouldUseInlineMinimalLayout =
    showMinimalIdentityRow &&
    Boolean(activePart?.content?.trim()) &&
    !replyTo &&
    !activePart?.quoted_drop?.drop_id &&
    (activePart?.media.length ?? 0) === 0;
  let contentWrapperClassName = "tw-pt-2 tw-pb-2";
  if (hasContentPadding) {
    const topPaddingClass = showMinimalIdentityRow ? "tw-pt-2" : "tw-pt-4";
    contentWrapperClassName = `tw-px-4 ${topPaddingClass} tw-pb-4`;
  } else if (showMinimalIdentityRow) {
    contentWrapperClassName = "tw-pt-1 tw-pb-2";
  }

  return {
    contentWrapperClassName,
    identityMode,
    shouldUseInlineMinimalLayout,
    showMinimalIdentityRow,
    usesDefaultDropRenderer:
      showIdentity || drop.drop_type !== ApiDropType.Chat,
  };
};

export function useProfileMasonryContainerWidth() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const containerRef = useCallback((node: HTMLDivElement | null) => {
    setContainer(node);
    setContainerWidth((currentWidth) => {
      const nextWidth = node?.offsetWidth ?? 0;
      return currentWidth === nextWidth ? currentWidth : nextWidth;
    });
  }, []);

  useEffect(() => {
    if (!container) {
      return;
    }

    const updateWidth = () => {
      const nextWidth = container.offsetWidth;
      setContainerWidth((currentWidth) =>
        currentWidth === nextWidth ? currentWidth : nextWidth
      );
    };

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => {
        window.removeEventListener("resize", updateWidth);
      };
    }

    const observer = new ResizeObserver(() => {
      updateWidth();
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [container]);

  return { containerRef, containerWidth };
}

function CurationMasonryActions({
  drop,
  curationId,
}: {
  readonly drop: ExtendedDrop;
  readonly curationId: string;
}) {
  const { connectedProfile, activeProfileProxy } = useAuth();
  const locale = useBrowserLocale();
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const navigateToDropWave = useNavigateToDropWave();
  const { updateMembershipAsync, isPending } =
    useDropCurationMembershipMutation({
      dropId: drop.id,
      waveId: drop.wave.id,
    });
  // The menu offers "Edit post" only where the link opens the editor: the
  // author's own chat post and, while its own wave moves to the 6529
  // Network, not one with a poll.
  const movePhase = useWavesMovePhase();
  const canEdit =
    editPostRefusal({
      post: drop,
      waveId: drop.wave.id,
      isProxy: !!activeProfileProxy,
      connectedProfile,
      pollEditsPaused:
        isWavesWritePausedPhase(movePhase) &&
        waveMoveSignal(drop.wave) === true,
    }) === null;
  const menuItems: CompactMenuItem[] = [
    {
      id: "open",
      icon: isMobileLayoutViewport ? (
        <ChatBubbleOvalLeftIcon aria-hidden="true" className="tw-size-5" />
      ) : undefined,
      label: t(locale, "profileCuration.actions.openOriginal"),
      onSelect: () => navigateToDropWave(drop),
    },
    ...(canEdit
      ? [
          {
            id: "edit",
            icon: isMobileLayoutViewport ? (
              <PencilSquareIcon aria-hidden="true" className="tw-size-5" />
            ) : undefined,
            label: t(locale, "profileCuration.actions.editPost"),
            onSelect: () => navigateToDropWave(drop, { edit: true }),
          },
        ]
      : []),
    {
      id: "remove",
      separatorBefore: true,
      icon: isMobileLayoutViewport ? (
        <MinusCircleIcon aria-hidden="true" className="tw-size-5" />
      ) : undefined,
      iconClassName: "tw-size-5 tw-flex-none tw-text-red",
      label: t(locale, "profileCuration.actions.remove"),
      onSelect: () => setIsRemoveOpen(true),
      className: "tw-text-red desktop-hover:hover:tw-text-red",
    },
  ];
  const menuLabel = t(locale, "profileCuration.actions.menuAria");
  const triggerContent = isPending ? (
    <Spinner dimension={10} />
  ) : (
    <EllipsisVerticalIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out" />
  );

  return (
    <>
      <div
        data-curation-card-actions
        className="tw-absolute tw-right-4 tw-top-3 tw-z-[1000]"
      >
        {isMobileLayoutViewport ? (
          <CompactMenuMobileBottomSheet
            title={menuLabel}
            ariaLabel={menuLabel}
            items={menuItems}
            trigger={triggerContent}
            triggerClassName={CURATION_ACTION_TRIGGER_CLASS_NAME}
            disabled={isPending}
          />
        ) : (
          <CompactMenu
            aria-label={menuLabel}
            items={menuItems}
            disabled={isPending}
            triggerClassName={CURATION_ACTION_TRIGGER_CLASS_NAME}
            unstyledTrigger
            trigger={triggerContent}
            menuWidthClassName="tw-w-52"
          />
        )}
      </div>
      <CommonConfirmationModal
        isOpen={isRemoveOpen}
        onClose={() => setIsRemoveOpen(false)}
        onConfirm={() => {
          void (async () => {
            try {
              await updateMembershipAsync(curationId, "remove");
              setIsRemoveOpen(false);
            } catch {
              // The mutation hook keeps the dialog open and reports the error.
            }
          })();
        }}
        title={t(locale, "profileCuration.actions.removeTitle")}
        message={t(locale, "profileCuration.actions.removeMessage")}
        confirmText={t(locale, "profileCuration.actions.removeConfirm")}
        isConfirming={isPending}
      />
    </>
  );
}

function UserPageProfileWaveMasonryCard({
  drop,
  curationId,
  canManageActiveCuration,
  showIdentity,
  profileIdentity,
}: {
  readonly drop: ExtendedDrop;
  readonly curationId: string;
  readonly canManageActiveCuration: boolean;
  readonly showIdentity: boolean;
  readonly profileIdentity: ProfileIdentitySummary | undefined;
}) {
  const [activePartIndex, setActivePartIndex] = useState(0);
  const replyTo = drop.reply_to;
  const activePart = drop.parts[activePartIndex] ?? drop.parts[0];
  const navigateToDropWave = useNavigateToDropWave();
  const layout = getProfileMasonryCardLayout({
    activePart,
    drop,
    profileIdentity,
    replyTo,
    showIdentity,
  });

  const actions = canManageActiveCuration ? (
    <CurationMasonryActions drop={drop} curationId={curationId} />
  ) : null;
  // The drop's own wave scopes the move's pause and lines inside it.
  const dropContent = (
    <WavesMoveScope wave={drop.wave} waveId={drop.wave.id} dropId={drop.id}>
      <WaveDropContent
        drop={drop}
        activePartIndex={activePartIndex}
        setActivePartIndex={setActivePartIndex}
        onQuoteClick={navigateToDropWave}
        onLongPress={() => {}}
        setLongPressTriggered={(_triggered: boolean) => {}}
        onDropContentClick={navigateToDropWave}
        mediaImageScale={ImageScale.AUTOx1080}
        fullWidthMedia={true}
      />
    </WavesMoveScope>
  );

  if (layout.usesDefaultDropRenderer) {
    return (
      <article className={CURATION_CARD_CLASS_NAME}>
        {actions}

        <Drop
          drop={drop}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={false}
          location={DropLocation.MY_STREAM}
          dropViewDropId={null}
          onReply={noop}
          onReplyClick={noop}
          onQuoteClick={navigateToDropWave}
          onDropContentClick={navigateToDropWave}
          footer={<CurationDropFooter drop={drop} />}
          identityMode={layout.identityMode}
          timestampLayout="stacked"
          showInteractions={false}
        />
        <div
          aria-hidden="true"
          className={CURATION_CARD_HOVER_FRAME_CLASS_NAME}
        />
      </article>
    );
  }

  return (
    <ContentModerationDropGate drop={drop} compact>
      <article className={CURATION_CARD_CLASS_NAME}>
        {actions}

        <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950">
          {layout.shouldUseInlineMinimalLayout ? (
            <div className="tw-flex tw-items-start tw-gap-x-3 tw-px-4 tw-pb-4 tw-pt-4">
              <WaveDropAuthorPfp drop={drop} />
              <div className="tw-min-w-0 tw-flex-1">
                <DropMinimalIdentityRow drop={drop} timestampLayout="stacked" />
                <div className="tw-mt-2">{dropContent}</div>
                {drop.metadata.length > 0 && (
                  <WaveDropMetadata metadata={drop.metadata} />
                )}
                <CurationDropFooter drop={drop} className="tw-mt-3" />
              </div>
            </div>
          ) : (
            <>
              {layout.showMinimalIdentityRow && (
                <div className="tw-flex tw-items-start tw-gap-x-3 tw-px-4 tw-pt-4">
                  <WaveDropAuthorPfp drop={drop} />
                  <div className="tw-min-w-0 tw-flex-1">
                    <DropMinimalIdentityRow
                      drop={drop}
                      timestampLayout="stacked"
                    />
                  </div>
                </div>
              )}

              <div className={layout.contentWrapperClassName}>
                {replyTo && (
                  <div className="tw-mb-3">
                    <WaveDropReply
                      dropId={replyTo.drop_id}
                      dropPartId={replyTo.drop_part_id}
                      maybeDrop={
                        replyTo.drop
                          ? { ...replyTo.drop, wave: drop.wave }
                          : null
                      }
                      onReplyClick={(_serialNo: number) => {}}
                    />
                  </div>
                )}

                {dropContent}
              </div>

              {drop.metadata.length > 0 && (
                <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-px-4 tw-pb-4">
                  <WaveDropMetadata metadata={drop.metadata} />
                </div>
              )}
              <CurationDropFooter
                drop={drop}
                className="tw-px-4 tw-pb-4 tw-pt-2"
              />
            </>
          )}
        </div>
        <div
          aria-hidden="true"
          className={CURATION_CARD_HOVER_FRAME_CLASS_NAME}
        />
      </article>
    </ContentModerationDropGate>
  );
}

const MemoizedUserPageProfileWaveMasonryCard = memo(
  UserPageProfileWaveMasonryCard
);

function UserPageProfileWaveMasonryRenderItem({
  data,
}: {
  readonly data: ProfileMasonryItem;
}) {
  return (
    <CurationOrganizeCard id={data.drop.id} position={data.position}>
      <MemoizedUserPageProfileWaveMasonryCard
        drop={data.drop}
        curationId={data.curationId}
        canManageActiveCuration={data.canManageActiveCuration}
        showIdentity={data.showIdentity}
        profileIdentity={data.profileIdentity}
      />
    </CurationOrganizeCard>
  );
}

export default function UserPageProfileWaveMasonry({
  order,
  curationId,
  containerWidth,
  drops,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  showIdentity = false,
  profileIdentity,
}: UserPageProfileWaveMasonryProps) {
  const { enabled, selectedId } = useCurationOrganize();
  const container = useRef<HTMLDivElement | null>(null);
  const { height } = useWindowSize({ initialWidth: 0, initialHeight: 900 });
  const { offset, width } = useContainerPosition(container, [
    containerWidth,
    height,
    enabled,
    selectedId,
    order.error,
    order.isSaving,
    order.saved,
    order.hasPreviousPage,
  ]);
  const ids = useMemo(() => drops.map((drop) => drop.id), [drops]);
  const positioner = useCurationMasonryPositioner(
    ids,
    width || Math.max(1, containerWidth - 8)
  );
  const resizeObserver = useResizeObserver(positioner);
  const scrollToIndex = useScrollToIndex(positioner, {
    height,
    offset,
    align: "center",
  });
  useCurationOrderReveal(order, container, scrollToIndex);
  const permissionProbeDropId = useCurationPermissionProbe(
    curationId,
    drops,
    order.isPlaceholderData
  );
  const canManageActiveCuration = useCurationManagementPermission({
    curationId,
    probeDropId: permissionProbeDropId,
  });
  const masonryItems = useMemo(
    () =>
      drops.map((drop, index) => ({
        position: order.startIndex + index + 1,
        drop,
        curationId,
        canManageActiveCuration,
        showIdentity,
        profileIdentity,
      })),
    [
      canManageActiveCuration,
      curationId,
      drops,
      profileIdentity,
      showIdentity,
      order.startIndex,
    ]
  );

  const pagination = useCurationPagination({
    fetchNextPage,
    hasNextPage,
    isFetching: order.isFetching,
    isError: order.isError,
  });

  return (
    <div className="tw-px-1 tw-pb-2">
      <MasonryScroller
        containerRef={container}
        positioner={positioner}
        resizeObserver={resizeObserver}
        offset={offset}
        height={height}
        items={masonryItems}
        render={UserPageProfileWaveMasonryRenderItem}
        itemKey={(item) => item.drop.id}
        itemHeightEstimate={420}
        overscanBy={2}
      />

      {((hasNextPage ?? false) || isFetchingNextPage) && (
        <div className="tw-flex tw-justify-center tw-py-6">
          {isFetchingNextPage && (
            <CircleLoader size={CircleLoaderSize.MEDIUM} />
          )}
          <CommonIntersectionElement
            key={pagination.sentinelKey}
            onIntersection={pagination.onIntersection}
          />
        </div>
      )}
    </div>
  );
}
