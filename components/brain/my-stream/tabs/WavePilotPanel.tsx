"use client";

import { E2eeDialog } from "@/components/e2ee/ui/E2eeDialog";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-pilot";
import "@/i18n/namespaces/wave-pilot-action";
import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  PairingCodes,
  PilotContacts,
  PilotField,
  PilotPairing,
  roles,
  type PilotView,
} from "./WavePilotPairing";

import { useWavePilotBridge, useWavePilotSync } from "./useWavePilotSync";

interface Props {
  readonly waveId: string;
  readonly address: string;
  readonly request: (request: WavePilotRequest) => Promise<WavePilotResponse>;
  readonly onClose: () => void;
}

const MAX_MESSAGES = 100;
const MAX_BYTES = 2048;
function Chat(
  props: PilotView & {
    readonly editing: boolean;
    readonly reached: number | null;
  }
) {
  const { locale, state, run, editing, reached } = props;
  const [draft, setDraft] = useState("");
  const timeline = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = timeline.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [state.messages.length]);
  const full = state.messages.length >= MAX_MESSAGES;
  const text = draft.trim();
  const overLimit = new TextEncoder().encode(text).length > MAX_BYTES;
  const invalidText = text.includes("\0")
    ? t(locale, "wavePilot.badText")
    : undefined;
  const error = overLimit
    ? t(locale, "wavePilot.long", { count: formatInteger(locale, MAX_BYTES) })
    : invalidText;
  const send = async () => {
    if (await run({ op: "send", text })) setDraft("");
  };
  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <strong className="tw-text-iron-50">
          {t(locale, "wavePilot.you", {
            role: t(locale, roles[state.index] ?? "wavePilot.unknown"),
          })}
        </strong>
        <Button
          size="sm"
          variant="secondary"
          disabled={editing}
          onClick={() => void run({ op: "sync" })}
        >
          {t(locale, "wavePilot.sync")}
        </Button>
      </div>
      {editing && <p className="tw-m-0">{t(locale, "wavePilot.unsaved")}</p>}
      {!state.contacts.length && (
        <p className="tw-m-0 tw-text-amber-200">
          {t(locale, "wavePilot.noContacts")}
        </p>
      )}
      <span className="empty:tw-sr-only" role="status">
        {reached !== null &&
          t(locale, "wavePilot.synced", {
            count: formatInteger(locale, reached),
          })}
      </span>
      {state.messages.length === 0 ? (
        <p className="tw-m-0">{t(locale, "wavePilot.empty")}</p>
      ) : (
        <ol
          ref={timeline}
          aria-label={t(locale, "wavePilot.history")}
          className="tw-m-0 tw-flex tw-max-h-64 tw-list-none tw-flex-col tw-gap-2 tw-overflow-y-auto tw-p-0"
        >
          {state.messages.map((m, index) => {
            const mine = m.sender === state.index;
            const sender = t(locale, roles[m.sender] ?? "wavePilot.unknown");
            return (
              <li
                key={`${m.sender}-${index}`}
                className="tw-rounded-lg tw-bg-iron-900 tw-p-3"
              >
                <strong className="tw-text-iron-100">
                  {mine ? t(locale, "wavePilot.you", { role: sender }) : sender}
                </strong>
                <p
                  className="tw-my-1 tw-whitespace-pre-wrap tw-break-words tw-text-iron-50"
                  dir="auto"
                >
                  {m.text}
                </p>
                {mine && (
                  <span className="tw-text-xs tw-text-iron-300">
                    {m.pending
                      ? t(locale, "wavePilot.queued")
                      : t(locale, "wavePilot.accepted", {
                          count: formatInteger(locale, m.copies),
                        })}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {full ? (
        <p role="status">
          {t(locale, "wavePilot.limit", {
            count: formatInteger(locale, MAX_MESSAGES),
          })}
        </p>
      ) : (
        <>
          <PilotField
            label={t(locale, "wavePilot.message")}
            value={draft}
            change={setDraft}
            error={error}
            message
          />

          <Button
            variant="action"
            disabled={editing || !text || !!error}
            onClick={() => void send()}
          >
            {t(locale, "wavePilot.send")}
          </Button>
        </>
      )}
      <details>
        <summary className="tw-cursor-pointer tw-py-2">
          {t(locale, "wavePilot.pairing")}
        </summary>
        <PairingCodes {...props} />
      </details>
    </>
  );
}

function Session({ request, onClose }: Pick<Props, "request" | "onClose">) {
  const locale = useBrowserLocale();
  const [state, setState] = useState<WavePilotResponse | null>(null);
  const [edits, setEdits] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [failure, setFailure] = useState<"send" | "request" | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focus = useRef<{
    op: WavePilotRequest["op"];
    previous: Element | null;
  } | null>(null);
  useLayoutEffect(() => {
    const target = focus.current;
    const root = panel.current;
    if (busy || !root || !target) return;
    focus.current = null;
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== target.previous &&
      active !== root.closest('[role="dialog"]')
    )
      return;
    if (failure) {
      root.querySelector<HTMLButtonElement>('[role="alert"] button')?.focus();
      return;
    }
    if (
      target.op === "sync" &&
      target.previous instanceof HTMLElement &&
      root.contains(target.previous)
    ) {
      target.previous.focus();
      return;
    }
    const selector =
      target.op === "relays"
        ? "details[open] textarea:not([readonly])"
        : "fieldset > :not(details) textarea";
    (
      root.querySelector<HTMLElement>(selector) ??
      root.querySelector<HTMLButtonElement>("fieldset > :not(details) button")
    )?.focus();
  }, [busy, state, failure]);
  const [reached, setReached] = useState<number | null>(null);
  const pending = useRef(false);
  const call = useWavePilotBridge(request);
  useWavePilotSync(
    state?.phase === "ready" &&
      state.contacts.length > 0 &&
      edits === null &&
      failure !== "send",
    async () => {
      if (pending.current) return null;
      try {
        const next = await call({ op: "sync" });
        if (!next?.ok || next.phase !== "ready") {
          setReached(null);
          return false;
        }
        setState(next);
        setFailure((current) => (current === "request" ? null : current));
        setReached(next.reachable);
        return next.reachable > 0;
      } catch {
        setReached(null);
        return false;
      }
    }
  );
  async function run(command: WavePilotRequest) {
    if (pending.current || (failure === "send" && command.op !== "status"))
      return false;
    if (command.op !== "status" || failure)
      focus.current = { op: command.op, previous: document.activeElement };
    const failed =
      command.op === "send" || failure === "send" ? "send" : "request";
    pending.current = true;
    setBusy(true);

    try {
      const next = await call(command);
      if (!next?.ok) {
        setFailure(failed);
        return false;
      }
      if (command.op === "sync" || command.op === "send")
        setReached(next.reachable);
      if (command.op === "relays") {
        setEdits(null);
        setReached(null);
      }
      setFailure(null);
      setState(next);
      return true;
    } catch {
      setFailure(failed);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const open = useEffectEvent(() => void run({ op: "status" }));
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) open();
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <E2eeDialog
      open
      title={t(locale, "wavePilot.title")}
      description={t(locale, "wavePilot.description")}
      onClose={onClose}
      closeLabel={t(locale, "wavePilot.close")}
      size="md"
      scrollBody
    >
      <div
        ref={panel}
        className="ph-no-capture tw-flex tw-min-h-0 tw-flex-col tw-gap-3 tw-text-sm tw-leading-5 tw-text-iron-300"
        data-sentry-mask
        data-private="true"
      >
        {failure && (
          <div
            role="alert"
            className="tw-flex tw-items-center tw-gap-2 tw-text-rose-300"
          >
            {t(
              locale,
              failure === "send" ? "wavePilot.sendFailure" : "wavePilot.failure"
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void run({ op: "status" })}
            >
              {t(locale, "wavePilot.refresh")}
            </Button>
          </div>
        )}
        <span className="empty:tw-sr-only" role="status">
          {busy && t(locale, "wavePilot.loading")}
        </span>
        {state && (
          <div className="tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain">
            <fieldset
              disabled={busy || failure === "send"}
              aria-busy={busy}
              className="tw-m-0 tw-flex tw-min-h-0 tw-min-w-0 tw-flex-col tw-gap-4 tw-border-0 tw-p-1"
            >
              <PilotContacts
                locale={locale}
                state={state}
                run={run}
                edits={edits}
                onChange={setEdits}
              />
              {state.phase === "ready" ? (
                <Chat
                  locale={locale}
                  state={state}
                  run={run}
                  editing={edits !== null}
                  reached={reached}
                />
              ) : (
                <PilotPairing locale={locale} state={state} run={run} />
              )}
            </fieldset>
          </div>
        )}
      </div>
    </E2eeDialog>
  );
}

export default function WavePilotPanel({
  waveId,
  address,
  request,
  onClose,
}: Props) {
  return (
    <Session
      key={JSON.stringify([waveId, address])}
      request={request}
      onClose={onClose}
    />
  );
}
