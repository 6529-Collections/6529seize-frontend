"use client";

import { useState } from "react";
import { createLazyComponentLoader } from "@/components/utils/lazy-load/createLazyComponentLoader";
import type { MemesArtEditActionProps } from "./MemesArtEditAction";
import { useEntryEditWindowState } from "./useEntryEditWindow";

type SlotProps = Omit<
  MemesArtEditActionProps,
  "minutesLeft" | "onFormOpenChange" | "showClosedNote"
>;

// The Edit action shows only on the artist's own entry for 15 minutes, so its
// UI and copy load on demand instead of with every wave and profile page.
const editAction = createLazyComponentLoader<MemesArtEditActionProps>(
  () => import("./MemesArtEditAction")
);
const LoadedEditAction = editAction.Loaded;

/** Where "Edit" goes on a Meme card entry; renders nothing outside its window. */
export function MemesArtEditActionSlot(props: SlotProps) {
  const { editable, minutesLeft } = useEntryEditWindowState(props.drop);
  const [formOpen, setFormOpen] = useState(false);
  // The details view says when editing has closed, beside Resubmit.
  const showClosedNote =
    props.variant === "button" && editable && minutesLeft === 0;
  // An open edit form stays mounted when the window closes: it says so itself.
  const visible =
    Boolean(props.wave) && (minutesLeft > 0 || formOpen || showClosedNote);
  const isReady = editAction.useIsReady({ enabled: visible });
  if (!visible || !isReady) return null;
  return (
    <LoadedEditAction
      {...props}
      minutesLeft={minutesLeft}
      onFormOpenChange={setFormOpen}
      showClosedNote={showClosedNote}
    />
  );
}
