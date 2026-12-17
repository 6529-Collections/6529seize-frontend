"use client";

import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { isFinalStatus } from "@/lib/chain-identity/chainTx";
import { requestDrip } from "@/lib/chain-identity/drip";
import { identityHoldsMoney } from "@/lib/chain-identity/feePayer";
import {
  chainGateway,
  ChainGatewayError,
  type ChainIdentity,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import { chainErrorMessage } from "./chainErrorMessage";
import { CHAIN_HINT_CLASS, shortHex } from "./chainIdentityUi";

// This is a wallet-funding action. Never infer eligibility from a message
// about a key budget, a signed maximum or an unspecified refusal.
export function profileWalletShort(
  error: unknown,
  rule: number | null,
  wallet: Hex,
  identity: Partial<ChainIdentity>,
  paidByKey: boolean
) {
  const address = wallet.toLowerCase();
  return (
    error instanceof ChainGatewayError &&
    error.status === 422 &&
    error.code === "inadmissible" &&
    /^0x0305 FEE_UNCOVERED, detail 0(?:: |$)/.test(error.message) &&
    Number.isSafeInteger(rule) &&
    identityHoldsMoney(rule) === false &&
    /^0x(?!0{40}$)[0-9a-f]{40}$/.test(address) &&
    identity.wallets?.some((w) => w.toLowerCase() === address) === true &&
    (!paidByKey || identity.anchor?.toLowerCase() === address)
  );
}

const COPY = {
  waiting: "chainIdentity.profile.feeWaiting",
  included: "chainIdentity.profile.feeIncluded",
  final: "chainIdentity.profile.feeFinal",
  failed: "chainIdentity.profile.feeFailed",
  unknown: "chainIdentity.profile.feeUnknown",
  already: "chainIdentity.fees.dripAlready",
  limited: "chainIdentity.fees.dripLimited",
  unavailable: "chainIdentity.fees.dripUnavailable",
} as const satisfies Record<string, MessageKey>;

type Status = keyof typeof COPY;
const isId = (id: Hex | null): id is Hex =>
  typeof id === "string" && /^0x(?!0{64}$)[0-9a-f]{64}$/i.test(id);

function transferStatus(tx: ChainTxStatus | null): Status {
  if (!tx || tx.status === "pending") return "waiting";
  if (tx.status === "failed") return tx.final === true ? "failed" : "waiting";
  if (
    !Number.isSafeInteger(tx.height) ||
    (tx.height ?? 0) <= 0 ||
    (tx.result && (tx.result.name !== "OK" || Number(tx.result.code) !== 0))
  ) {
    return "unknown";
  }
  if (!isId(tx.block ?? null)) return "unknown";
  if (isFinalStatus(tx)) return "final";
  return tx.status === "in_block" ? "included" : "unknown";
}

function nextRead(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, 15_000);
    signal.addEventListener("abort", finish, { once: true });
  });
}

function canRead(signal: AbortSignal, end: number) {
  return !signal.aborted && Date.now() < end;
}

async function fundingSnapshot(id: Hex, signal: AbortSignal) {
  const tx = await chainGateway.getTx(id, signal).catch(() => undefined);
  const status: Status = tx === undefined ? "unknown" : transferStatus(tx);
  const stamp =
    status === "included" || status === "final"
      ? [status, tx?.height, tx?.block].join(":")
      : null;
  return { status, stamp };
}

/** Only reads repeat. Recheck inclusion, including disappearance, until final. */
async function followFunding(
  id: Hex,
  signal: AbortSignal,
  show: (status: Status) => void,
  refresh: () => void
) {
  let previous: string | null = null;
  const end = Date.now() + 600_000;
  for (let count = 0; count < 40 && canRead(signal, end); count++) {
    if (count > 0) await nextRead(signal);
    if (!canRead(signal, end)) break;
    if (document.visibilityState === "hidden") continue;
    const { status, stamp } = await fundingSnapshot(id, signal);
    if (signal.aborted) return;
    show(status);
    if (previous !== stamp) refresh();
    previous = stamp;
    if (status === "final" || status === "failed") return;
  }
  if (!signal.aborted) show("unknown");
}

export default function ProfileFeeRequest({
  wallet,
  config,
  refresh,
  onSigning,
  disabled,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly refresh: () => void;
  readonly onSigning: (value: boolean) => void;
  readonly disabled: boolean;
}) {
  const locale = useBrowserLocale();
  const notice = useRef<HTMLParagraphElement>(null);
  const active = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  useEffect(
    () => () => {
      active.current?.abort();
      onSigning(false);
    },
    [onSigning]
  );

  const ask = async () => {
    if (disabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    // Move focus before the wallet prompt disables and replaces its button.
    notice.current?.focus();
    setError(null);
    setSigning(true);
    onSigning(true);
    try {
      const outcome = await requestDrip(config, wallet, signal);
      if (signal.aborted) return;
      if (outcome.kind !== "sent") {
        setStatus(outcome.kind);
      } else if (isId(outcome.txId)) {
        setStatus("waiting");
        void followFunding(outcome.txId, signal, setStatus, refresh).catch(
          () => {
            if (!signal.aborted) setStatus("unknown");
          }
        );
      } else {
        setStatus("unknown");
      }
    } catch (cause) {
      if (!signal.aborted) {
        setError(
          chainErrorMessage(locale, cause) ??
            t(locale, "chainIdentity.action.declined")
        );
        active.current = null;
      }
    } finally {
      if (!signal.aborted) {
        onSigning(false);
        setSigning(false);
      }
    }
  };

  const feedback = signing ? t(locale, "chainIdentity.action.signing") : error;
  return (
    <div className="tw-mt-3 tw-space-y-2">
      {status === null && (
        <>
          <p role="alert" className="tw-m-0 tw-text-sm tw-text-error">
            {t(locale, "chainIdentity.error.FEE_UNCOVERED")}
          </p>
          <p id="profile-fee-request" className={CHAIN_HINT_CLASS}>
            {t(locale, "chainIdentity.profile.feeRequest", {
              wallet: shortHex(wallet),
            })}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={signing}
            disabled={disabled || signing}
            aria-describedby="profile-fee-request"
            onClick={() => void ask()}
          >
            {t(locale, "chainIdentity.fees.drip")}
          </Button>
        </>
      )}
      <p ref={notice} role="status" tabIndex={-1} className={CHAIN_HINT_CLASS}>
        {status ? t(locale, COPY[status]) : feedback}
      </p>
    </div>
  );
}
