import { useDialogLocale } from "./usePageShareLocale";
import { faExternalLink } from "@fortawesome/free-solid-svg-icons";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import Image from "next/image";
import { t, tRich } from "@/i18n/messages";
import { squareStyle } from "./constants";

/** Show the minimum Desktop version wherever secure connection is offered. */
export function DesktopConnectionVersionNotice({
  compact = false,
  id,
}: {
  readonly compact?: boolean;
  readonly id?: string;
}) {
  const locale = useDialogLocale();
  return (
    <p
      id={id}
      className={`tw-m-0 tw-text-iron-300 ${compact ? "tw-text-xs" : "tw-text-sm"}`}
    >
      {tRich(locale, "headerShare.connectModal.desktopMinimumVersion", {
        version: (
          <span key="version" className="tw-font-semibold">
            v0.4.1
          </span>
        ),
      })}
    </p>
  );
}

export function DesktopConnectionLink({
  url,
  classic,
  showVersionNotice = false,
}: {
  readonly url: string;
  readonly classic: boolean;
  readonly showVersionNotice?: boolean;
}) {
  const locale = useDialogLocale();
  return (
    <a
      data-testid="desktop-connection-panel"
      href={url}
      className="tw-group tw-flex tw-h-full tw-w-full tw-flex-col tw-items-center tw-justify-center tw-gap-5 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/50 tw-p-4 tw-text-center tw-no-underline tw-transition-colors hover:tw-border-iron-500 hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
      style={squareStyle}
    >
      <Image
        unoptimized
        priority
        loading="eager"
        src={
          classic
            ? "/desktop-app-icons/desktop-classic.png"
            : "/desktop-app-icons/desktop.png"
        }
        alt={classic ? t(locale, "headerShare.core.alt") : ""}
        width={124}
        height={124}
        className="tw-unselectable tw-rounded-[27%]"
      />
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-1.5">
        <span className="tw-inline-flex tw-items-center tw-justify-center tw-gap-2 tw-rounded-md tw-border tw-border-solid tw-border-iron-200 tw-bg-iron-50 tw-px-4 tw-py-2 tw-text-sm tw-font-medium tw-text-iron-900 tw-transition-colors group-hover:tw-border-white group-hover:tw-bg-white group-hover:tw-text-black">
          <FontAwesomeSvgIcon icon={faExternalLink} aria-hidden="true" />
          <span className="tw-[overflow-wrap:anywhere] tw-whitespace-normal">
            {t(
              locale,
              classic ? "headerShare.core.open" : "headerShare.social.desktop"
            )}
          </span>
        </span>
        {classic && showVersionNotice && <DesktopConnectionVersionNotice />}
      </div>
    </a>
  );
}
