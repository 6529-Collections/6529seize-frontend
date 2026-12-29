import NFTImageBalance from "./NFTImageBalance";
import EthereumArtwork from "./EthereumArtwork";
import { artworkRequest } from "./utils/ethereum-source";
import type { BaseNFT, NFTLite } from "@/entities/INFT";
import styles from "@/components/nft-image/NFTImage.module.css";
import { lazy, Suspense, type ComponentType } from "react";
import type { BaseRendererProps } from "./types/renderer-props";
import NFTImageRenderer from "@/components/nft-image/renderers/NFTImageRenderer";
import NFTVideoRenderer from "@/components/nft-image/renderers/NFTVideoRenderer";
import { getMediaType } from "@/components/nft-image/utils/media-type";

// Keep the common image path lightweight and retain a poster if an optional viewer
// is unavailable after a deployment or on an intermittent connection.
function optionalViewer(
  load: () => Promise<{ default: ComponentType<BaseRendererProps> }>
) {
  return lazy(() => load().catch(() => ({ default: NFTImageRenderer })));
}

const NFTHTMLRenderer = optionalViewer(
  () => import("./renderers/NFTHTMLRenderer")
);
const NFTModelRenderer = optionalViewer(
  () => import("./renderers/NFTModelRenderer")
);

interface Props {
  nft: BaseNFT | NFTLite;
  animation: boolean;
  artworkLayout?: boolean | undefined;
  fillContainer?: boolean | undefined;
  showThumbnail?: boolean | undefined;
  showOriginal?: boolean | undefined;
  height: 300 | 650 | "full";
  targetProfile?: string | undefined;
  showBalance: boolean;
  transparentBG?: boolean | undefined;
  id?: string | undefined;
}

export default function NFTImage(props: Readonly<Props>) {
  const styleConfig = {
    height: {
      full: { heightStyle: "", imageStyle: styles["heightFull"] },
      650: { heightStyle: "", imageStyle: styles["height650"] },
      300: { heightStyle: styles["height300"], imageStyle: "" },
    },
  };

  const { heightStyle, imageStyle } = styleConfig.height[props.height];
  const bgStyle = props.transparentBG ? styles["transparentBG"] : "";

  const safeHeightStyle = heightStyle ?? "";
  const safeImageStyle = imageStyle ?? "";
  const safeBgStyle = bgStyle ?? "";

  const mediaType = getMediaType(props.nft, props.animation);

  const rendererProps = {
    ...props,
    heightStyle: safeHeightStyle,
    imageStyle: safeImageStyle,
    bgStyle: safeBgStyle,
  };

  const request = artworkRequest(
    props.nft,
    props.animation,
    props.showOriginal
  );
  if (request) {
    const fallback =
      props.nft.scaled || props.nft.thumbnail ? (
        <NFTImageRenderer
          {...rendererProps}
          showBalance={false}
          showOriginal={false}
        />
      ) : null;
    const poster = props.animation ? (
      <NFTImage {...props} showBalance={false} animation={false} />
    ) : (
      fallback
    );
    return (
      <div
        data-artwork-image-frame={props.artworkLayout}
        className={`tw-relative tw-h-full tw-min-h-48 tw-w-full ${safeHeightStyle} ${safeImageStyle} ${safeBgStyle}`}
      >
        {props.showBalance && (
          <NFTImageBalance
            contract={props.nft.contract}
            tokenId={props.nft.id}
            height={props.height}
          />
        )}
        <EthereumArtwork
          lazy={props.height === 300 || props.showThumbnail}
          request={request}
          label={props.nft.name?.trim() ? props.nft.name : "#" + props.nft.id}
          id={props.id}
          fallback={poster}
        />
      </div>
    );
  }
  switch (mediaType) {
    case "html":
    case "glb": {
      const Viewer = mediaType === "html" ? NFTHTMLRenderer : NFTModelRenderer;
      return (
        <Suspense fallback={<NFTImageRenderer {...rendererProps} />}>
          <Viewer {...rendererProps} />
        </Suspense>
      );
    }
    case "video":
      return <NFTVideoRenderer {...rendererProps} />;
    case "image":
    default:
      return <NFTImageRenderer {...rendererProps} />;
  }
}
