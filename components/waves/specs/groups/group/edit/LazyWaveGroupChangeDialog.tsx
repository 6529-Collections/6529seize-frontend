"use client";

import type { ComponentProps } from "react";

import { createLazyComponentLoader } from "@/components/utils/lazy-load/createLazyComponentLoader";
import { CancelOnEscapeWhileLoading } from "@/components/utils/lazy-load/EscapeWhileLoading";

import type WaveGroupChangeDialogComponent from "./WaveGroupChangeDialog";

type WaveGroupChangeDialogProps = ComponentProps<
  typeof WaveGroupChangeDialogComponent
>;

const waveGroupChangeDialogLoader =
  createLazyComponentLoader<WaveGroupChangeDialogProps>(
    () => import("./WaveGroupChangeDialog")
  );

const LoadedWaveGroupChangeDialog = waveGroupChangeDialogLoader.Loaded;

// The access editor (with the group editor inside it) opens only from an
// access row's edit button, so a wave page fetches its chunk on the first open
// instead of with the page. The parent mounts this only while the editor is
// open. Once the chunk is cached the editor renders in the same commit as the
// open. While it is still loading, a standalone editor closes on Escape, as it
// does once it is up; an embedded one leaves Escape to the sheet or page
// around it, which already handles it.
export default function LazyWaveGroupChangeDialog(
  props: Readonly<WaveGroupChangeDialogProps>
) {
  const isReady = waveGroupChangeDialogLoader.useIsReady({
    onError: props.onClose,
  });

  if (!isReady) {
    return (
      <CancelOnEscapeWhileLoading
        onEscape={props.embedded ? undefined : props.onClose}
      />
    );
  }

  return <LoadedWaveGroupChangeDialog {...props} />;
}
