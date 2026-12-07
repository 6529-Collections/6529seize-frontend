"use client";

import { useEffect } from "react";
import { isLegacyDmClosed } from "@/components/e2ee/legacy/legacyDmRetention";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import type { SingleWaveDropProps } from "@/components/waves/drops/participation/participationRenderer.types";
import SingleWaveDropLoading from "./SingleWaveDropLoading";

import { singleWaveDropLoader } from "./singleWaveDropLoader";

const LoadedSingleWaveDrop = singleWaveDropLoader.Loaded;

// The single drop view carries the chat composer, so a surface that only
// sometimes opens it loads it on demand instead of with the page. A chunk that
// is already cached renders in the same commit as the open. A chunk that fails
// to load closes the panel so the user can open the drop again.
export default function LazySingleWaveDrop(
  props: Readonly<SingleWaveDropProps>
) {
  const { onClose } = props;
  // A closed unencrypted DM's drops are deleted: close instead of showing one
  // (its opening drop names who started the chat).
  const legacyDmClosed = useLegacyDmClosed(
    props.drop.wave.is_direct_message === true
  );
  useEffect(() => {
    // Closed is also the default before the first client tick; only the
    // device clock closes the view.
    if (legacyDmClosed && isLegacyDmClosed()) onClose();
  }, [legacyDmClosed, onClose]);
  const isReady = singleWaveDropLoader.useIsReady({ onError: onClose });

  if (legacyDmClosed) {
    return null;
  }
  if (!isReady) {
    return <SingleWaveDropLoading onClose={props.onClose} />;
  }

  return <LoadedSingleWaveDrop {...props} />;
}
