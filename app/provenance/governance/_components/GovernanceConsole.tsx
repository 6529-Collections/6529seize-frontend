"use client";

import "@/i18n/namespaces/provenance-governance";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useEffect, useMemo, useState } from "react";
import type { Address, PublicClient } from "viem";
import type { Action } from "@/lib/provenance-core/actions";
import { describeAction } from "@/lib/provenance-core/actions";
import {
  makeClient,
  pinnedRpcUrl,
} from "@/lib/provenance-governance/browserClient";
import { publicRpc } from "@/lib/provenance-core/config/chains";
import {
  registryPins,
  type RegistryPin,
} from "@/lib/provenance-core/config/registries";
import {
  buildGovernanceSafeTxs,
  type GovernanceSafeTx,
} from "@/lib/provenance-core/governance";
import { provenanceRegistryAbi } from "@/lib/provenance-core/abi/provenanceRegistry";
import { errorText } from "@/lib/provenance-governance/checks";
import { isTestChain, presetFor } from "@/lib/provenance-site/networks";
import CallForm from "./CallForm";
import ChainStatePanel from "./ChainStatePanel";
import ProfileRegistrations from "./ProfileRegistrations";
import SafeTxList from "./SafeTxList";
import {
  BUTTON,
  CARD,
  ERROR_TEXT,
  HINT,
  INPUT,
  LABEL,
  MONO,
  PRIMARY,
  sameAddress,
  tr,
} from "./ui";
import { useChainState } from "./useChainState";

// The package pins the registries a Safe may govern; earlier test registries are not among them.
const DEFAULT_PIN = registryPins[0];

/** A registry named in the page's address, as the deploy wizard links to it. */
export interface RequestedRegistry {
  readonly chainId: number;
  readonly registry: Address;
  /** The endpoint from the link, used only on a chain the provenance pages do not name. */
}

/**
 * The endpoint the page reads a chain through. On a named network it is the page's own endpoint,
 * whatever a link says, so a link cannot choose the node that answers the checks before signing.
 */
function endpointFor(chainId: number): string | null {
  if (chainId === 11155111) return publicRpc[11155111];
  return presetFor(chainId)?.rpcUrl ?? null;
}

function pinnedMatch(r: RequestedRegistry): RegistryPin | undefined {
  return registryPins.find(
    (p) => p.chainId === r.chainId && sameAddress(p.registry, r.registry)
  );
}

type Requested =
  | { status: "none" }
  | { status: "loading" }
  | { status: "error"; reason: string }
  /** A chain the page names no endpoint for: a link cannot choose the node that answers. */
  | { status: "unsupported" }
  | { status: "ready"; pin: RegistryPin; rpcUrl: string };

/**
 * Reads the owner of a registry named in the link. Its owner is taken as the Safe to govern it:
 * the checks before signing then confirm, at the newest block, that the registry runs a known
 * build, that the Safe still owns it and that the signer is one of the Safe's owners.
 */
async function readRequested(
  chainId: number,
  registry: Address,
  rpcUrl: string
): Promise<Requested> {
  try {
    const client = makeClient(chainId, rpcUrl, { blockTag: "latest" });
    const owner = await client.readContract({
      address: registry,
      abi: provenanceRegistryAbi,
      functionName: "owner",
    });
    return {
      status: "ready",
      rpcUrl,
      pin: {
        chainId,
        registry,
        safe: owner,
        name: tr("provenance.governance.registry.requested"),
      },
    };
  } catch (e) {
    return { status: "error", reason: errorText(e) };
  }
}

function useRequested(requested: RequestedRegistry | null): Requested {
  const chainId = requested?.chainId;
  const registry = requested?.registry;
  const listed =
    chainId !== undefined &&
    registry !== undefined &&
    pinnedMatch({ chainId, registry }) !== undefined;
  const rpcUrl = chainId === undefined ? null : endpointFor(chainId);
  const key = `${chainId ?? ""}|${registry ?? ""}|${rpcUrl ?? ""}`;
  // A result belongs to the link it was read for; another link shows "loading" until it settles.
  const [settled, setSettled] = useState<{ key: string; state: Requested }>();
  useEffect(() => {
    if (chainId === undefined || registry === undefined) return;
    if (listed || rpcUrl === null) return;
    let live = true;
    const read = async () => {
      const state = await readRequested(chainId, registry, rpcUrl);
      if (live) setSettled({ key, state });
    };
    void read();
    return () => {
      live = false;
    };
  }, [chainId, registry, listed, rpcUrl, key]);
  if (chainId === undefined || registry === undefined || listed)
    return { status: "none" };
  if (rpcUrl === null) return { status: "unsupported" };
  return settled?.key === key ? settled.state : { status: "loading" };
}

function RequestedOption({
  requested,
  state,
  checked,
  onPick,
}: {
  requested: RequestedRegistry;
  state: Requested;
  checked: boolean;
  onPick: (p: RegistryPin) => void;
}) {
  const locale = useBrowserLocale();
  if (state.status === "none") return null;
  if (state.status === "loading")
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "provenance.governance.registry.requestedLoading")}
      </p>
    );
  if (state.status === "unsupported")
    return (
      <p role="alert" className={ERROR_TEXT}>
        {t(locale, "provenance.governance.registry.unsupported", {
          chainId: requested.chainId,
        })}
      </p>
    );
  if (state.status === "error")
    return (
      <p role="alert" className={ERROR_TEXT}>
        {t(locale, "provenance.governance.registry.requestedError", {
          address: requested.registry,
          chainId: requested.chainId,
          reason: state.reason,
        })}
      </p>
    );
  const { pin } = state;
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <label className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3">
        <input
          type="radio"
          name="registry"
          className="tw-mt-1"
          checked={checked}
          onChange={() => onPick(pin)}
        />
        <span className="tw-flex tw-min-w-0 tw-flex-col">
          <span className="tw-text-sm tw-font-medium tw-text-iron-50">
            {t(locale, "provenance.governance.registry.requested")}
          </span>
          <span className={MONO}>{pin.registry}</span>
          <span className="tw-text-xs tw-text-iron-300">
            {t(locale, "provenance.governance.registry.requestedDetail", {
              chainId: pin.chainId,
              safe: pin.safe,
            })}
          </span>
          <span className="tw-text-xs tw-text-iron-400">
            {t(locale, "provenance.governance.registry.endpoint", {
              host: new URL(state.rpcUrl).host,
            })}
          </span>
        </span>
      </label>
      <p
        role="note"
        className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-yellow-500/40 tw-bg-yellow-500/10 tw-p-3 tw-text-sm tw-text-yellow-100"
      >
        {t(locale, "provenance.governance.registry.requestedCaution")}
      </p>
    </div>
  );
}

function RegistryPicker({
  pin,
  onPick,
  requested,
  requestedState,
}: {
  pin: RegistryPin;
  onPick: (p: RegistryPin) => void;
  requested: RequestedRegistry | null;
  requestedState: Requested;
}) {
  const locale = useBrowserLocale();
  return (
    <fieldset className={`${CARD} tw-m-0 tw-flex tw-flex-col tw-gap-3`}>
      <legend className="tw-px-1 tw-text-sm tw-font-semibold tw-text-iron-100">
        {t(locale, "provenance.governance.registry.legend")}
      </legend>
      {requested === null ? null : (
        <RequestedOption
          requested={requested}
          state={requestedState}
          checked={
            requestedState.status === "ready" &&
            requestedState.pin.chainId === pin.chainId &&
            sameAddress(requestedState.pin.registry, pin.registry)
          }
          onPick={onPick}
        />
      )}
      {registryPins.map((p) => (
        <label
          key={p.registry}
          className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3"
        >
          <input
            type="radio"
            name="registry"
            className="tw-mt-1"
            checked={
              p.chainId === pin.chainId && sameAddress(p.registry, pin.registry)
            }
            onChange={() => onPick(p)}
          />
          <span className="tw-flex tw-min-w-0 tw-flex-col">
            <span className="tw-text-sm tw-font-medium tw-text-iron-50">
              {p.name}
            </span>
            {isTestChain(p.chainId) ? (
              <span className="tw-text-xs tw-text-iron-300">
                {t(locale, "provenance.governance.registry.testPin", {
                  network: presetFor(p.chainId)?.name ?? String(p.chainId),
                })}
              </span>
            ) : null}
            <span className={MONO}>{p.registry}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function CallList({
  calls,
  onRemove,
}: {
  calls: Action[];
  onRemove: (index: number) => void;
}) {
  const locale = useBrowserLocale();
  if (calls.length === 0)
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "provenance.governance.calls.empty")}
      </p>
    );
  return (
    <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-2 tw-pl-5">
      {calls.map((a, i) => (
        <li key={`${a.kind}-${i}`} className="tw-text-sm tw-text-iron-100">
          <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <span className="tw-break-all">{describeAction(a)}</span>
            <button
              type="button"
              className={BUTTON}
              aria-label={t(locale, "provenance.governance.calls.remove", {
                index: i + 1,
              })}
              onClick={() => onRemove(i)}
            >
              ×
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function GovernanceConsole({
  requested = null,
}: {
  requested?: RequestedRegistry | null;
}) {
  const locale = useBrowserLocale();
  const requestedState = useRequested(requested);
  const [picked, setPicked] = useState<RegistryPin>(
    (requested === null ? undefined : pinnedMatch(requested)) ?? DEFAULT_PIN!
  );
  // A registry from the link is shown once its owner is read, until another is picked.
  const [pickedByHand, setPickedByHand] = useState(false);
  const pin =
    !pickedByHand && requestedState.status === "ready"
      ? requestedState.pin
      : picked;
  const requestedRpc =
    requestedState.status === "ready" &&
    sameAddress(requestedState.pin.registry, pin.registry) &&
    requestedState.pin.chainId === pin.chainId
      ? requestedState.rpcUrl
      : null;
  const client: PublicClient = useMemo(
    () =>
      requestedRpc === null
        ? makeClient(pin.chainId, pinnedRpcUrl(pin.chainId))
        : makeClient(pin.chainId, requestedRpc, { blockTag: "latest" }),
    [pin.chainId, requestedRpc]
  );
  const setPin = (p: RegistryPin) => {
    setPicked(p);
    setPickedByHand(true);
  };
  const [attempt, setAttempt] = useState(0);
  const load = useChainState(client, pin, attempt);
  const [calls, setCalls] = useState<Action[]>([]);
  const [nonceText, setNonceText] = useState<string>();
  const [built, setBuilt] = useState<GovernanceSafeTx[]>();
  const [buildError, setBuildError] = useState<string>();
  // The Safe's next nonce until the signer types another.
  const nonceValue =
    nonceText ??
    (load.status === "ready" ? load.state.safe.nonce.toString() : "");

  const build = () => {
    setBuildError(undefined);
    try {
      setBuilt(
        buildGovernanceSafeTxs(
          pin,
          calls,
          BigInt(nonceValue === "" ? "0" : nonceValue)
        )
      );
    } catch (e) {
      setBuilt(undefined);
      setBuildError(errorText(e));
    }
  };

  return (
    <div className="tw-mx-auto tw-flex tw-w-full tw-max-w-4xl tw-flex-col tw-gap-6 tw-px-4 tw-py-8 sm:tw-px-6">
      <header className="tw-flex tw-flex-col tw-gap-2">
        <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
          {t(locale, "provenance.governance.eyebrow")}
        </p>
        <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-text-iron-50 sm:tw-text-3xl">
          {t(locale, "provenance.governance.heading")}
        </h1>
        <p className="tw-m-0 tw-max-w-3xl tw-text-sm tw-text-iron-300">
          {t(locale, "provenance.governance.intro")}
        </p>
        <p
          role="note"
          className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-yellow-500/40 tw-bg-yellow-500/10 tw-p-3 tw-text-sm tw-text-yellow-100"
        >
          {t(locale, "provenance.governance.notice")}
        </p>
      </header>

      <RegistryPicker
        pin={pin}
        requested={requested}
        requestedState={requestedState}
        onPick={(p) => {
          setPin(p);
          setBuilt(undefined);
          setNonceText(undefined);
        }}
      />
      <ChainStatePanel
        pin={pin}
        load={load}
        onRetry={() => setAttempt((n) => n + 1)}
      />
      <ProfileRegistrations
        pin={pin}
        client={client}
        onAdd={(actions) => {
          setCalls((c) => [...c, ...actions]);
          setBuilt(undefined);
        }}
      />
      <CallForm
        onAdd={(a) => {
          setCalls((c) => [...c, a]);
          setBuilt(undefined);
        }}
      />

      <section
        className={`${CARD} tw-flex tw-flex-col tw-gap-3`}
        aria-labelledby="calls-heading"
      >
        <h2
          id="calls-heading"
          className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50"
        >
          {t(locale, "provenance.governance.calls.heading")}
        </h2>
        <CallList
          calls={calls}
          onRemove={(i) => {
            setCalls((c) => c.filter((_, k) => k !== i));
            setBuilt(undefined);
          }}
        />
        <div className="tw-flex tw-flex-wrap tw-items-end tw-gap-3">
          <div className="tw-flex tw-w-40 tw-flex-col tw-gap-1">
            <label htmlFor="safe-nonce" className={LABEL}>
              {t(locale, "provenance.governance.build.nonce")}
            </label>
            <input
              id="safe-nonce"
              className={INPUT}
              inputMode="numeric"
              value={nonceValue}
              onChange={(e) => {
                setNonceText(e.target.value.replaceAll(/\D/g, ""));
                setBuilt(undefined);
              }}
              aria-describedby="safe-nonce-hint"
            />
          </div>
          <button
            type="button"
            className={PRIMARY}
            disabled={calls.length === 0}
            onClick={build}
          >
            {t(locale, "provenance.governance.build.button")}
          </button>
        </div>
        <p id="safe-nonce-hint" className={`${HINT} tw-m-0`}>
          {t(locale, "provenance.governance.build.nonceHint")}
        </p>
        {buildError === undefined ? null : (
          <p role="alert" className={ERROR_TEXT}>
            {t(locale, "provenance.governance.build.error", {
              reason: buildError,
            })}
          </p>
        )}
      </section>

      {built === undefined ? null : (
        <SafeTxList pin={pin} txs={built} client={client} load={load} />
      )}
    </div>
  );
}
