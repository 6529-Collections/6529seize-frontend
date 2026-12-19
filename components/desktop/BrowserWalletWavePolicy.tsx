"use client";

import type { ReactNode } from "react";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t, tRich } from "@/i18n/messages";
import type { WaveSettingChange } from "@/lib/desktop/wallet-network/names";
import type { WavePolicyState } from "./useNetworkNames";

type Locale = ReturnType<typeof useBrowserLocale>;

/** A value from 6529 Network data, isolated from the text around it. */
const nameNode = (name: string) => <bdi key="name">{name}</bdi>;

const WAVE_CHANGE_KEYS = {
  name: "browserConnector.network.wave.name",
  postGroup: "browserConnector.network.wave.postGroup",
  adminDropDeletion: "browserConnector.network.wave.adminDropDeletion",
  linksDisabled: "browserConnector.network.wave.linksDisabled",
  repliesOpen: "browserConnector.network.wave.repliesOpen",
  repliesCollapsed: "browserConnector.network.wave.repliesCollapsed",
  slowMode: "browserConnector.network.wave.slowMode",
} as const;

/** A setting's value as the page says it. */
function waveSettingValue(
  locale: Locale,
  change: WaveSettingChange,
  value: WaveSettingChange["before"]
): string {
  switch (change.field) {
    case "postGroup":
    case "name":
      return String(value);
    case "slowMode":
      return typeof value === "number"
        ? slowModeText(locale, value)
        : t(locale, "browserConnector.network.wave.off");
    case "linksDisabled":
      return t(
        locale,
        value === true
          ? "browserConnector.network.wave.linksBlocked"
          : "browserConnector.network.wave.linksAllowed"
      );
    case "repliesOpen":
      return replyText(
        locale,
        value,
        "browserConnector.network.wave.repliesEveryone",
        "browserConnector.network.wave.repliesChat"
      );
    case "repliesCollapsed":
      return replyText(
        locale,
        value,
        "browserConnector.network.wave.repliesUnder",
        "browserConnector.network.wave.repliesInline"
      );
    case "adminDropDeletion":
      return t(
        locale,
        value === true
          ? "browserConnector.network.wave.on"
          : "browserConnector.network.wave.off"
      );
  }
}

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** Slow mode in the largest whole unit: hours, minutes or seconds. */
function slowModeText(locale: Locale, ms: number): string {
  if (ms % HOUR_MS === 0) {
    return t(locale, "browserConnector.network.wave.slowModeHours", {
      hours: formatDecimalString(locale, String(ms / HOUR_MS)),
    });
  }
  if (ms % MINUTE_MS === 0) {
    return t(locale, "browserConnector.network.wave.slowModeMinutes", {
      minutes: formatDecimalString(locale, String(ms / MINUTE_MS)),
    });
  }
  return t(locale, "browserConnector.network.wave.slowModeOn", {
    seconds: formatDecimalString(locale, String(ms / 1000)),
  });
}

/** A reply setting; null when the document holds none (6529.io keeps its own). */
function replyText(
  locale: Locale,
  value: WaveSettingChange["before"],
  onKey:
    | "browserConnector.network.wave.repliesEveryone"
    | "browserConnector.network.wave.repliesUnder",
  offKey:
    | "browserConnector.network.wave.repliesChat"
    | "browserConnector.network.wave.repliesInline"
): string {
  if (value === null) {
    return t(locale, "browserConnector.network.wave.notSet");
  }
  return t(locale, value === true ? onKey : offKey);
}

/**
 * For a wave settings change, show the document or access change once
 * the page has checked it against the wave on the Network. While it checks, or
 * when the wave changed since, the change does more than those settings or
 * no answer came, what it says instead. Only "changes" offers to sign.
 */
export default function BrowserWalletWavePolicy({
  locale,
  state,
  changes,
  alertClassName,
  retry,
}: {
  readonly locale: Locale;
  readonly state: WavePolicyState;
  readonly changes: readonly WaveSettingChange[];
  /** The page's red alert box. */
  readonly alertClassName: string;
  /** The page's "Check again" button, shown after a failed check. */
  readonly retry: ReactNode;
}) {
  if (state === "none") return null;
  if (state === "checking") {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.network.wave.checking")}
      </p>
    );
  }
  if (state === "changes") {
    return (
      <div className="tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm">
        <p className="tw-m-0 tw-text-iron-400">
          {changes[0]?.field === "postGroup"
            ? t(locale, "browserConnector.network.wave.adminOnly", {
                wave: formatDecimalString(
                  locale,
                  String(changes[0].waveVersion)
                ),
                group: formatDecimalString(
                  locale,
                  String(changes[0].groupVersion)
                ),
              })
            : t(locale, "browserConnector.network.wave.heading")}
        </p>
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-iron-100 [overflow-wrap:anywhere]">
          {changes.map((change) => (
            <li key={change.field}>
              {change.field === "postGroup" && /^0x0{64}$/i.test(change.before)
                ? tRich(locale, "browserConnector.network.wave.openChat", {
                    after: nameNode(change.after),
                  })
                : tRich(locale, WAVE_CHANGE_KEYS[change.field], {
                    before: nameNode(
                      waveSettingValue(locale, change, change.before)
                    ),
                    after: nameNode(
                      waveSettingValue(locale, change, change.after)
                    ),
                  })}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div role="alert" className={alertClassName}>
      <p className="tw-m-0">
        {t(locale, `browserConnector.network.wave.${state}`)}
      </p>
      {state === "unavailable" && retry}
    </div>
  );
}
