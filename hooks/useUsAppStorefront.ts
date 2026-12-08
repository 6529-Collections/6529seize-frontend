"use client";

import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";
import { useEffect, useState } from "react";

const PLUGIN_NAME = "AppStorefront";

const storefront = registerPlugin<{
  getCurrent(): Promise<{
    countryCode: string | null;
    canOpenMemeMintInBrowser?: boolean;
  }>;
  openMemeMintInBrowser(): Promise<void>;
  addListener(
    eventName: "storefrontChanged",
    listener: () => void
  ): Promise<PluginListenerHandle>;
}>(PLUGIN_NAME);

export function openMemeMintInBrowser(): Promise<void> {
  return storefront.openMemeMintInBrowser();
}

export function useUsAppStorefront(): boolean {
  const [isUsStorefront, setIsUsStorefront] = useState(false);

  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      Capacitor.getPlatform() !== "ios" ||
      !Capacitor.isPluginAvailable(PLUGIN_NAME)
    ) {
      return;
    }

    let stopped = false;
    let readVersion = 0;

    const refresh = async () => {
      const version = ++readVersion;
      setIsUsStorefront(false);
      const current = await storefront.getCurrent().catch(() => null);
      if (!stopped && version === readVersion) {
        setIsUsStorefront(
          current?.countryCode === "USA" &&
            current.canOpenMemeMintInBrowser === true
        );
      }
    };

    const listener = storefront.addListener("storefrontChanged", () => {
      if (!stopped) void refresh();
    });
    void listener
      .then(() => {
        if (!stopped) void refresh();
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
      void listener.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, []);

  return isUsStorefront;
}
