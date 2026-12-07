"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import {
  getDesktopConnectDialogOpener,
  subscribeDesktopConnectDialog,
} from "@/services/desktop/desktopConnectDialog";

// The dialog opens only inside 6529 Desktop, so its code is not in the
// first load of any page.
const DesktopConnectDialog = dynamic(() => import("./DesktopConnectDialog"), {
  loading: () => null,
  ssr: false,
});

const isOpenNow = (): boolean => getDesktopConnectDialogOpener() !== null;
const isOpenOnServer = (): boolean => false;

/**
 * Loads the 6529 Desktop connect choice the first time the shared connect
 * flow opens it, then keeps it mounted: a closed dialog keeps its state, and
 * a failed WalletConnect can reopen it with the reason.
 */
export default function DesktopConnectDialogGate() {
  const isOpen = useSyncExternalStore(
    subscribeDesktopConnectDialog,
    isOpenNow,
    isOpenOnServer
  );
  const [opened, setOpened] = useState(false);
  if (isOpen && !opened) setOpened(true);
  return opened ? <DesktopConnectDialog /> : null;
}
