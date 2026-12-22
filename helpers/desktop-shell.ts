/**
 * 6529 Desktop capability check.
 *
 * 6529 Desktop shows this website inside a desktop window and defines a small
 * bridge on `window` (`api`, `nativeAuth`, `notifications`, `updater`,
 * `store`) before page scripts run. Browsers and the mobile app never define
 * it, so every desktop branch is dead code on the web.
 *
 * Every desktop-only behaviour must go through this module. Use
 * `isDesktopShell()` and the typed accessors below for anything that calls
 * the bridge (sign-in, navigation, notifications), and `isDesktopApp()` for
 * "is this the desktop app" decisions (layout, analytics, data sources). Do
 * not read `window.api` directly and do not sniff the user agent elsewhere.
 */

import type {
  DesktopNativeAuth,
  DesktopNotifications,
  DesktopShellApi,
  DesktopStore,
  DesktopUpdater,
  DesktopWallet,
} from "@/types/desktop-shell";

interface DesktopShellWindow {
  readonly api?: unknown;
  readonly nativeAuth?: unknown;
  readonly notifications?: unknown;
  readonly updater?: unknown;
  readonly store?: unknown;
  readonly desktopWallet?: unknown;
}

const getShellWindow = (): DesktopShellWindow | null =>
  typeof window === "undefined" ? null : (window as DesktopShellWindow);

const isBridgeObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasBridgeMethod = (value: unknown, method: string): boolean =>
  isBridgeObject(value) && typeof value[method] === "function";

/**
 * True only inside 6529 Desktop: the shell API (`window.api.openExternal`)
 * and the native sign-in bridge (`window.nativeAuth.sessionLogin`) are both
 * present. Requiring two specific bridge methods keeps an unrelated
 * `window.api` (for example from a browser extension) from switching a web
 * visitor into desktop sign-in. Always false during server rendering.
 */
export function isDesktopShell(): boolean {
  const shellWindow = getShellWindow();
  return (
    shellWindow !== null &&
    hasBridgeMethod(shellWindow.api, "openExternal") &&
    hasBridgeMethod(shellWindow.nativeAuth, "sessionLogin")
  );
}

/** The Electron 6529 Desktop app's user agent contains "Electron". */
const hasElectronUserAgent = (): boolean =>
  typeof navigator !== "undefined" &&
  typeof navigator.userAgent === "string" &&
  navigator.userAgent.includes("Electron");

/**
 * True in any 6529 Desktop build: one that defines the desktop bridge, or the
 * Electron app, recognised by its user agent. The bridge-based build has no
 * "Electron" in its user agent. Never use this to decide whether to call the
 * bridge; use `isDesktopShell()` for that.
 */
export function isDesktopApp(): boolean {
  return isDesktopShell() || hasElectronUserAgent();
}

interface DesktopBridges {
  readonly api: DesktopShellApi;
  readonly nativeAuth: DesktopNativeAuth;
  readonly notifications: DesktopNotifications;
  readonly updater: DesktopUpdater;
  readonly store: DesktopStore;
}

function getBridge<K extends keyof DesktopBridges>(
  name: K
): DesktopBridges[K] | null {
  if (!isDesktopShell()) {
    return null;
  }
  const bridge = getShellWindow()?.[name];
  return isBridgeObject(bridge) ? (bridge as DesktopBridges[K]) : null;
}

/** Shell navigation, external links and deep links; null off the desktop. */
export const getDesktopShellApi = (): DesktopShellApi | null =>
  getBridge("api");

/** A pilot host must explicitly list each eligible Wave. */
export function getDesktopWavePilot(waveId: string) {
  const api = getDesktopShellApi();
  if (
    typeof api?.wavePilot !== "function" ||
    !Array.isArray(api.wavePilotWaves) ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
      waveId
    ) ||
    !api.wavePilotWaves.includes(waveId)
  ) {
    return null;
  }
  return api.wavePilot;
}

/** Native sign-in bridge; null off the desktop. */
export const getDesktopNativeAuth = (): DesktopNativeAuth | null =>
  getBridge("nativeAuth");

/** System notifications and the dock/taskbar badge; null off the desktop. */
export const getDesktopNotifications = (): DesktopNotifications | null =>
  getBridge("notifications");

/** Desktop app updates; null off the desktop. */
export const getDesktopUpdater = (): DesktopUpdater | null =>
  getBridge("updater");

/** Shell-owned key-value store; null off the desktop. */
export const getDesktopStore = (): DesktopStore | null => getBridge("store");

const DESKTOP_WALLET_METHODS = [
  "request",
  "cancel",
  "reopen",
  "status",
  "capabilities",
  "onStatusChange",
] as const;

/**
 * Wallet forwarding to the system browser; null off the desktop and in
 * desktop builds without it (the older Electron app among them).
 */
export function getDesktopWallet(): DesktopWallet | null {
  if (!isDesktopShell()) {
    return null;
  }
  const bridge = getShellWindow()?.desktopWallet;
  return DESKTOP_WALLET_METHODS.every((method) =>
    hasBridgeMethod(bridge, method)
  )
    ? (bridge as DesktopWallet)
    : null;
}
