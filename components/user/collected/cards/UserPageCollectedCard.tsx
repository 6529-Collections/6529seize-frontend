import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import type { CollectedCard } from "@/entities/IProfile";
import { CollectedCollectionType } from "@/entities/IProfile";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/transfer";
import { t as translate, tRich } from "@/i18n/messages";
import { buildCollectedCardHref } from "@/helpers/profile-collected-navigation";
import { ContractType } from "@/types/enums";
import {
  faCheck,
  faMinusCircle,
  faPlus,
  faPlusCircle,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Tooltip } from "react-tooltip";
import { COLLECTED_COLLECTIONS_META } from "../filters/user-page-collected-filters.helpers";

export default function UserPageCollectedCard({
  card,
  contractType,
  showDataRow,
  mediaBadge,
  variant = "collected",
  interactiveMode = "link",
  selected = false,
  onToggle,
  onIncQty,
  onDecQty,
  copiesMax,
  qtySelected = 0,
  isTransferLoading = false,
  showZeroSeizedCount = false,
  locale = DEFAULT_LOCALE,
  returnTo,
}: {
  readonly card: CollectedCard;
  readonly contractType: ContractType;
  readonly showDataRow: boolean;
  readonly interactiveMode?: "link" | "select" | undefined;
  readonly selected?: boolean | undefined;
  readonly onToggle: () => void;
  readonly onIncQty: () => void;
  readonly onDecQty: () => void;
  readonly copiesMax: number;
  readonly qtySelected?: number | undefined;
  readonly isTransferLoading?: boolean | undefined;
  readonly showZeroSeizedCount?: boolean | undefined;
  readonly locale?: SupportedLocale | undefined;
  readonly returnTo?: string | null | undefined;
} & (
  | { readonly variant: "artist"; readonly mediaBadge?: ReactNode }
  | { readonly variant?: "collected"; readonly mediaBadge?: never }
)) {
  const collectionMeta = COLLECTED_COLLECTIONS_META[card.collection];
  const tokenPath = `${collectionMeta.cardPath}/${card.token_id}`;
  const path = buildCollectedCardHref({
    tokenPath,
    collection: card.collection,
    tokenId: card.token_id,
    returnTo,
  });
  const tooltipId = useId();
  const titleId = useId();
  const numberId = useId();
  const cardDescription = `${titleId} ${numberId}`;
  const restoreControlFocus = useRef(false);
  const primaryControl = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    if (
      restoreControlFocus.current &&
      document.activeElement === document.body
    ) {
      button.focus({ preventScroll: true });
    }
    restoreControlFocus.current = false;
    return () => {
      restoreControlFocus.current = document.activeElement === button;
    };
  }, []);
  const isArtistCard = variant === "artist";
  const isSelectMode = interactiveMode === "select";
  const canSelect = copiesMax > 0;
  const isSelectModeAndCanSelect = isSelectMode && canSelect;
  const isSelectable = !selected && canSelect;
  const isNotSelectable = !selected && !canSelect;
  const isSelectedAndCanSelect = canSelect && selected;
  const hasBalanceMismatch =
    isSelectMode && copiesMax !== (card.seized_count ?? 0);

  const [isImageLoaded, setIsImageLoaded] = useState(false);
  const handleImageSettled = () => setIsImageLoaded(true);

  const hasSeizedCountValue = card.seized_count !== null;
  const showSeizedCount =
    COLLECTED_COLLECTIONS_META[card.collection].dataRows.seizedCount &&
    (showZeroSeizedCount
      ? hasSeizedCountValue
      : typeof card.seized_count === "number" && card.seized_count > 0);

  const getSeizedCountDisplay = () => {
    const count = isSelectMode ? copiesMax : (card.seized_count ?? 0);
    return count ? formatInteger(locale, count) : "-";
  };

  const getTdhDisplay = () => {
    if (card.collection === CollectedCollectionType.MEMELAB) {
      return translate(locale, "theMemes.detail.art.values.notAvailable");
    } else {
      const tdh = +(card.tdh ?? 0).toFixed(0);
      return tdh ? formatInteger(locale, tdh) : "-";
    }
  };

  const getRankDisplay = () => {
    if (card.collection === CollectedCollectionType.MEMELAB) {
      return translate(locale, "theMemes.detail.art.values.notAvailable");
    } else {
      const hasTdh =
        typeof card.tdh === "number" &&
        Number.isFinite(card.tdh) &&
        card.tdh !== 0;
      const hasRank =
        typeof card.rank === "number" &&
        Number.isFinite(card.rank) &&
        card.rank !== 0;
      return hasTdh && hasRank ? formatInteger(locale, card.rank) : "-";
    }
  };

  const OverlayControls = isSelectMode ? (
    <div
      className={[
        "tw-pointer-events-none tw-absolute tw-inset-0 tw-z-10",
        "tw-flex tw-items-start tw-justify-end",
        "tw-p-2",
      ].join(" ")}
    >
      {isNotSelectable && (
        <div className="tw-pointer-events-auto tw-absolute tw-inset-0 tw-flex tw-items-start tw-justify-center tw-p-2">
          <div className="tw-rounded-md tw-bg-iron-900/95 tw-px-3 tw-py-1.5 tw-text-xs tw-font-medium tw-text-iron-300 tw-opacity-75 tw-ring-1 tw-ring-white/20 tw-transition-opacity tw-duration-200 group-hover:tw-opacity-100">
            {isTransferLoading ? (
              <div className="tw-flex tw-items-center tw-gap-1">
                <span>{translate(locale, "transfer.card.loading")}</span>
                <CircleLoader size={CircleLoaderSize.SMALL} />
              </div>
            ) : (
              translate(locale, "transfer.card.notOwned")
            )}
          </div>
        </div>
      )}
      {isSelectable && (
        <button
          type="button"
          ref={primaryControl}
          aria-label={translate(locale, "transfer.card.selectForTransfer")}
          aria-describedby={cardDescription}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggle();
          }}
          className="tw-pointer-events-auto tw-absolute tw-inset-0 tw-flex tw-cursor-pointer tw-items-start tw-justify-end tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        >
          <span
            title={translate(locale, "transfer.card.select")}
            className="tw-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-900/90 tw-text-white tw-ring-1 tw-ring-white/30 hover:tw-bg-primary-500/75"
          >
            <FontAwesomeIcon icon={faPlus} className="tw-size-5" />
          </span>
        </button>
      )}

      {isSelectedAndCanSelect && (
        <div className="tw-pointer-events-auto tw-flex tw-items-center tw-gap-2">
          {contractType === ContractType.ERC1155 ? (
            <div
              className={[
                "tw-flex tw-items-center tw-justify-center tw-gap-1.5",
                "tw-rounded-full tw-bg-primary-500 tw-p-2 tw-backdrop-blur",
                "tw-mt-[2px] tw-font-medium",
              ].join(" ")}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (qtySelected <= 1) {
                    onDecQty();
                    onToggle();
                  } else {
                    onDecQty();
                  }
                }}
                ref={primaryControl}
                aria-label={translate(locale, "transfer.quantity.decrease")}
                aria-describedby={cardDescription}
                className="tw-flex tw-items-center tw-rounded-full tw-border-none tw-bg-transparent tw-p-0 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300"
              >
                <FontAwesomeIcon icon={faMinusCircle} className="tw-size-5" />
              </button>
              <div className="tw-min-w-[2ch] tw-text-center tw-text-sm tw-tabular-nums tw-text-white">
                {formatInteger(locale, qtySelected)}/
                {formatInteger(locale, copiesMax)}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (qtySelected < copiesMax) onIncQty();
                }}
                disabled={qtySelected >= copiesMax}
                aria-label={translate(locale, "transfer.quantity.increase")}
                aria-describedby={cardDescription}
                className="tw-flex tw-items-center tw-rounded-full tw-border-none tw-bg-transparent tw-p-0 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 disabled:tw-opacity-50"
              >
                <FontAwesomeIcon icon={faPlusCircle} className="tw-size-5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              ref={primaryControl}
              aria-label={translate(locale, "transfer.card.deselect")}
              aria-describedby={cardDescription}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggle();
              }}
              className={[
                "tw-flex tw-items-center tw-justify-center",
                "tw-h-9 tw-w-9 tw-rounded-full tw-bg-primary-500 hover:tw-bg-primary-600",
                "tw-ring-1 tw-ring-white/30 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300",
              ].join(" ")}
            >
              <FontAwesomeIcon icon={faCheck} className="tw-size-5" />
            </button>
          )}
        </div>
      )}
    </div>
  ) : null;

  const isDisabled = isSelectMode && !canSelect;

  const getRingClasses = () => {
    if (selected) {
      return "!tw-border-primary-500 tw-ring-2 tw-ring-primary-500";
    }
    if (isDisabled) {
      return "tw-opacity-60";
    }
    return "";
  };

  const getCursorClasses = () => {
    if (isSelectModeAndCanSelect) {
      return "tw-cursor-pointer";
    }
    if (isDisabled) {
      return "tw-cursor-not-allowed";
    }
    return "";
  };

  const title = (
    <h3
      id={titleId}
      className="tw-m-0 tw-line-clamp-1 tw-text-sm tw-font-semibold tw-leading-snug tw-text-iron-100 tw-transition-colors group-hover:tw-text-white group-data-[typography=collected]/collected-cards:tw-text-[15px] group-data-[typography=collected]/collected-cards:tw-leading-[19.25px]"
    >
      {card.token_name}
    </h3>
  );
  const count = showSeizedCount && (
    <span
      className={
        isArtistCard
          ? "tw-flex tw-items-center tw-gap-0.5 tw-whitespace-nowrap tw-text-[11px] tw-font-medium tw-text-iron-500"
          : "tw-flex tw-shrink-0 tw-items-center tw-gap-0.5 tw-tabular-nums tw-text-iron-300"
      }
    >
      {getSeizedCountDisplay()}x
      {hasBalanceMismatch && (
        <>
          <span
            className="tw-relative tw-z-20 tw-cursor-help tw-text-primary-400"
            data-tooltip-id={tooltipId}
          >
            *
          </span>
          <Tooltip
            id={tooltipId}
            variant="light"
            className="tw-z-[9999] !tw-max-w-[85%] !tw-whitespace-normal !tw-px-2.5 !tw-py-1.5 !tw-text-xs [overflow-wrap:anywhere]"
          >
            {translate(locale, "transfer.card.balanceTooltip")}
          </Tooltip>
        </>
      )}
    </span>
  );
  const caption = isArtistCard ? (
    <div className="tw-flex tw-flex-col tw-gap-0.5 tw-p-3">
      <span className="tw-truncate tw-text-label tw-font-medium tw-uppercase tw-text-iron-500">
        {collectionMeta.label}
      </span>
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-x-2 [&>h3]:tw-min-w-0 [&>h3]:tw-flex-1">
        {mediaBadge}
        {title}
        {count}
      </div>
      <span
        id={numberId}
        className="tw-text-meta tw-font-normal tw-leading-[18px] tw-text-iron-500"
      >
        #{card.token_id}
      </span>
      {showDataRow && (
        <div className="tw-mt-1.5 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2 tw-gap-y-1">
          <div className="tw-flex tw-items-baseline tw-gap-1.5">
            <span className="tw-text-[13px] tw-font-medium tw-leading-[18px] tw-text-iron-100">
              {getTdhDisplay()}
            </span>
            <span className="tw-text-[13px] tw-font-normal tw-text-iron-500">
              {translate(locale, "transfer.card.tdh")}
            </span>
          </div>
          <span className="tw-text-[13px] tw-font-normal tw-leading-[18px] tw-text-iron-500">
            {translate(locale, "transfer.card.rank", {
              rank: getRankDisplay(),
            })}
          </span>
        </div>
      )}
    </div>
  ) : (
    <div className="tw-flex tw-flex-col tw-p-3 tw-@container sm:tw-p-3.5">
      {title}
      <div className="tw-mt-0.5 tw-flex tw-items-center tw-justify-between tw-gap-x-1 tw-text-meta tw-font-normal tw-leading-[18px] tw-tracking-tight @[9.25rem]:tw-gap-x-2 @[9.25rem]:tw-tracking-normal">
        <span className="tw-flex tw-min-w-0 tw-gap-x-1 tw-text-iron-500">
          <span className="tw-truncate">{collectionMeta.label}</span>
          <span id={numberId} className="tw-shrink-0">
            #{card.token_id}
          </span>
        </span>
        {count}
      </div>
      {showDataRow && (
        <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-1 tw-gap-y-1 tw-text-meta tw-font-normal tw-leading-[18px] tw-tracking-tight tw-text-iron-500 @[9.25rem]:tw-gap-x-2 @[9.25rem]:tw-tracking-normal">
          <span>
            <span className="tw-text-iron-300">{getTdhDisplay()}</span>{" "}
            {translate(locale, "transfer.card.tdh")}
          </span>
          <span>
            {tRich(locale, "transfer.card.rank", {
              rank: (
                <span key="rank" className="tw-text-iron-300">
                  {getRankDisplay()}
                </span>
              ),
            })}
          </span>
        </div>
      )}
    </div>
  );

  const CardBody = (
    <div
      className={[
        "tw-group tw-relative",
        "tw-flex tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-shadow-xl tw-transition-all tw-duration-300 hover:tw-border-white/20",
        getRingClasses(),
        getCursorClasses(),
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {OverlayControls}

      {/* Image container */}
      <div
        className={`tw-relative tw-flex tw-aspect-square tw-items-center tw-justify-center tw-overflow-hidden ${isArtistCard ? "tw-bg-iron-950" : "tw-bg-black"}`}
      >
        {!isImageLoaded && (
          <div className="tw-absolute tw-inset-0 tw-animate-pulse tw-bg-iron-800" />
        )}
        <Image
          unoptimized
          src={card.img}
          alt={
            card.token_name ||
            translate(locale, "transfer.card.imageAltFallback")
          }
          width={800}
          height={800}
          sizes="(max-width: 640px) 100vw, 33vw"
          onLoad={handleImageSettled}
          onError={handleImageSettled}
          className={`tw-mx-auto tw-h-auto tw-max-h-full tw-w-auto tw-max-w-full tw-bg-transparent tw-object-contain ${
            !isImageLoaded ? "tw-opacity-0" : "tw-opacity-100"
          } tw-transition-opacity tw-duration-300`}
        />
      </div>

      {caption}
    </div>
  );

  if (isSelectMode) {
    return CardBody;
  }

  return (
    <Link
      data-profile-action="Open artwork"
      href={path}
      className="tw-block tw-rounded-xl tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black"
    >
      {CardBody}
    </Link>
  );
}
