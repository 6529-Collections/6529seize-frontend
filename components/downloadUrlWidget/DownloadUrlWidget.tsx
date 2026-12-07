import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDownloader from "@/hooks/useDownloader";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import { Spinner } from "../dotLoader/DotLoader";
import { getAuthJwt, getStagingAuth } from "@/services/auth/auth.utils";
import { faDownload, faShareNodes } from "@fortawesome/free-solid-svg-icons";

interface Props {
  preview: string;
  /** Label in the phone apps, which hand the file to the share panel. */
  nativePreview?: string | undefined;
  /** Share label in phone apps that also save files to the device. */
  sharePreview?: string | undefined;
  url: string;
  name: string;
}

const BUTTON_CLASS =
  "tw-flex tw-w-fit tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-text-white tw-transition-colors hover:tw-text-iron-350 [&_svg]:tw-w-5 [&_svg]:tw-text-white [&_svg]:tw-transition-colors hover:[&_svg]:tw-text-iron-350";

export default function DownloadUrlWidget(props: Readonly<Props>) {
  const { isCapacitor } = useCapacitor();
  const locale = useBrowserLocale();
  const apiAuth = getStagingAuth();
  const headers: Record<string, string> = {};
  if (apiAuth) {
    headers["x-6529-auth"] = apiAuth;
  }

  const allowlistAuth = getAuthJwt();
  if (allowlistAuth) {
    headers["Authorization"] = `Bearer ${allowlistAuth}`;
  }
  const { download, share, isInProgress, canSaveToDevice } = useDownloader({
    headers,
  });
  // Apps that save to the device download for real and share separately.
  const label =
    isCapacitor && !canSaveToDevice
      ? (props.nativePreview ?? t(locale, "media.saveOrShare"))
      : props.preview;

  async function start(action: typeof download) {
    if (!isInProgress) {
      await action(props.url, `${props.name}`);
    }
  }

  const downloadButton = (
    <button
      className={BUTTON_CLASS}
      onClick={() => {
        void start(download);
      }}
      disabled={isInProgress}
    >
      {isInProgress ? <Spinner /> : <FontAwesomeIcon icon={faDownload} />}
      {isInProgress ? t(locale, "media.downloading") : label}
    </button>
  );

  if (!canSaveToDevice) {
    return downloadButton;
  }

  return (
    <>
      {downloadButton}
      <button
        className={BUTTON_CLASS}
        onClick={() => {
          void start(share);
        }}
        disabled={isInProgress}
      >
        <FontAwesomeIcon icon={faShareNodes} />
        {props.sharePreview ?? t(locale, "saveToDevice.share")}
      </button>
    </>
  );
}
