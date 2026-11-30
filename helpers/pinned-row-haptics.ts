import { Capacitor, registerPlugin } from "@capacitor/core";

const PLUGIN_NAME = "PinnedRowHaptics";
const haptics = registerPlugin<{ impact: () => Promise<void> }>(PLUGIN_NAME);

export function triggerPinnedRowHaptic() {
  if (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable(PLUGIN_NAME)
  ) {
    void haptics.impact().catch(() => undefined);
  }
}
