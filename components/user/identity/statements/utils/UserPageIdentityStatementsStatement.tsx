"use client";

import IconButton from "@/components/utils/button/IconButton";

import SocialStatementIcon from "@/components/user/utils/icons/SocialStatementIcon";
import CopyIcon from "@/components/utils/icons/CopyIcon";
import OutsideLinkIcon from "@/components/utils/icons/OutsideLinkIcon";
import type { CicStatement } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-identity-statements";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useId,
} from "react";
import { Tooltip } from "react-tooltip";
import { useCopyToClipboard } from "react-use";
import UserPageIdentityDeleteStatementButton from "./UserPageIdentityDeleteStatementButton";
import {
  getStatementPresentation,
  type StatementFields,
} from "./statement-presentation";

const COPIED_FEEDBACK_DURATION_MS = 1800;
const COPY_ICON_FEEDBACK_DURATION_MS = 900;

export default function UserPageIdentityStatementsStatement({
  statement,
  profile,
  canEdit,
}: {
  readonly statement: CicStatement;
  readonly profile: ApiIdentity;
  readonly canEdit: boolean;
}) {
  return (
    <StatementRow statement={statement}>
      {canEdit && (
        <UserPageIdentityDeleteStatementButton
          statement={statement}
          profile={profile}
        />
      )}
    </StatementRow>
  );
}

export function StatementRow({
  statement,
  signed = false,
  children,
}: {
  readonly statement: StatementFields;
  readonly signed?: boolean;
  readonly children?: ReactNode;
}) {
  const tooltipId = useId();
  const locale = useBrowserLocale();
  const [copied, setCopied] = useState(false);
  const [isCopyIconActive, setIsCopyIconActive] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyIconTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [_, copyToClipboardLegacy] = useCopyToClipboard();

  const copyToClipboard = (value: string) => {
    const clipboard = globalThis.navigator.clipboard as Clipboard | undefined;
    if (!clipboard) {
      copyToClipboardLegacy(value);
      return;
    }

    void clipboard.writeText(value).catch(() => {
      copyToClipboardLegacy(value);
    });
  };

  const handleCopyPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "touch") {
      return;
    }
    setIsCopyIconActive(true);
  };

  const handleCopyPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "touch") {
      return;
    }
    setIsCopyIconActive(false);
  };

  const handleCopy = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setCopied(true);
    setIsCopyIconActive(true);
    copyToClipboard(statement.statement_value);
    if (copiedTimerRef.current) {
      clearTimeout(copiedTimerRef.current);
    }
    if (copyIconTimerRef.current) {
      clearTimeout(copyIconTimerRef.current);
    }
    copiedTimerRef.current = setTimeout(() => {
      setCopied(false);
      copiedTimerRef.current = null;
    }, COPIED_FEEDBACK_DURATION_MS);
    copyIconTimerRef.current = setTimeout(() => {
      setIsCopyIconActive(false);
      copyIconTimerRef.current = null;
    }, COPY_ICON_FEEDBACK_DURATION_MS);
  };

  useEffect(
    () => () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
      if (copyIconTimerRef.current) {
        clearTimeout(copyIconTimerRef.current);
      }
    },
    []
  );

  const presentation = getStatementPresentation(
    statement,
    signed
      ? statement.statement_type.replaceAll("_", " ")
      : t(locale, "user.profile.identity.statements.externalArtLink")
  );
  const canOpen = presentation.canOpen;
  const comment =
    signed && statement.statement_comment !== presentation.title
      ? statement.statement_comment
      : null;
  const rawLabel = signed
    ? statement.statement_value
    : presentation.displayValue;
  const displayed = canOpen
    ? rawLabel.replace(/^https:\/\/(?:www\.)?/i, "")
    : rawLabel;
  const isTouchScreen = useIsTouchDevice();
  const statementContent = (
    <>
      <div
        aria-hidden="true"
        className="tw-flex tw-size-6 tw-flex-shrink-0 tw-items-center tw-justify-center"
      >
        <SocialStatementIcon statementType={presentation.platform} />
      </div>
      <div className="tw-grid tw-min-w-0 tw-flex-1 tw-gap-0.5 [overflow-wrap:anywhere] @[28rem]/statements:tw-grid-cols-[6rem_minmax(0,1fr)] @[28rem]/statements:tw-items-center @[28rem]/statements:tw-gap-x-3">
        <bdi className="tw-text-xs tw-font-medium tw-leading-4 tw-text-iron-400 @[28rem]/statements:tw-text-sm @[28rem]/statements:tw-font-semibold @[28rem]/statements:tw-text-iron-100">
          {presentation.title}
        </bdi>
        <div
          id={`${tooltipId}-address`}
          className="tw-min-w-0 tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-200"
        >
          {isTouchScreen && copied ? (
            <span
              aria-hidden="true"
              className="tw-font-semibold tw-text-primary-400"
            >
              {t(locale, "user.profile.identity.statements.copied")}
            </span>
          ) : (
            <bdi className="tw-whitespace-pre-wrap">{displayed}</bdi>
          )}
          {comment && (
            <bdi className="tw-mt-0.5 tw-block tw-whitespace-pre-wrap tw-text-xs tw-text-iron-400">
              {comment}
            </bdi>
          )}
        </div>
      </div>
    </>
  );

  return (
    <li className="tw-group tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-transition-colors tw-duration-200 tw-ease-out last:tw-border-b-0 desktop-hover:hover:tw-bg-white/[0.02] lg:tw-pl-0.5">
      <div className="tw-flex tw-min-h-14 tw-items-stretch tw-gap-1 lg:tw-min-h-[3.25rem]">
        {canOpen ? (
          <a
            href={statement.statement_value}
            title={statement.statement_value}
            aria-describedby={`${tooltipId}-address`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t(
              locale,
              "user.profile.identity.statements.openStatement"
            )} ${presentation.title}`}
            className="tw-flex tw-min-w-0 tw-flex-1 tw-cursor-pointer tw-items-center tw-gap-2 tw-py-3 tw-text-inherit tw-no-underline focus-visible:tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 sm:tw-gap-3 lg:tw-py-2"
          >
            {statementContent}
            <div
              aria-hidden="true"
              className="tw-ml-auto tw-flex tw-size-6 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-bg-transparent tw-text-iron-500 tw-transition tw-duration-200 tw-ease-out active:tw-scale-95 desktop-hover:hover:tw-bg-white/10 desktop-hover:hover:tw-text-iron-200 motion-reduce:tw-transform-none motion-reduce:tw-transition-none sm:tw-size-9 [&>svg]:tw-h-4 [&>svg]:tw-w-4"
              data-tooltip-id={`open-statement-${tooltipId}`}
            >
              <OutsideLinkIcon />
            </div>
          </a>
        ) : (
          <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2 tw-py-3 sm:tw-gap-3 lg:tw-py-2">
            {statementContent}
          </div>
        )}
        <div className="tw-flex tw-flex-shrink-0 tw-items-center tw-gap-0 tw-leading-none sm:tw-gap-1">
          <IconButton
            type="button"
            aria-describedby={`${tooltipId}-address`}
            size={36}
            variant={isCopyIconActive ? "selected" : "muted"}
            shape="circle"
            pressEffect
            aria-label={`${t(
              locale,
              "user.profile.identity.statements.copyStatement"
            )} ${presentation.title}`}
            className="tw-touch-manipulation"
            onClick={handleCopy}
            onPointerDown={handleCopyPointerDown}
            onPointerUp={handleCopyPointerEnd}
            onPointerLeave={handleCopyPointerEnd}
            onPointerCancel={handleCopyPointerEnd}
            data-tooltip-id={`copy-statement-${tooltipId}`}
          >
            <div className="tw-flex tw-h-4 tw-w-4 tw-flex-shrink-0 tw-items-center tw-justify-center [&>svg]:tw-h-full [&>svg]:tw-w-full">
              <CopyIcon />
            </div>
            <span className="tw-sr-only">
              {t(locale, "user.profile.identity.statements.copyStatement")}
            </span>
          </IconButton>
          {!isTouchScreen && (
            <Tooltip
              id={`copy-statement-${tooltipId}`}
              place="top"
              positionStrategy="fixed"
              offset={8}
              opacity={1}
              style={TOOLTIP_STYLES}
            >
              <span className="tw-text-xs">
                {t(locale, "user.profile.identity.statements.copyStatement")}
              </span>
            </Tooltip>
          )}
          {children}
        </div>
        {canOpen && !isTouchScreen && (
          <Tooltip
            id={`open-statement-${tooltipId}`}
            place="top"
            positionStrategy="fixed"
            offset={8}
            opacity={1}
            style={TOOLTIP_STYLES}
          >
            <span className="tw-text-xs">
              {t(locale, "user.profile.identity.statements.openStatement")}
            </span>
          </Tooltip>
        )}
        <span className="tw-sr-only" aria-live="polite">
          {copied ? t(locale, "user.profile.identity.statements.copied") : ""}
        </span>
      </div>
    </li>
  );
}
