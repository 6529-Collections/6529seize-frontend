"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Address, Hex } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { darkInputClassName } from "@/components/utils/input/dark-input-styles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { toStoredFile, type StoredFile } from "@/lib/stream/content";
import { fileIdOf, storeFile } from "@/lib/stream/create";
import { getStreamInstance } from "@/lib/stream/instances";
import { editedRecordBytes, finalizeRecord, MAX_RECORD_BYTES, readRecordState, setRecord, type RecordState } from "@/lib/stream/record";

import { FIELD_LABEL } from "./createShared";
import { CARD } from "./OneOfOnePanel";
import { StepRunner, type Step } from "./StepRunner";
import { TxAction } from "./TxAction";
import { useStreamWallet } from "./WalletGate";

interface EditRun {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly record: StoredFile;
  /** The work's state hash when the edit began; the change is refused if it moved since. */
  readonly expectedStateHash: Hex;
}

function EditSteps({ run, onDone }: { readonly run: EditRun; readonly onDone: () => void }) {
  const locale = useBrowserLocale();
  const steps: Step<EditRun>[] = [
    {
      id: "store",
      label: t(locale, "streamSepolia.recordEdit.step.store"),
      help: t(locale, "streamSepolia.recordEdit.step.storeHelp"),
      run: async (ctx, io) => (await storeFile(ctx.record, io)).sent,
    },
    {
      id: "set",
      label: t(locale, "streamSepolia.recordEdit.step.set"),
      help: t(locale, "streamSepolia.recordEdit.step.setHelp"),
      run: async (ctx, io) => {
        const current = await readRecordState(ctx.token, ctx.tokenId, io.account);
        const recordFileId = fileIdOf(ctx.record);
        if (current.recordFileId === recordFileId) return false;
        await io.send(setRecord({ token: ctx.token, tokenId: ctx.tokenId, recordFileId, expectedStateHash: ctx.expectedStateHash }));
        return true;
      },
    },
  ];
  return <StepRunner steps={steps} context={run} startLabel={t(locale, "streamSepolia.recordEdit.save")} onFinished={onDone} />;
}

function EditForm({
  token,
  tokenId,
  state,
  onClose,
}: {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly state: RecordState;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  // The record as it was when the form opened: the edit replaces exactly that state, even if a refetch moves it.
  const [opened] = useState(state);
  const [name, setName] = useState(opened.parsed?.name ?? "");
  const [description, setDescription] = useState(opened.parsed?.description ?? "");
  const [run, setRun] = useState<EditRun | null>(null);
  const [tooLarge, setTooLarge] = useState(false);
  if (run) return <EditSteps run={run} onDone={onClose} />;
  // Only a record that was read and checked can be edited: its other fields are kept as they are.
  const parsed = opened.parsed;
  const expectedStateHash = opened.stateHash;
  if (!parsed || !expectedStateHash) {
    return (
      <p role="alert" className="tw-m-0 tw-mt-4 tw-text-sm tw-text-iron-300">
        {t(locale, "streamSepolia.recordEdit.unreadable")}
      </p>
    );
  }
  const review = async () => {
    const bytes = editedRecordBytes(parsed.raw, name.trim(), description.trim());
    if (bytes.length > MAX_RECORD_BYTES) {
      setTooLarge(true);
      return;
    }
    setRun({ token, tokenId, expectedStateHash, record: await toStoredFile(bytes, "application/json") });
  };
  return (
    <div className="tw-mt-4 tw-flex tw-flex-col tw-gap-4">
      <div>
        <label htmlFor="stream-record-name" className={FIELD_LABEL}>
          {t(locale, "streamSepolia.create.titleField")}
        </label>
        <input
          id="stream-record-name"
          className={darkInputClassName}
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div>
        <label htmlFor="stream-record-description" className={FIELD_LABEL}>
          {t(locale, "streamSepolia.create.description")}
        </label>
        <textarea
          id="stream-record-description"
          className={`${darkInputClassName} tw-min-h-[6rem]`}
          value={description}
          maxLength={600}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      {tooLarge ? (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
          {t(locale, "streamSepolia.recordEdit.tooLarge")}
        </p>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        <Button variant="action" size="md" disabled={name.trim().length === 0} onClick={() => void review()}>
          {t(locale, "streamSepolia.recordEdit.review")}
        </Button>
        <Button variant="secondary" size="md" onClick={onClose}>
          {t(locale, "streamSepolia.recordEdit.cancel")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Making the record final cannot be undone, so it takes a second, explicit
 * step that names what becomes permanent, and it is sent at the state shown.
 */
function FinalizeRecord({ token, tokenId, state }: { readonly token: Address; readonly tokenId: bigint; readonly state: RecordState }) {
  const locale = useBrowserLocale();
  const [understood, setUnderstood] = useState(false);
  const expectedStateHash = state.stateHash;
  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4">
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-200">
        <input
          type="checkbox"
          className="tw-mt-1 tw-accent-primary-500"
          checked={understood}
          onChange={(event) => setUnderstood(event.target.checked)}
        />
        <span>
          {t(locale, "streamSepolia.recordEdit.finalizeConfirm", {
            name: state.parsed?.name ?? "",
          })}
        </span>
      </label>
      <TxAction
        label={t(locale, "streamSepolia.recordEdit.finalize")}
        description={t(locale, "streamSepolia.recordEdit.finalizeHelp")}
        doneText={t(locale, "streamSepolia.recordEdit.finalized")}
        disabled={!understood || !expectedStateHash}
        request={() => (expectedStateHash ? finalizeRecord({ token, tokenId, expectedStateHash }) : null)}
      />
    </div>
  );
}

/**
 * For the work's artist while the record is not final: change its title and
 * description, or make it final. Shown to nobody else.
 */
export function RecordEditor({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const viewer = useStreamWallet().address;
  const [editing, setEditing] = useState(false);
  const state = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "recordState", token.toLowerCase(), tokenId.toString(), viewer?.toLowerCase() ?? ""],
    queryFn: () => readRecordState(token, tokenId, viewer),
    enabled: !!viewer && !!getStreamInstance().addresses.workRules,
    staleTime: 30_000,
  });
  if (!state.data || state.data.finalized || !state.data.viewerIsArtist) return null;
  return (
    <section className={CARD} aria-labelledby="stream-record-editor">
      <h2 id="stream-record-editor" className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, "streamSepolia.recordEdit.title")}
      </h2>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.recordEdit.help")}</p>
      {editing ? (
        <EditForm token={token} tokenId={tokenId} state={state.data} onClose={() => setEditing(false)} />
      ) : (
        <div className="tw-mt-4 tw-flex tw-flex-col tw-gap-4">
          <div>
            <Button variant="secondary" size="md" onClick={() => setEditing(true)}>
              {t(locale, "streamSepolia.recordEdit.edit")}
            </Button>
          </div>
          <FinalizeRecord token={token} tokenId={tokenId} state={state.data} />
        </div>
      )}
    </section>
  );
}
