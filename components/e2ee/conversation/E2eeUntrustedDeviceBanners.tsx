"use client";

import { useRef, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import type {
  E2eeConversation,
  E2eeEngine,
  E2eePqState,
  E2eeUntrustedDevice,
} from "@/lib/e2ee/types";
import { formatE2eeWallet, getMemberName } from "../e2eeFormat";
import { useE2eePqState } from "../pq/useE2eePq";
import { E2eeBanner } from "../ui/E2eeBanner";

interface E2eeUntrustedDeviceBannersProps {
  readonly conversation: E2eeConversation;
  readonly engine: E2eeEngine;
  readonly selfProfileId: string | null;
}

type Decision = "add" | "ignore" | "accept";

interface Pending {
  readonly deviceKey: string;
  readonly decision: Decision;
}

const isPqReason = (reason: E2eeUntrustedDevice["reason"]): boolean =>
  reason.startsWith("pq-");

const messageKey = (device: E2eeUntrustedDevice, self: boolean): MessageKey => {
  if (device.reason === "unverified") {
    return self
      ? "e2ee.banner.untrustedUnverifiedSelf"
      : "e2ee.banner.untrustedUnverified";
  }
  return self
    ? "e2ee.banner.untrustedNewWalletSelf"
    : "e2ee.banner.untrustedNewWallet";
};

/** What a post-quantum reason says (D258(b)), for the person or for you. */
function pqMessageKey(
  device: E2eeUntrustedDevice,
  self: boolean,
  pq: E2eePqState | null
): MessageKey {
  if (device.reason === "pq-unapproved") {
    return self ? "e2ee.pq.banner.unapprovedSelf" : "e2ee.pq.banner.unapproved";
  }
  if (device.reason === "pq-not-enrolled") {
    return self
      ? "e2ee.pq.banner.notEnrolledSelf"
      : "e2ee.pq.banner.notEnrolled";
  }
  if (self) {
    return "e2ee.pq.banner.newKeySelf";
  }
  const accept = pq?.needsAccept.find(
    (item) => item.profileId === device.profileId
  );
  if (accept?.reason === "late") {
    return "e2ee.pq.banner.late";
  }
  return accept?.reason === "replaced"
    ? "e2ee.pq.banner.replaced"
    : "e2ee.pq.banner.newKey";
}

/**
 * One banner per person and post-quantum reason: approving a key or a
 * person's device settles all of their devices waiting for the same thing.
 */
function bannersOf(
  devices: readonly E2eeUntrustedDevice[]
): E2eeUntrustedDevice[] {
  const seen = new Set<string>();
  return devices.filter((device) => {
    if (!isPqReason(device.reason)) {
      return true;
    }
    const key = `${device.profileId}\n${device.reason}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function DecisionButton({
  label,
  ariaLabel,
  decision,
  device,
  pending,
  onDecide,
}: {
  readonly label: string;
  readonly ariaLabel: string;
  readonly decision: Decision;
  readonly device: E2eeUntrustedDevice;
  readonly pending: Pending | null;
  readonly onDecide: (device: E2eeUntrustedDevice, decision: Decision) => void;
}) {
  return (
    <Button
      variant="secondary"
      size="xs"
      loading={
        pending?.deviceKey === device.deviceKey && pending.decision === decision
      }
      disabled={pending !== null}
      onClick={() => onDecide(device, decision)}
      aria-label={ariaLabel}
    >
      {label}
    </Button>
  );
}

/** A person's devices that only wait (for them) offer nothing to do here. */
const hasActions = (device: E2eeUntrustedDevice): boolean =>
  device.reason !== "pq-unapproved" && device.reason !== "pq-not-enrolled";

/** Add device (wallet reasons) or Accept (a new post-quantum key), and Ignore. */
function BannerActions({
  device,
  name,
  pending,
  onDecide,
}: {
  readonly device: E2eeUntrustedDevice;
  readonly name: string;
  readonly pending: Pending | null;
  readonly onDecide: (device: E2eeUntrustedDevice, decision: Decision) => void;
}) {
  const locale = useBrowserLocale();
  const wallet = formatE2eeWallet(device.wallet);
  const newKey = device.reason === "pq-new-key";
  const shared = { device, pending, onDecide };
  return (
    <>
      {newKey ? (
        <DecisionButton
          {...shared}
          decision="accept"
          label={t(locale, "e2ee.pq.banner.accept")}
          ariaLabel={t(locale, "e2ee.pq.banner.acceptAria", { name })}
        />
      ) : (
        <DecisionButton
          {...shared}
          decision="add"
          label={t(locale, "e2ee.banner.addDevice")}
          ariaLabel={t(locale, "e2ee.banner.addDeviceAria", { wallet })}
        />
      )}
      <DecisionButton
        {...shared}
        decision="ignore"
        label={t(locale, "e2ee.banner.ignoreDevice")}
        ariaLabel={
          newKey
            ? t(locale, "e2ee.pq.banner.ignoreAria", { name })
            : t(locale, "e2ee.banner.ignoreDeviceAria", { wallet })
        }
      />
    </>
  );
}

/** The line under the message: when to add, or when to accept. */
function helpKey(
  device: E2eeUntrustedDevice,
  self: boolean
): MessageKey | null {
  if (device.reason === "pq-new-key") {
    return self ? "e2ee.pq.banner.acceptHelpSelf" : "e2ee.pq.banner.acceptHelp";
  }
  return isPqReason(device.reason) ? null : "e2ee.banner.untrustedHelp";
}

/**
 * Members' devices that were not added automatically: signed by a wallet
 * not yet trusted for that person (trust on first use), or a contract-wallet
 * signature that could not be checked here, where "Add device" trusts the
 * wallet and adds the device. Under post-quantum device approval (D258(b))
 * a device waits for its owner's approval, or for the owner to turn
 * protection on, with nothing to do here; a person's new post-quantum key
 * waits for "Accept". "Ignore" keeps the device out.
 */
export function E2eeUntrustedDeviceBanners({
  conversation,
  engine,
  selfProfileId,
}: E2eeUntrustedDeviceBannersProps) {
  const locale = useBrowserLocale();
  const pq = useE2eePqState(engine);
  // One decision at a time across all banners; the ref also blocks a second
  // click that lands before React re-renders the disabled buttons.
  const inFlight = useRef(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  if (conversation.untrustedDevices.length === 0) {
    return null;
  }

  const run = (device: E2eeUntrustedDevice, decision: Decision) => {
    if (decision === "accept") {
      return engine.acceptPqKey(device.profileId);
    }
    return decision === "add"
      ? engine.trustDevice(device.deviceKey)
      : engine.ignoreDevice(device.deviceKey);
  };

  const decide = async (device: E2eeUntrustedDevice, decision: Decision) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending({ deviceKey: device.deviceKey, decision });
    setFailedKey(null);
    try {
      await run(device, decision);
    } catch {
      setFailedKey(device.deviceKey);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };

  return (
    <div className="tw-flex tw-flex-shrink-0 tw-flex-col tw-gap-2 tw-px-4 tw-pt-2">
      {bannersOf(conversation.untrustedDevices).map((device) => {
        const self = device.profileId === selfProfileId;
        const name = getMemberName(
          locale,
          conversation.members,
          device.profileId,
          selfProfileId
        );
        const pqReason = isPqReason(device.reason);
        const help = helpKey(device, self);
        return (
          <E2eeBanner
            key={device.deviceKey}
            tone={device.reason === "pq-unapproved" ? "info" : "warning"}
            action={
              hasActions(device) ? (
                <BannerActions
                  device={device}
                  name={name}
                  pending={pending}
                  onDecide={(target, decision) => void decide(target, decision)}
                />
              ) : null
            }
          >
            {pqReason ? (
              <span>{t(locale, pqMessageKey(device, self, pq), { name })}</span>
            ) : (
              <span title={device.wallet}>
                {t(locale, messageKey(device, self), {
                  name,
                  wallet: formatE2eeWallet(device.wallet),
                })}
              </span>
            )}
            {help ? (
              <span className="tw-mt-1 tw-block tw-text-xs tw-opacity-80">
                {t(locale, help)}
              </span>
            ) : null}
            {failedKey === device.deviceKey ? (
              <span role="alert" className="tw-mt-1 tw-block tw-text-rose-200">
                {t(locale, "e2ee.banner.deviceActionFailed")}
              </span>
            ) : null}
          </E2eeBanner>
        );
      })}
    </div>
  );
}
