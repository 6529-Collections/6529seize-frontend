"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Address, Hex, PublicClient } from "viem";
import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  classifyReadError,
  explorerClient,
  readRegistryView,
  type ReadErrorKind,
  type RegistryRead,
} from "@/lib/provenance-site/explorer";
import {
  explorerQuery,
  sameUrl,
  type ExplorerInitial,
} from "@/lib/provenance-site/explorerParams";
import type { KnownRegistry } from "@/lib/provenance-site/knownRegistries";
import {
  NETWORK_PRESETS,
  parseAddress,
  parseChainId,
  parseRpcUrl,
  presetFor,
} from "@/lib/provenance-site/networks";
import {
  BUTTON,
  CAUTION,
  ERROR_TEXT,
  HINT,
  INPUT,
  LABEL,
  MONO,
  NOTICE,
  PRIMARY,
  SMALL,
  STOP,
} from "../../_components/ui";
import KnownRegistries, {
  DISCLOSURE,
  listedRegistry,
  TestRegistries,
} from "./KnownRegistries";
import RecordBrowser from "./RecordBrowser";
import RegistrationLists from "./RegistrationLists";
import RegistrySummary from "./RegistrySummary";
import ReleaseTable from "./ReleaseTable";
import { hostOf, integer } from "./explorerText";

const OTHER = "other";

interface Target {
  readonly chainId: number;
  readonly rpcUrl: string;
  readonly registry: Address;
}

/** One read of one registry; a retry is a new request for the same target. */
interface Request {
  readonly target: Target;
  readonly attempt: number;
}

type ReadState =
  | { readonly status: "idle" }
  | { readonly status: "loading"; readonly target: Target }
  | {
      readonly status: "error";
      readonly target: Target;
      readonly error: ReadErrorKind;
    }
  | {
      readonly status: "done";
      readonly target: Target;
      readonly read: RegistryRead;
      readonly client: PublicClient;
    };

interface Fields {
  readonly network: string;
  readonly chainId: string;
  readonly rpc: string;
  readonly registry: string;
}

type FieldErrors = Partial<Record<"chainId" | "rpc" | "registry", true>>;

function fieldsFor(
  chainId: number,
  rpcUrl: string | null,
  registry: string
): Fields {
  const preset = presetFor(chainId);
  return {
    network: preset === undefined ? OTHER : String(preset.chainId),
    chainId: String(chainId),
    rpc: rpcUrl ?? "",
    registry,
  };
}

function parseFields(fields: Fields): {
  target: Target | null;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const chainId = parseChainId(fields.chainId);
  const rpcUrl = parseRpcUrl(fields.rpc);
  const registry = parseAddress(fields.registry);
  if (chainId === null) errors.chainId = true;
  if (rpcUrl === null) errors.rpc = true;
  if (registry === null) errors.registry = true;
  if (chainId === null || rpcUrl === null || registry === null) {
    return { target: null, errors };
  }
  // URL parsing adds a trailing slash to bare origins. Keep preset attribution
  // when the form submits the same endpoint in its normalized spelling.
  const preset = presetFor(chainId);
  const endpoint =
    preset && sameUrl(rpcUrl, preset.rpcUrl) ? preset.rpcUrl : rpcUrl;
  return { target: { chainId, rpcUrl: endpoint, registry }, errors };
}

/** The read a link starts on arrival, or null when it gives no endpoint for its network. */
function initialRequest(initial: ExplorerInitial): Request | null {
  if (initial.rpcUrl === null) return null;
  return {
    target: {
      chainId: initial.chainId,
      rpcUrl: initial.rpcUrl,
      registry: initial.registry,
    },
    attempt: 0,
  };
}

/** The state of the read `request` names. A result that arrives for an older request is dropped. */
function useRegistryRead(
  request: Request | null,
  onReadError: () => void
): ReadState {
  const [settled, setSettled] = useState<{
    readonly request: Request;
    readonly state: ReadState;
  }>();

  useEffect(() => {
    if (request === null) return undefined;
    const live = { current: true };
    const { target } = request;
    const client = explorerClient(target.chainId, target.rpcUrl);
    readRegistryView(client, target.chainId, target.registry)
      .then((read) => {
        if (live.current)
          setSettled({
            request,
            state: { status: "done", target, read, client },
          });
      })
      .catch((e: unknown) => {
        if (!live.current) return;
        onReadError();
        setSettled({
          request,
          state: { status: "error", target, error: classifyReadError(e) },
        });
      });
    return () => {
      live.current = false;
    };
  }, [request, onReadError]);

  if (request === null) return { status: "idle" };
  if (settled?.request === request) return settled.state;
  return { status: "loading", target: request.target };
}

function ReadError({
  error,
  target,
  onRetry,
}: Readonly<{ error: ReadErrorKind; target: Target; onRetry: () => void }>) {
  const locale = useBrowserLocale();
  return (
    <div role="alert" className={`${STOP} tw-flex tw-flex-col tw-gap-2`}>
      <p className="tw-m-0">
        {error.kind === "wrong-chain"
          ? t(locale, "provenance.explorer.status.wrongChain", {
              actual: error.actual,
              expected: target.chainId,
            })
          : t(locale, "provenance.explorer.status.failed")}
      </p>
      {error.kind === "failed" && error.message !== "" ? (
        <details>
          <summary className="tw-cursor-pointer">
            {t(locale, "provenance.explorer.status.details")}
          </summary>
          <p className={`${MONO} tw-mt-2`}>{error.message}</p>
        </details>
      ) : null}
      <div>
        <button type="button" className={BUTTON} onClick={onRetry}>
          {t(locale, "provenance.explorer.status.retry")}
        </button>
      </div>
    </div>
  );
}

function ReadStatus({
  state,
  onRetry,
}: Readonly<{ state: ReadState; onRetry: () => void }>) {
  const locale = useBrowserLocale();
  if (state.status === "loading") {
    return (
      <p className={SMALL}>{t(locale, "provenance.explorer.status.loading")}</p>
    );
  }
  if (state.status === "error") {
    return (
      <ReadError error={state.error} target={state.target} onRetry={onRetry} />
    );
  }
  if (state.status !== "done" || state.read.status === "ok") return null;
  const message =
    state.read.status === "no-code"
      ? t(locale, "provenance.explorer.status.noCode", {
          address: state.target.registry,
          chainId: state.target.chainId,
          block: integer(locale, state.read.block.number),
        })
      : t(locale, "provenance.explorer.status.notRegistry", {
          address: state.target.registry,
        });
  return (
    <p role="alert" className={CAUTION}>
      {message}
    </p>
  );
}

function TextField({
  id,
  label,
  value,
  invalid,
  hint,
  error,
  mono = false,
  numeric = false,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  hint: string | null;
  error: string;
  mono?: boolean;
  numeric?: boolean;
  onChange: (value: string) => void;
}>) {
  const note = invalid ? error : hint;
  return (
    <div className="tw-flex tw-flex-col tw-gap-1">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        className={mono ? `${INPUT} tw-font-mono` : INPUT}
        inputMode={numeric ? "numeric" : undefined}
        autoComplete="off"
        spellCheck={false}
        value={value}
        aria-invalid={invalid}
        aria-describedby={note === null ? undefined : `${id}-note`}
        onChange={(event) => onChange(event.target.value)}
      />
      {note === null ? null : (
        <p id={`${id}-note`} className={invalid ? ERROR_TEXT : HINT}>
          {note}
        </p>
      )}
    </div>
  );
}

/**
 * The network, endpoint and address to read. The explorer keys it by the values it was given, so
 * choosing a known registry or a successor starts it again from those values.
 */
function RegistryForm({
  initial,
  busy,
  onRead,
}: Readonly<{
  initial: Fields;
  busy: boolean;
  onRead: (target: Target) => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  const [fields, setFields] = useState<Fields>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (field: keyof Fields) => (value: string) =>
    setFields((current) => ({ ...current, [field]: value }));

  const choosePreset = (value: string) => {
    const preset = value === OTHER ? undefined : presetFor(Number(value));
    if (preset === undefined) {
      setFields((current) => ({ ...current, network: OTHER }));
      return;
    }
    setFields((current) => ({
      ...current,
      network: value,
      chainId: String(preset.chainId),
      rpc: preset.rpcUrl,
    }));
    setErrors((current) => (current.registry ? { registry: true } : {}));
  };

  return (
    <form
      aria-label={t(locale, "provenance.explorer.form.heading")}
      className="tw-flex tw-flex-col tw-gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseFields(fields);
        setErrors(parsed.errors);
        if (parsed.target !== null) onRead(parsed.target);
      }}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={`${id}-network`} className={LABEL}>
          {t(locale, "provenance.explorer.form.network")}
        </label>
        <select
          id={`${id}-network`}
          className={INPUT}
          value={fields.network}
          onChange={(event) => choosePreset(event.target.value)}
        >
          {NETWORK_PRESETS.map((preset) => (
            <option key={preset.chainId} value={String(preset.chainId)}>
              {preset.testnet
                ? t(locale, "provenance.explorer.form.testNetwork", {
                    name: preset.name,
                  })
                : preset.name}
            </option>
          ))}
          <option value={OTHER}>
            {t(locale, "provenance.explorer.form.otherNetwork")}
          </option>
        </select>
      </div>
      {fields.network === OTHER ? (
        <TextField
          id={`${id}-chain`}
          label={t(locale, "provenance.explorer.form.chainId")}
          value={fields.chainId}
          invalid={errors.chainId === true}
          hint={t(locale, "provenance.explorer.form.chainIdHint")}
          error={t(locale, "provenance.explorer.form.invalidChainId")}
          numeric
          onChange={set("chainId")}
        />
      ) : null}
      <TextField
        id={`${id}-rpc`}
        label={t(locale, "provenance.explorer.form.rpc")}
        value={fields.rpc}
        invalid={errors.rpc === true}
        hint={t(locale, "provenance.explorer.form.rpcHint")}
        error={t(locale, "provenance.explorer.form.invalidRpc")}
        mono
        onChange={set("rpc")}
      />
      <TextField
        id={`${id}-registry`}
        label={t(locale, "provenance.explorer.form.registry")}
        value={fields.registry}
        invalid={errors.registry === true}
        hint={null}
        error={t(locale, "provenance.explorer.form.invalidRegistry")}
        mono
        onChange={set("registry")}
      />
      <div>
        <button type="submit" className={PRIMARY} disabled={busy}>
          {t(locale, "provenance.explorer.form.submit")}
        </button>
      </div>
    </form>
  );
}

function RegistryDetails({
  state,
  subject,
  onOpenSuccessor,
  onSubjectChange,
}: Readonly<{
  state: ReadState;
  subject: Hex | null;
  onOpenSuccessor: (successor: Address) => void;
  onSubjectChange: (subject: Hex | null) => void;
}>) {
  const locale = useBrowserLocale();
  if (state.status !== "done" || state.read.status !== "ok") return null;
  const { view } = state.read;
  return (
    <>
      <RegistrySummary
        view={view}
        rpcUrl={state.target.rpcUrl}
        onOpenSuccessor={onOpenSuccessor}
      >
        <details className="tw-min-w-0 open:tw-basis-full">
          <summary className={DISCLOSURE}>
            {t(locale, "provenance.explorer.summary.catalog")}
          </summary>
          <div className="tw-grid tw-min-w-0 tw-gap-6 tw-py-4">
            <ReleaseTable
              releases={view.releases}
              total={view.overview.releaseCount}
            />
            <RegistrationLists
              registrations={view.registrations}
              overview={view.overview}
            />
          </div>
        </details>
      </RegistrySummary>
      <RecordBrowser
        key={`${view.chainId}:${view.registry}:${view.block.number}`}
        client={state.client}
        view={view}
        subject={subject}
        onSubjectChange={onSubjectChange}
      />
    </>
  );
}

/**
 * On a chain with no preset the page reads nothing on arrival. It asks for an endpoint, or names
 * the host of the one the link filled in, for the visitor to check before pressing the button.
 */
function EndpointNeeded({ initial }: Readonly<{ initial: ExplorerInitial }>) {
  const locale = useBrowserLocale();
  return (
    <p className={CAUTION}>
      {initial.linkRpcUrl === null
        ? t(locale, "provenance.explorer.form.needRpc", {
            chainId: initial.chainId,
          })
        : t(locale, "provenance.explorer.form.linkRpcCheck", {
            host: hostOf(initial.linkRpcUrl),
          })}
    </p>
  );
}

/**
 * On a named network the page reads through its own endpoint even when the link names another,
 * and offers the link's endpoint as a choice the visitor makes.
 */
function LinkEndpointOffer({
  chainId,
  linkRpcUrl,
  onUse,
}: Readonly<{
  chainId: number;
  linkRpcUrl: string;
  onUse: (rpcUrl: string) => void;
}>) {
  const locale = useBrowserLocale();
  const host = hostOf(linkRpcUrl);
  return (
    <div className={`${NOTICE} tw-flex tw-flex-col tw-items-start tw-gap-2`}>
      <p className="tw-m-0">
        {t(locale, "provenance.explorer.form.linkRpcIgnored", {
          host,
          network: presetFor(chainId)?.name ?? String(chainId),
        })}
      </p>
      <button
        type="button"
        className={BUTTON}
        onClick={() => onUse(linkRpcUrl)}
      >
        {t(locale, "provenance.explorer.form.linkRpcUse", { host })}
      </button>
    </div>
  );
}

/**
 * The explorer: a form for a network and a registry, the listed registries, and what
 * the chosen registry holds. Every read runs in the browser through the endpoint in the form.
 */
export default function RegistryExplorer({
  initial,
}: Readonly<{ initial: ExplorerInitial }>) {
  return <RegistrySession key={JSON.stringify(initial)} initial={initial} />;
}

// Keep navigation within this read local. A fresh link starts a new session,
// including when only the subject in the incoming URL changes.
function shareTarget(target: Target, subject: Hex | null) {
  const query = explorerQuery({ ...target, subject });
  window.history.replaceState(null, "", `/provenance/explore${query}`);
}

function RegistrySession({ initial }: Readonly<{ initial: ExplorerInitial }>) {
  const locale = useBrowserLocale();
  const endpointDetails = useRef<HTMLDetailsElement>(null);
  const custom =
    !listedRegistry(initial.chainId, initial.registry) ||
    initial.rpcUrl === null ||
    initial.invalid.some((param) => param !== "subject");
  const [request, setRequest] = useState<Request | null>(() =>
    initialRequest(initial)
  );
  const [subject, setSubject] = useState<Hex | null>(initial.subject);
  const [showWarning, setShowWarning] = useState(initial.invalid.length > 0);
  const [form, setForm] = useState(() => ({
    fields: fieldsFor(
      initial.chainId,
      initial.rpcUrl ?? initial.linkRpcUrl,
      initial.registry
    ),
    version: 0,
  }));
  const [offeredLinkRpc, setOfferedLinkRpc] = useState<string | null>(() =>
    initial.rpcUrl !== null ? initial.linkRpcUrl : null
  );
  // Reveal errors without closing the visitor's form when the next read starts.
  const revealEndpoint = useCallback(() => {
    if (endpointDetails.current) endpointDetails.current.open = true;
  }, []);
  const state = useRegistryRead(request, revealEndpoint);

  const selected =
    state.status !== "idle" &&
    state.target.rpcUrl === presetFor(state.target.chainId)?.rpcUrl
      ? state.target
      : null;

  // The address bar follows each registry the visitor opens, so the page can be shared. The read
  // made on arrival keeps the link the visitor came with.
  const open = (target: Target) => {
    const previous = request?.target ?? {
      chainId: initial.chainId,
      registry: initial.registry,
    };
    const sameRegistry =
      target.chainId === previous.chainId &&
      target.registry.toLowerCase() === previous.registry.toLowerCase();
    const nextSubject = sameRegistry ? subject : null;
    setSubject(nextSubject);
    setOfferedLinkRpc(null);
    setShowWarning(false);
    setRequest((current) => ({
      target,
      attempt: (current?.attempt ?? 0) + 1,
    }));
    shareTarget(target, nextSubject);
  };

  const handleSubjectChange = (nextSubject: Hex | null) => {
    if (!request) return;
    setSubject(nextSubject);
    setShowWarning(false);
    shareTarget(request.target, nextSubject);
  };

  // Opening a registry from outside the form puts its values in the form.
  const openFromOutside = (target: Target) => {
    setForm((current) => ({
      fields: fieldsFor(target.chainId, target.rpcUrl, target.registry),
      version: current.version + 1,
    }));
    open(target);
  };

  const openKnown = (known: KnownRegistry) => {
    const rpcUrl = presetFor(known.chainId)?.rpcUrl;
    if (rpcUrl !== undefined) {
      openFromOutside({
        chainId: known.chainId,
        rpcUrl,
        registry: known.registry,
      });
    }
  };

  const retry = () =>
    setRequest((current) =>
      current === null ? null : { ...current, attempt: current.attempt + 1 }
    );

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4">
      <KnownRegistries current={selected} onOpen={openKnown} />
      {showWarning ? (
        <p className={CAUTION}>
          {t(locale, "provenance.explorer.form.linkInvalid")}
        </p>
      ) : null}
      {request === null ? <EndpointNeeded initial={initial} /> : null}
      {offeredLinkRpc !== null ? (
        <LinkEndpointOffer
          chainId={initial.chainId}
          linkRpcUrl={offeredLinkRpc}
          onUse={(rpcUrl) => {
            openFromOutside({
              chainId: initial.chainId,
              rpcUrl,
              registry: initial.registry,
            });
          }}
        />
      ) : null}
      <div className="tw-grid tw-min-w-0 tw-gap-x-3 tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-pb-1 sm:tw-grid-cols-2">
        <TestRegistries current={selected} onOpen={openKnown} />
        <details ref={endpointDetails} open={custom} className="tw-min-w-0">
          <summary className={DISCLOSURE}>
            {t(locale, "provenance.explorer.form.heading")}
          </summary>
          <div className="tw-pb-4">
            <RegistryForm
              key={form.version}
              initial={form.fields}
              busy={state.status === "loading"}
              onRead={open}
            />
          </div>
        </details>
      </div>
      <div
        aria-live="polite"
        className="tw-flex tw-flex-col tw-gap-3 empty:tw-sr-only"
      >
        <ReadStatus state={state} onRetry={retry} />
      </div>

      <RegistryDetails
        state={state}
        subject={subject}
        onOpenSuccessor={(successor) => {
          if (state.status === "idle") return;
          openFromOutside({ ...state.target, registry: successor });
        }}
        onSubjectChange={handleSubjectChange}
      />
    </div>
  );
}
