"use client";

import { E2eeDialog } from "@/components/e2ee/ui/E2eeDialog";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-pilot";
import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  PairingCodes,
  PilotContacts,
  PilotField,
  PilotPairing,
  roles,
  type PilotView,
} from "./WavePilotPairing";

interface Props {
  readonly waveId: string;
  readonly address: string;
  readonly request: (request: WavePilotRequest) => Promise<WavePilotResponse>;
  readonly onClose: () => void;
}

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
  const full = state.messages.length >= 100;
  const text = draft.trim();
  const overLimit = new TextEncoder().encode(text).length > 2048;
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
      {reached !== null && (
        <span role="status">
          {t(locale, "wavePilot.synced", {
            count: formatInteger(locale, reached),
          })}
        </span>
      )}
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
        <p role="status">{t(locale, "wavePilot.limit")}</p>
      ) : (
        <>
          <PilotField
            label={t(locale, "wavePilot.message")}
            value={draft}
            change={setDraft}
            message
          />
          {overLimit && (
            <p role="alert" className="tw-m-0 tw-text-rose-300">
              {t(locale, "wavePilot.long")}
            </p>
          )}
          <Button
            variant="action"
            disabled={editing || !text || overLimit || text.includes("\0")}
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
  const [failure, setFailure] = useState(false);
  const [reached, setReached] = useState<number | null>(null);
  const pending = useRef(false);
  async function run(command: WavePilotRequest) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setFailure(false);
    try {
      const next = await request(command);
      if (!next.ok) {
        setFailure(true);
        return false;
      }
      if (command.op === "sync" || command.op === "send")
        setReached(next.reachable);
      if (command.op === "relays") {
        setEdits(null);
        setReached(null);
      }
      setState(next);
      return true;
    } catch {
      setFailure(true);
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
        className="ph-no-capture tw-flex tw-min-h-0 tw-flex-col tw-gap-3 tw-text-sm tw-leading-5 tw-text-iron-300"
        data-sentry-mask
        data-private="true"
      >
        {failure && (
          <div
            role="alert"
            className="tw-flex tw-items-center tw-gap-2 tw-text-rose-300"
          >
            {t(locale, "wavePilot.failure")}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void run({ op: "status" })}
            >
              {t(locale, "wavePilot.refresh")}
            </Button>
          </div>
        )}
        {busy && <span role="status">{t(locale, "wavePilot.loading")}</span>}
        {state && (
          <div className="tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain">
            <fieldset
              disabled={busy}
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
