import { useEffect, useMemo, useRef } from "react";
import type { SyntheticEvent } from "react";
import type { BaseNFT } from "@/entities/INFT";
import { getResolvedAnimationSrc } from "@/components/nft-image/utils/animation-source";
import { withArweaveFallback } from "@/components/nft-image/utils/gateway-fallback";
import { getNFTMediaRendererAttributes } from "@/components/nft-image/media-renderer-marker";

type ModelViewerElement = HTMLElement & {
  src: string;
};

export default function NFTModel(
  props: Readonly<{ nft: BaseNFT; id?: string | undefined }>
) {
  return (
    <ModelViewer
      id={props.id ?? "iframe-" + props.nft.id}
      src={getResolvedAnimationSrc(props.nft)}
      name={props.nft.name}
      poster={props.nft.scaled}
    />
  );
}

export function ModelViewer(
  props: Readonly<{
    id?: string | undefined;
    src: string | undefined;
    name: string;
    poster?: string | undefined;
  }>
) {
  const modelRef = useRef<ModelViewerElement | null>(null);
  const handleArweaveError = useMemo(() => withArweaveFallback(), []);

  useEffect(() => {
    async function loadModelViewer() {
      try {
        await import("@google/model-viewer");
      } catch (error: unknown) {
        console.error("Failed to load the 3D model viewer", error);
      }
    }

    void loadModelViewer();
  }, []);

  useEffect(() => {
    const modelElement = modelRef.current;
    if (!modelElement) {
      return;
    }

    const nativeErrorHandler = (event: Event) => {
      const currentTarget = event.currentTarget as ModelViewerElement | null;
      if (!currentTarget) {
        return;
      }

      handleArweaveError({
        currentTarget,
      } as SyntheticEvent<ModelViewerElement, Event>);
    };

    modelElement.addEventListener("error", nativeErrorHandler);

    return () => {
      modelElement.removeEventListener("error", nativeErrorHandler);
    };
  }, [handleArweaveError]);

  return (
    // @ts-ignore
    <model-viewer
      {...getNFTMediaRendererAttributes("glb")}
      ref={modelRef}
      id={props.id}
      src={props.src}
      alt={props.name}
      auto-rotate
      camera-controls
      ar
      // @ts-ignore
      poster={props.poster}
    ></model-viewer>
  );
}
