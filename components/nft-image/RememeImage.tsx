import EthereumArtwork from "./EthereumArtwork";
import { artworkRequest } from "./utils/ethereum-source";
import { browserMedia } from "@/components/nft-image/utils/browser-media";
import styles from "@/components/nft-image/NFTImage.module.css";
import type { Rememe } from "@/services/api/rememes";
import Image from "next/image";
import { parseIpfsUrl, parseIpfsUrlToGateway } from "@/helpers/Helpers";
import SeizeVideoPlayer from "@/components/drops/view/item/content/media/SeizeVideoPlayer";
import { getVideoPosterSrc } from "@/components/nft-image/utils/video-poster";

interface Props {
  nft: Rememe;
  animation: boolean;
  height: 300 | 650;
}

const TRANSPARENT_IMAGE_SRC =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

function getText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function addFallbackUrl(urls: string[], value: unknown) {
  const url = browserMedia(value);
  if (url) {
    urls.push(url);
  }
}

function addParsedFallbackUrls(
  urls: string[],
  value: unknown,
  gatewayFirst = true
) {
  const url = browserMedia(value);
  if (!url) {
    return;
  }

  const parsedUrl = parseIpfsUrl(url);
  const gatewayUrl = parseIpfsUrlToGateway(url);
  if (gatewayFirst) {
    addFallbackUrl(urls, gatewayUrl);
    addFallbackUrl(urls, parsedUrl);
    return;
  }

  addFallbackUrl(urls, parsedUrl);
  addFallbackUrl(urls, gatewayUrl);
}

function getImageAlt(nft: Rememe): string {
  return getText(nft.metadata?.name) || `#${nft.id}`;
}

export default function RememeImage(props: Readonly<Props>) {
  const request = artworkRequest(props.nft, props.animation);
  if (request) {
    const poster = props.animation ? (
      <RememeImage {...props} animation={false} />
    ) : (
      <RememeFallback {...props} />
    );
    return (
      <div className="tw-relative tw-h-full tw-min-h-48 tw-w-full">
        <EthereumArtwork
          lazy={props.height === 300}
          request={request}
          label={getImageAlt(props.nft)}
          fallback={poster}
        />
      </div>
    );
  }
  return <RememeFallback {...props} />;
}

function RememeFallback(props: Readonly<Props>) {
  const imageFallbackUrls = getImageFallbackUrls();
  const videoFallbackUrls = getVideoFallbackUrls();
  const imageAlt = getImageAlt(props.nft);
  // Only the single-rememe page (650px) shows one large image above the fold.
  // Grid cards load as they approach the viewport instead of all competing
  // for bandwidth with the page's main image.
  const isProminent = props.height === 650;
  const imageLoading = isProminent ? "eager" : "lazy";
  const imageFetchPriority = isProminent ? "high" : "auto";

  function getImageFallbackUrls() {
    const urls: string[] = [];
    if (props.height === 300) {
      addFallbackUrl(urls, props.nft.s3_image_thumbnail);
    }
    addFallbackUrl(urls, props.nft.s3_image_scaled);
    addFallbackUrl(urls, props.nft.s3_image_original);

    const image = getText(props.nft.image);
    if (image.toLowerCase().startsWith("data")) {
      addFallbackUrl(urls, image);
    } else {
      addParsedFallbackUrls(urls, image);
      addParsedFallbackUrls(urls, props.nft.metadata?.image);
      addFallbackUrl(urls, props.nft.contract_opensea_data?.imageUrl);
    }
    return urls;
  }

  function getVideoFallbackUrls() {
    const urls: string[] = [];
    const image = getText(props.nft.image);

    if (image.toLowerCase().endsWith(".mp4")) {
      addParsedFallbackUrls(urls, image, false);
    }

    addParsedFallbackUrls(urls, props.nft.animation, false);
    addParsedFallbackUrls(urls, props.nft.metadata?.animation, false);

    return urls;
  }

  function isMp4() {
    const details = props.nft.metadata?.animation_details ?? null;
    return (
      typeof details === "object" &&
      details !== null &&
      typeof details.format === "string" &&
      details.format.toLowerCase() === "mp4"
    );
  }

  if (
    (props.animation && props.nft.animation && isMp4()) ||
    getText(props.nft.image).endsWith(".mp4")
  ) {
    return (
      <div
        className={`${styles["nftAnimation"]} ${
          props.height === 650 ? styles["height650"] : styles["height300"]
        } tw-flex tw-items-center tw-justify-center`}
      >
        <SeizeVideoPlayer
          id={`${props.nft.contract}-${props.nft.id}`}
          template="ambient-media"
          src={videoFallbackUrls[0]}
          fallbackSources={videoFallbackUrls.slice(1)}
          poster={getVideoPosterSrc([
            ...imageFallbackUrls,
            props.nft.s3_image_thumbnail,
          ])}
          autoPlay={props.animation}
          muted
          loop
          layout={props.height === 650 ? "prominent" : "natural"}
          align="center"
        />
      </div>
    );
  }

  if (!imageFallbackUrls[0]) {
    return (
      <div
        className={`tw-mb-2 tw-flex tw-w-full tw-items-center tw-justify-center tw-text-center ${
          styles["imageWrapper"]
        } ${props.height === 300 ? styles["height300"] : ""}`}
      >
        <Image
          unoptimized
          loading={imageLoading}
          fetchPriority={imageFetchPriority}
          width="0"
          height="0"
          style={{
            height: "auto",
            width: "auto",
            maxWidth: "100%",
            maxHeight: "100%",
          }}
          id={`${props.nft.contract}-${props.nft.id}`}
          src={TRANSPARENT_IMAGE_SRC}
          alt={imageAlt}
          className={props.height === 650 ? styles["height650"] : ""}
        />
      </div>
    );
  }

  return (
    <div
      className={`tw-mb-2 tw-flex tw-w-full tw-items-center tw-justify-center tw-text-center ${
        styles["imageWrapper"]
      } ${props.height === 300 ? styles["height300"] : ""}`}
    >
      <Image
        unoptimized
        loading={imageLoading}
        fetchPriority={imageFetchPriority}
        width="0"
        height="0"
        style={{
          height: "auto",
          width: "auto",
          maxWidth: "100%",
          maxHeight: "100%",
        }}
        id={`${props.nft.contract}-${props.nft.id}`}
        src={imageFallbackUrls[0]}
        onError={({ currentTarget }) => {
          const nextFallback = imageFallbackUrls.shift();
          if (nextFallback) {
            currentTarget.src = nextFallback;
          }
        }}
        alt={imageAlt}
        className={props.height === 650 ? styles["height650"] : ""}
      />
    </div>
  );
}
