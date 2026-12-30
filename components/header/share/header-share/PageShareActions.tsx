import { faCopy } from "@fortawesome/free-solid-svg-icons";
import {
  ComputerDesktopIcon,
  EllipsisHorizontalIcon,
} from "@heroicons/react/24/outline";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { buildSocialShareUrls } from "./shareUtils";
import { FarcasterLogo, XLogo } from "./SocialShareIcons";
import type { useSystemShare } from "./useSystemShare";

const SHARE_ACTION_CLASS_NAME =
  "tw-inline-flex tw-min-h-12 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-4 tw-py-2 tw-text-left tw-text-sm tw-font-medium tw-text-iron-200 tw-no-underline tw-transition-colors hover:tw-border-iron-500 hover:tw-bg-iron-800 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 motion-reduce:tw-transition-none";
const SHARE_ACTION_ICON_CLASS_NAME = "tw-size-5 tw-flex-shrink-0";

type PageShareActionsProps = {
  readonly locale: MessageLocale;
  readonly url: string;
  readonly desktopUrl: string;
  readonly copyUrl: (url: string) => Promise<void>;
  readonly urlCopied: boolean;
  readonly copyFailed: boolean;
  readonly systemShare: ReturnType<typeof useSystemShare>;
};

export function PageShareActions({
  locale,
  url,
  desktopUrl,
  copyUrl,
  urlCopied,
  copyFailed,
  systemShare,
}: PageShareActionsProps) {
  if (!url) {
    return null;
  }

  const {
    isAvailable: isSystemShareAvailable,
    isPending: isSystemSharePending,
    isUnavailable: isSystemShareUnavailable,
    shareCurrentPage,
  } = systemShare;

  const shareTitle =
    typeof document === "undefined" ? "6529" : document.title.trim() || "6529";
  const socialShareUrls = buildSocialShareUrls({
    url,
    title: shareTitle,
  });
  const copyLabel = t(
    locale,
    urlCopied ? "headerShare.copy.copied" : "headerShare.copy.default"
  );
  let liveStatus = "";
  if (urlCopied) {
    liveStatus = copyLabel;
  } else if (copyFailed) {
    liveStatus = t(locale, "headerShare.copy.failed");
  } else if (isSystemShareUnavailable) {
    liveStatus = t(locale, "headerShare.social.systemShareUnavailable");
  }
  return (
    <div
      data-testid="page-share-actions"
      className="tw-flex tw-w-full tw-flex-col tw-gap-2"
    >
      <button
        type="button"
        onClick={() => void copyUrl(url)}
        className={`${SHARE_ACTION_CLASS_NAME} ${
          urlCopied
            ? "tw-border-green-500 tw-bg-green-500/15 !tw-text-success"
            : ""
        }`}
      >
        <FontAwesomeSvgIcon
          icon={faCopy}
          className={`${SHARE_ACTION_ICON_CLASS_NAME} ${
            urlCopied ? "!tw-text-success" : ""
          }`}
          aria-hidden="true"
        />
        <span className={urlCopied ? "!tw-text-success" : undefined}>
          {copyLabel}
        </span>
      </button>
      {desktopUrl && (
        <a href={desktopUrl} className={SHARE_ACTION_CLASS_NAME}>
          <ComputerDesktopIcon
            className={SHARE_ACTION_ICON_CLASS_NAME}
            aria-hidden="true"
          />
          <span>{t(locale, "headerShare.social.desktop")}</span>
        </a>
      )}
      <a
        href={socialShareUrls.x}
        target="_blank"
        rel="noopener noreferrer"
        className={SHARE_ACTION_CLASS_NAME}
      >
        <XLogo className={SHARE_ACTION_ICON_CLASS_NAME} />
        <span>{t(locale, "headerShare.social.x")}</span>
      </a>
      <a
        href={socialShareUrls.farcaster}
        target="_blank"
        rel="noopener noreferrer"
        className={SHARE_ACTION_CLASS_NAME}
      >
        <FarcasterLogo className={SHARE_ACTION_ICON_CLASS_NAME} />
        <span>{t(locale, "headerShare.social.farcaster")}</span>
      </a>
      {isSystemShareAvailable && (
        <button
          type="button"
          aria-label={`${t(locale, "headerShare.social.more")} — ${t(
            locale,
            "headerShare.social.systemShare"
          )}`}
          onClick={() => void shareCurrentPage()}
          disabled={isSystemSharePending}
          aria-busy={isSystemSharePending ? "true" : undefined}
          className={`${SHARE_ACTION_CLASS_NAME} disabled:tw-cursor-wait disabled:tw-opacity-70`}
        >
          <EllipsisHorizontalIcon
            className={SHARE_ACTION_ICON_CLASS_NAME}
            aria-hidden="true"
          />
          <span>{t(locale, "headerShare.social.more")}</span>
        </button>
      )}
      <span
        className={
          copyFailed || isSystemShareUnavailable
            ? "tw-w-full tw-text-sm tw-text-iron-300"
            : "tw-sr-only"
        }
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {liveStatus}
      </span>
    </div>
  );
}
