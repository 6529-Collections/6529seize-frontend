"use client";

import {
  faDownload,
  faExternalLink,
  faShareNodes,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { Tooltip } from "react-tooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDownloader from "@/hooks/useDownloader";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import type { NextGenToken } from "@/entities/INextgen";
import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/nextgen-gallery";
import { openUrlInNewTab } from "@/helpers/open-url.helpers";
import DotLoader, { Spinner } from "@/components/dotLoader/DotLoader";

export enum Resolution {
  "Thumbnail" = "Thumbnail",
  "0.5K" = "0.5K",
  "1K" = "1K",
  "2K" = "2K",
  "4K" = "4K",
  "8K" = "8K",
  "16K" = "16K",
}

function resolutionLabel(locale: MessageLocale, resolution: Resolution) {
  return resolution === Resolution.Thumbnail
    ? t(locale, "nextgenGallery.displayOptions.thumbnail")
    : resolution;
}

function resolutionWithSize(
  locale: MessageLocale,
  resolution: string,
  imageSize: number
) {
  if (!Number.isFinite(imageSize) || imageSize <= 0) return resolution;
  return t(locale, "nextgenGallery.displayOptions.resolutionSize", {
    resolution,
    size: formatNumber(locale, imageSize, { style: "unit", unit: "megabyte" }),
  });
}

function getUrl(token: NextGenToken, resolution: Resolution) {
  let u = token.image_url;
  if (
    (resolution == Resolution["1K"] && token.collection_id !== 1) ||
    (resolution == Resolution["2K"] && token.collection_id == 1)
  ) {
    return u;
  }
  if (resolution === Resolution["Thumbnail"]) {
    u = u.replace("/png/", `/thumbnail/`);
  } else {
    u = u.replace("/png/", `/png${resolution.toLowerCase()}/`);
  }
  return u;
}

type NextGenTokenProps = Readonly<{
  token: NextGenToken;
  resolution: Resolution;
  download: ReturnType<typeof useDownloader>["download"];
  onSelect?: (() => void) | undefined;
}>;

function useImageChecker(token: NextGenToken, resolution: Resolution) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageExists, setImageExists] = useState(false);
  const [imageSize, setImageSize] = useState(0);

  useEffect(() => {
    setImageLoaded(false);
    setImageExists(false);
    setImageSize(0);
    const url = getUrl(token, resolution);
    fetch(url, { method: "HEAD" })
      .then((response) => {
        if (response.ok) {
          setImageExists(true);
          const contentLength = response.headers.get("content-length");
          if (contentLength) {
            const sizeBytes = parseInt(contentLength, 10);
            setImageSize(Math.round((sizeBytes / (1000 * 1000)) * 100) / 100);
          }
        } else {
          setImageExists(false);
        }
      })
      .catch(() => setImageExists(false))
      .finally(() => setImageLoaded(true));
  }, [token, resolution]);

  return { imageLoaded, imageExists, imageSize };
}

export function NextGenTokenDownloadDropdownItem(props: NextGenTokenProps) {
  const locale = useBrowserLocale();
  const label = resolutionLabel(locale, props.resolution);
  const { imageLoaded, imageExists, imageSize } = useImageChecker(
    props.token,
    props.resolution
  );
  let availabilityClassName = "tw-cursor-not-allowed tw-text-iron-500";
  if (!imageLoaded) {
    availabilityClassName = "tw-cursor-wait tw-text-iron-300";
  } else if (imageExists) {
    availabilityClassName =
      "tw-cursor-pointer tw-text-white hover:tw-bg-iron-800";
  }

  return (
    <li>
      <button
        type="button"
        disabled={!imageLoaded || !imageExists}
        onClick={() => {
          if (imageExists) {
            void props.download(
              getUrl(props.token, props.resolution),
              `${props.token.id}_${props.resolution.toUpperCase()}.png`
            );
            props.onSelect?.();
          }
        }}
        className={`tw-w-full tw-rounded-md tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-left tw-text-sm tw-transition tw-duration-200 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400 ${availabilityClassName}`}
      >
        {!imageLoaded &&
          t(locale, "nextgen.token.resolutionLoading", {
            resolution: label,
          })}
        {imageLoaded &&
          imageExists &&
          resolutionWithSize(locale, label, imageSize)}
        {imageLoaded &&
          !imageExists &&
          t(locale, "nextgen.token.resolutionComingSoon", {
            resolution: label,
          })}
      </button>
    </li>
  );
}

export default function NextGenTokenDownload(
  props: Readonly<{
    token: NextGenToken;
    resolution: Resolution;
  }>
) {
  const locale = useBrowserLocale();
  const label = resolutionLabel(locale, props.resolution);
  const { imageLoaded, imageExists, imageSize } = useImageChecker(
    props.token,
    props.resolution
  );

  function printResolution(quality: Resolution) {
    return (
      <span className="tw-flex tw-min-w-fit tw-items-center tw-gap-1">
        <button
          type="button"
          aria-label={t(locale, "nextgen.token.openResolutionInNewTab", {
            resolution: label,
          })}
          data-tooltip-id={`external-link-${props.token.id}-${quality}`}
          onClick={() => {
            openUrlInNewTab(getUrl(props.token, quality));
          }}
          className="tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-300 hover:tw-bg-white/10 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          <FontAwesomeIcon
            icon={faExternalLink}
            className="tw-h-4 tw-w-4"
            aria-hidden="true"
          />
        </button>
        <Tooltip
          id={`external-link-${props.token.id}-${quality}`}
          place="top"
          delayShow={100}
          className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
        >
          {t(locale, "media.openInNewTab")}
        </Tooltip>
        <NextGenTokenDownloadButton token={props.token} quality={quality} />
      </span>
    );
  }

  function getDisplay() {
    if (!imageLoaded) {
      return <DotLoader />;
    }
    if (!imageExists) {
      return t(locale, "nextgen.token.comingSoon");
    }
    return printResolution(props.resolution);
  }

  return (
    <div className="tw-flex tw-min-h-12 tw-w-full tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-gap-y-1 tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-black/20 tw-px-3 tw-py-2">
      <span className="tw-min-w-0 tw-break-words tw-text-sm tw-text-white">
        {imageExists ? resolutionWithSize(locale, label, imageSize) : label}
      </span>
      <div className="tw-flex tw-min-w-0 tw-items-center tw-break-words tw-text-sm tw-text-iron-400">
        {getDisplay()}
      </div>
    </div>
  );
}

function NextGenTokenDownloadButton(
  props: Readonly<{
    token: NextGenToken;
    quality: Resolution;
    class?: string | undefined;
  }>
) {
  const downloader = useDownloader();
  const { isCapacitor } = useCapacitor();
  const locale = useBrowserLocale();

  if (downloader.isInProgress) {
    return <Spinner />;
  }

  const url = getUrl(props.token, props.quality);
  const fileName = `${props.token.id}_${props.quality.toUpperCase()}.png`;
  // The phone apps hand the image to the system share panel, unless they
  // save to the device; those download for real and offer Share as well.
  const sharePanelOnly = isCapacitor && !downloader.canSaveToDevice;
  const buttonClassName = `tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-300 hover:tw-bg-white/10 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${
    props.class ?? ""
  }`;
  const tooltipClassName = "!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white";

  return (
    <>
      <button
        type="button"
        aria-label={
          sharePanelOnly
            ? t(locale, "nextgen.token.saveOrShareResolution", {
                resolution: resolutionLabel(locale, props.quality),
              })
            : t(locale, "nextgen.token.downloadResolution", {
                resolution: resolutionLabel(locale, props.quality),
              })
        }
        data-tooltip-id={`download-${props.token.id}-${props.quality}`}
        onClick={() => {
          void downloader.download(url, fileName);
        }}
        className={buttonClassName}
      >
        <FontAwesomeIcon
          icon={faDownload}
          className="tw-h-4 tw-w-4"
          aria-hidden="true"
        />
      </button>
      <Tooltip
        id={`download-${props.token.id}-${props.quality}`}
        place="top"
        delayShow={100}
        className={tooltipClassName}
      >
        {t(locale, sharePanelOnly ? "media.saveOrShare" : "media.download")}
      </Tooltip>
      {downloader.canSaveToDevice && (
        <>
          <button
            type="button"
            aria-label={t(locale, "saveToDevice.shareResolution", {
              resolution: resolutionLabel(locale, props.quality),
            })}
            data-tooltip-id={`share-${props.token.id}-${props.quality}`}
            onClick={() => {
              void downloader.share(url, fileName);
            }}
            className={buttonClassName}
          >
            <FontAwesomeIcon
              icon={faShareNodes}
              className="tw-h-4 tw-w-4"
              aria-hidden="true"
            />
          </button>
          <Tooltip
            id={`share-${props.token.id}-${props.quality}`}
            place="top"
            delayShow={100}
            className={tooltipClassName}
          >
            {t(locale, "saveToDevice.share")}
          </Tooltip>
        </>
      )}
    </>
  );
}
