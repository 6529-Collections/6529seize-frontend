"use client";

import "@/i18n/namespaces/provenance-governance";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { useId, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import type { Address, Hex, PublicClient } from "viem";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { formatInteger } from "@/i18n/format";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import { provenanceRegistryAbi } from "@/lib/provenance-core/abi/provenanceRegistry";
import type { Action } from "@/lib/provenance-core/actions";
import { defaultTxServices } from "@/lib/provenance-core/config/chains";
import { presetFor } from "@/lib/provenance-site/networks";
import type { RegistryPin } from "@/lib/provenance-core/config/registries";
import {
  checkBeforeSigning,
  decodeGovernanceSafeTx,
  GovernanceCheckError,
  proposeToTxService,
  SafeTxSignatureError,
  type CheckedSafeTx,
  type DecodedCall,
  type Eip1193Provider,
  type GovernanceCheck,
  type GovernanceSafeTx,
} from "@/lib/provenance-core/governance";
import {
  errorText,
  signingProblems,
  type SigningProblem,
} from "@/lib/provenance-governance/checks";
import { formatArg } from "@/lib/provenance-governance/forms";
import {
  isUserRejection,
  signWithWallet,
} from "@/lib/provenance-governance/wallet";
import { CARD, ERROR_TEXT, HINT, INPUT, LABEL, MONO, PRIMARY } from "./ui";

export type SimResult = {
  ok: boolean;
  gas: bigint;
  reason?: string | undefined;
};

const WARNING_KEYS: Partial<Record<Action["kind"], MessageKey>> = {
  freeze: "provenance.governance.warning.freeze",
  declareSuccessor: "provenance.governance.warning.declareSuccessor",
  transferOwnership: "provenance.governance.warning.transferOwnership",
  acceptOwnership: "provenance.governance.warning.acceptOwnership",
  deleteVersion: "provenance.governance.warning.delete",
  deleteVersions: "provenance.governance.warning.delete",
  deleteSubject: "provenance.governance.warning.delete",
  setPublisher: "provenance.governance.warning.setPublisher",
};

function simMessage(locale: SupportedLocale, sim: SimResult): string {
  if (sim.ok)
    return t(locale, "provenance.governance.simulate.ok", {
      gas: formatInteger(locale, Number(sim.gas)),
    });
  return t(locale, "provenance.governance.simulate.fail", {
    reason: sim.reason ?? "",
  });
}

function problemText(
  locale: SupportedLocale,
  { key, ...values }: SigningProblem
): string {
  return t(locale, key, values);
}

function argNames(functionName: string): string[] {
  const item = provenanceRegistryAbi.find(
    (x) => x.type === "function" && x.name === functionName
  );
  return item?.type === "function" ? item.inputs.map((p) => p.name) : [];
}

function DecodedCalls({ calls }: { calls: DecodedCall[] }) {
  return (
    <ol className="tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-pl-5">
      {calls.map((c, k) => {
        const names = argNames(c.functionName);
        return (
          <li
            key={`${c.functionName}-${k}`}
            className="tw-text-sm tw-text-iron-100"
          >
            <span className="tw-font-mono tw-text-iron-50">
              {c.functionName}
            </span>
            <ul className="tw-m-0 tw-mt-1 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
              {c.args.map((v, n) => (
                <li key={names[n] ?? n} className={MONO}>
                  <span className="tw-text-iron-400">{`${names[n] ?? "arg"}: `}</span>
                  {formatArg(v)}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

function ProposePanel({
  pin,
  g,
  signer,
  signature,
}: {
  pin: RegistryPin;
  g: GovernanceSafeTx;
  signer: Address;
  signature: Hex;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  const [serviceUrl, setServiceUrl] = useState(
    defaultTxServices[pin.chainId as keyof typeof defaultTxServices] ??
      presetFor(pin.chainId)?.safeTxService ??
      ""
  );
  const [apiKey, setApiKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [post, setPost] = useState<{
    busy?: boolean;
    done?: boolean;
    error?: string;
  }>({});

  const propose = async () => {
    setPost({ busy: true });
    try {
      await proposeToTxService({
        serviceUrl,
        pin,
        g,
        sender: signer,
        signature,
        ...(apiKey === "" ? {} : { apiKey }),
        origin: "6529.io provenance governance",
      });
      setPost({ done: true });
    } catch (e) {
      setPost({ error: errorText(e) });
    }
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <h4 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
        {t(locale, "provenance.governance.post.heading")}
      </h4>
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={`${id}-svc`} className={LABEL}>
          {t(locale, "provenance.governance.post.serviceUrl")}
        </label>
        <input
          id={`${id}-svc`}
          className={`${INPUT} tw-font-mono`}
          value={serviceUrl}
          onChange={(e) => setServiceUrl(e.target.value)}
          spellCheck={false}
        />
      </div>
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={`${id}-key`} className={LABEL}>
          {t(locale, "provenance.governance.post.apiKey")}
        </label>
        <input
          id={`${id}-key`}
          type="password"
          autoComplete="off"
          className={`${INPUT} tw-font-mono`}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          aria-describedby={`${id}-key-hint`}
        />
        <p id={`${id}-key-hint`} className={`${HINT} tw-m-0`}>
          {t(locale, "provenance.governance.post.apiKeyHint")}
        </p>
      </div>
      <label className="tw-flex tw-items-start tw-gap-2 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          className="tw-mt-1"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        {t(locale, "provenance.governance.post.confirm", { url: serviceUrl })}
      </label>
      <div>
        <button
          type="button"
          className={PRIMARY}
          onClick={propose}
          disabled={!confirmed || post.busy === true || post.done === true}
        >
          {t(
            locale,
            post.busy === true
              ? "provenance.governance.post.running"
              : "provenance.governance.post.button"
          )}
        </button>
      </div>
      {post.done === true ? (
        <p className="tw-m-0 tw-text-sm tw-text-success">
          {t(locale, "provenance.governance.post.done", {
            nonce: g.tx.nonce.toString(),
          })}
        </p>
      ) : null}
      {post.error === undefined ? null : (
        <p role="alert" className={ERROR_TEXT}>
          {t(locale, "provenance.governance.post.error", {
            reason: post.error,
          })}
        </p>
      )}
    </div>
  );
}

function SignPanel({
  pin,
  g,
  client,
  check,
  setCheck,
}: {
  pin: RegistryPin;
  g: GovernanceSafeTx;
  client: PublicClient;
  check: GovernanceCheck | undefined;
  setCheck: (check: GovernanceCheck) => void;
}) {
  const locale = useBrowserLocale();
  const { connector } = useAccount();
  const { address, seizeConnect } = useSeizeConnectContext();
  // The signature and the copy of the SafeTx it signs, as signCheckedSafeTx returned them.
  const [signed, setSigned] = useState<{
    signature: Hex;
    checked: CheckedSafeTx;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const signer = address as Address | undefined;

  // The checks run first without the wallet, so a blocked SafeTx never asks the wallet to switch
  // chains. signWithWallet then checks again and signs only the SafeTx it checked.
  const sign = async () => {
    if (signer === undefined) return;
    setBusy(true);
    setError(undefined);
    setSigned(undefined);
    try {
      const c = await checkBeforeSigning(client, pin, signer, g);
      setCheck(c);
      if (c.problems.length === 0) {
        const provider = (await connector?.getProvider()) as
          | Eip1193Provider
          | undefined;
        if (provider === undefined)
          throw new Error(
            t(locale, "provenance.governance.wallet.unavailable")
          );
        const result = await signWithWallet(client, provider, signer, pin, g);
        setCheck(result.check);
        setSigned({
          signature: result.signature,
          checked: result.check.checked,
        });
      }
    } catch (e) {
      if (e instanceof GovernanceCheckError) setCheck(e.check);
      else if (e instanceof SafeTxSignatureError)
        setError(
          t(locale, "provenance.governance.sign.badSignature", {
            reason: e.message,
          })
        );
      else
        setError(
          isUserRejection(e)
            ? t(locale, "provenance.governance.sign.rejected")
            : t(locale, "provenance.governance.sign.error", {
                reason: errorText(e),
              })
        );
    } finally {
      setBusy(false);
    }
  };

  const problems = check === undefined ? [] : signingProblems(check, pin, g);
  return (
    <div
      className="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-3"
      aria-live="polite"
    >
      {signer === undefined ? (
        <div>
          <button type="button" className={PRIMARY} onClick={seizeConnect}>
            {t(locale, "provenance.governance.wallet.connect")}
          </button>
        </div>
      ) : (
        <>
          <p className="tw-m-0 tw-text-xs tw-text-iron-300">
            {t(locale, "provenance.governance.wallet.signer", {
              address: signer,
            })}
          </p>
          <div>
            <button
              type="button"
              className={PRIMARY}
              onClick={sign}
              disabled={busy}
            >
              {t(
                locale,
                busy
                  ? "provenance.governance.sign.running"
                  : "provenance.governance.sign.button"
              )}
            </button>
          </div>
        </>
      )}
      {problems.length > 0 ? (
        <div role="alert" className="tw-text-sm tw-text-error">
          <p className="tw-m-0">
            {t(locale, "provenance.governance.sign.blocked")}
          </p>
          <ul className="tw-m-0 tw-pl-5">
            {problems.map((p, i) => (
              <li key={`${p.key}-${i}`}>{problemText(locale, p)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {check?.nonce === "queued" ? (
        <p className="tw-m-0 tw-text-xs tw-text-iron-300">
          {t(locale, "provenance.governance.sign.queued", {
            nonce: g.tx.nonce.toString(),
            current: check.safeNonce.toString(),
          })}
        </p>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      )}
      {signed === undefined ? null : (
        <>
          <p className="tw-m-0 tw-text-sm tw-text-success">
            {t(locale, "provenance.governance.sign.done", {
              hash: signed.checked.safeTxHash,
            })}
          </p>
          <span className={MONO}>{signed.signature}</span>
          <ProposePanel
            pin={signed.checked.pin}
            g={signed.checked.safeTx}
            signer={signed.checked.signer}
            signature={signed.signature}
          />
        </>
      )}
    </div>
  );
}

/** The SafeTx's calls decoded from its own calldata, or why they do not decode. */
type Decoding =
  | { calls: DecodedCall[]; error?: undefined }
  | { calls: []; error: string };

function decodeCalls(pin: RegistryPin, g: GovernanceSafeTx): Decoding {
  try {
    return { calls: decodeGovernanceSafeTx(pin, g.tx) };
  } catch (e) {
    return { calls: [], error: errorText(e) };
  }
}

export default function SafeTxCard({
  pin,
  g,
  index,
  count,
  client,
  sim,
}: {
  pin: RegistryPin;
  g: GovernanceSafeTx;
  index: number;
  count: number;
  client: PublicClient;
  sim?: SimResult | undefined;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  // The latest check. Once there is one, the calls and hash shown are the ones it checked.
  const [check, setCheck] = useState<GovernanceCheck>();
  // The risk, the warnings and the calls shown all come from the calldata whose hash is signed,
  // never from the actions the SafeTx was built from. Calldata that does not decode shows as high
  // impact, and the checks block signing it.
  const decoding = useMemo(() => decodeCalls(pin, g), [pin, g]);
  const decoded = decoding.calls;
  const high =
    decoding.error !== undefined || decoded.some((c) => c.risk === "high");
  // A batch can grant a publisher key, so warn for every high-impact call it holds, once each.
  const warnings = [
    ...new Set(
      decoded
        .filter((c) => c.risk === "high")
        .map((c) => WARNING_KEYS[c.action.kind])
        .filter((k): k is MessageKey => k !== undefined)
    ),
  ];
  const simText = sim === undefined ? undefined : simMessage(locale, sim);

  return (
    <article
      className={`${CARD} tw-flex tw-flex-col tw-gap-3 ${high ? "tw-border-error/60" : ""}`}
      aria-labelledby={`${id}-heading`}
      data-testid="governance-safetx"
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <h3
          id={`${id}-heading`}
          className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50"
        >
          {t(locale, "provenance.governance.safeTx.heading", {
            index: index + 1,
            count,
          })}
        </h3>
        <span
          className={`tw-rounded-full tw-border tw-border-solid tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold ${high ? "tw-border-error tw-text-error" : "tw-border-iron-600 tw-text-iron-300"}`}
        >
          {t(
            locale,
            high
              ? "provenance.governance.safeTx.high"
              : "provenance.governance.safeTx.normal"
          )}
        </span>
        <span className="tw-text-xs tw-text-iron-400">
          {t(locale, "provenance.governance.safeTx.nonce", {
            nonce: g.tx.nonce.toString(),
          })}
        </span>
      </div>
      {warnings.map((warning) => (
        <p
          key={warning}
          role="note"
          className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-error/50 tw-bg-error/10 tw-p-3 tw-text-sm tw-text-iron-50"
        >
          {t(locale, warning)}
        </p>
      ))}
      {decoding.error === undefined ? (
        <>
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {g.tx.operation === 1
              ? t(locale, "provenance.governance.safeTx.batch", {
                  count: decoded.length,
                })
              : t(locale, "provenance.governance.safeTx.direct")}
          </p>
          <DecodedCalls calls={check?.decoded ?? decoded} />
        </>
      ) : (
        <p role="alert" className={ERROR_TEXT}>
          {t(locale, "provenance.governance.safeTx.undecodable", {
            reason: decoding.error,
          })}
        </p>
      )}
      <div className="tw-flex tw-flex-col tw-gap-1">
        <span className="tw-text-xs tw-font-semibold tw-text-iron-400">
          {t(locale, "provenance.governance.safeTx.hash")}
        </span>
        <span className={MONO}>{check?.checked.safeTxHash ?? g.hash}</span>
        <span className={HINT}>
          {t(locale, "provenance.governance.safeTx.hashHint")}
        </span>
      </div>
      {simText === undefined ? null : (
        <p
          className={`tw-m-0 tw-text-sm ${sim?.ok === true ? "tw-text-success" : "tw-text-error"}`}
          data-testid="governance-sim"
        >
          {simText}
        </p>
      )}
      <SignPanel
        pin={pin}
        g={g}
        client={client}
        check={check}
        setCheck={setCheck}
      />
    </article>
  );
}
