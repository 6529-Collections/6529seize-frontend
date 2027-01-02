"use client";

import { useRef, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type {
  E2eeConversation,
  E2eeEngine,
  E2eePqKeyChange,
  E2eePqState,
  E2eeUntrustedDevice,
} from "@/lib/e2ee/types";
import { formatE2eeWallet, getMemberName } from "../e2eeFormat";
import { ownKeyChangeKey } from "../pq/E2eePqOwnKeyChange";
import {
  E2eePqPersonKeyChanges,
  OTHER_KEY_CHANGE,
  pendingKeyChanges,
} from "../pq/E2eePqPersonKeyChanges";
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

const NEW_KEY: E2eeUntrustedDevice["reason"] = "pq-new-key";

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

/** The person's key change waiting for an accept (`needsAccept`), if any. */
const keyChangeOf = (
  device: E2eeUntrustedDevice,
  pq: E2eePqState | null
): E2eePqKeyChange | null =>
  pq?.needsAccept.find((item) => item.profileId === device.profileId) ?? null;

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
  const accept = keyChangeOf(device, pq);
  if (self) {
    return accept ? ownKeyChangeKey(accept) : "e2ee.pq.banner.replacedSelf";
  }
  return accept ? OTHER_KEY_CHANGE[accept.reason] : "e2ee.pq.banner.newKey";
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

/**
 * A person's devices that only wait (for them) offer nothing to do here,
 * nor does a new key this device has not read yet (no key to name).
 */
const hasActions = (
  device: E2eeUntrustedDevice,
  pq: E2eePqState | null
): boolean => {
  if (device.reason === NEW_KEY) {
    return keyChangeOf(device, pq) !== null;
  }
  return (
    device.reason !== "pq-unapproved" && device.reason !== "pq-not-enrolled"
  );
};

/**
 * Add device and Ignore (wallet reasons), or Accept and Ignore of the new
 * post-quantum key the banner shows (the person's key change, not one
 * device).
 */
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
  const newKey = device.reason === NEW_KEY;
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
  if (device.reason === NEW_KEY) {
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
 * waits for "Accept". "Ignore" keeps the device out, or, on a new key,
 * hides that person's key change until their key changes again. A member's
 * key change with no new device of theirs to show here (their devices are
 * all in this chat) gets its own banner (contract v1.6 section 14).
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

  const deviceBanners = bannersOf(conversation.untrustedDevices);
  // Members whose key change no device banner here already offers.
  const offered = new Set(
    deviceBanners
      .filter((device) => device.reason === NEW_KEY)
      .map((device) => device.profileId)
  );
  const keyChangePeople = pendingKeyChanges(
    pq?.needsAccept ?? [],
    conversation.members
      .map((item) => item.profileId)
      .filter((profileId) => !offered.has(profileId)),
    selfProfileId
  ).map((change) => change.profileId);

  if (deviceBanners.length === 0 && keyChangePeople.length === 0) {
    return null;
  }

  const run = (device: E2eeUntrustedDevice, decision: Decision) => {
    const keyChange =
      device.reason === NEW_KEY ? keyChangeOf(device, pq) : null;
    if (keyChange) {
      // Exactly the key the banner shows (v1.3 11.7), for the person.
      return decision === "accept"
        ? engine.acceptPqKey(keyChange.profileId, keyChange.enrolmentId)
        : engine.ignorePqKey(keyChange.profileId, keyChange.enrolmentId);
    }
    if (decision === "accept") {
      return Promise.resolve();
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
      <E2eePqPersonKeyChanges
        engine={engine}
        profileIds={keyChangePeople}
        selfProfileId={selfProfileId}
        nameOf={(profileId) =>
          getMemberName(locale, conversation.members, profileId, selfProfileId)
        }
      />
      {deviceBanners.map((device) => {
        const self = device.profileId === selfProfileId;
        const name = getMemberName(
          locale,
          conversation.members,
          device.profileId,
          selfProfileId
        );
        const pqReason = isPqReason(device.reason);
        const actionable = hasActions(device, pq);
        const help = actionable ? helpKey(device, self) : null;
        return (
          <E2eeBanner
            key={device.deviceKey}
            tone={device.reason === "pq-unapproved" ? "info" : "warning"}
            action={
              actionable ? (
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
                {t(locale, help, { name })}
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
