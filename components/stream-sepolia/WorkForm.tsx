"use client";

import { darkInputClassName } from "@/components/utils/input/dark-input-styles";
import { useState } from "react";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import { ipfsCanTake, MAX_IPFS_ART_BYTES, type ArtStorage } from "@/lib/stream/artStorage";
import { MAX_MEDIA_BYTES, MAX_PREVIEW_BYTES, prepareMedia } from "@/lib/stream/content";
import { parseShare, type CollaboratorDraft } from "@/lib/stream/collaborators";
import { getStreamInstance } from "@/lib/stream/instances";
import { artOnChainOnly, collaboratorsReady, MAX_LICENSE_TEXT_BYTES, parseCap, parseRoyalty, parseSpdxId, requiresIpfs, draftMedia, type Draft } from "@/lib/stream/createDraft";

import { FIELD_LABEL, HINT } from "./createShared";
import { formatBytes, formatCount, formatShare } from "./format";

export const EMPTY_DRAFT: Draft = {
  media: null,
  // Off chain by default, as the contracts' design has it (6529-stream ADR 0001, section 8): the
  // file itself can be put on chain later by anyone, and on-chain art is never forced.
  storage: "ipfs",
  title: "",
  description: "",
  artistName: "",
  royalty: "6.529",
  editions: false,
  cap: "",
  license: "cc0",
  spdxId: "",
  licenseText: "",
  preview: false,
  collaborators: [],
  shelve: false,
  moreWorks: [],
};

function mediaHint(busy: boolean, media: Draft["media"], storage: ArtStorage, locale: SupportedLocale): string {
  if (busy) return t(locale, "streamSepolia.create.artPreparing");
  const ipfsMax = formatBytes(MAX_IPFS_ART_BYTES, locale);
  if (!media) {
    return storage === "ipfs"
      ? t(locale, "streamSepolia.create.artHelpIpfs", { max: ipfsMax })
      : t(locale, "streamSepolia.create.artHelp", { max: formatCount(Math.floor(MAX_MEDIA_BYTES / 1024), locale) });
  }
  if (media.ipfsOnly && storage === "onchain") return t(locale, "streamSepolia.create.onlyIpfs");
  const chainSize = formatCount(Math.ceil(media.bytes.length / 1024), locale);
  if (storage === "onchain") return t(locale, "streamSepolia.create.artSize", { size: chainSize });
  // IPFS was chosen: say when this file cannot go there, so the artist is not surprised by an on-chain fee.
  return media.original
    ? t(locale, "streamSepolia.create.artSizeIpfs", { size: formatBytes(media.original.bytes.length, locale) })
    : t(locale, "streamSepolia.create.artChainOnly", { max: ipfsMax, size: chainSize });
}

function MediaPicker({
  media,
  storage,
  onChange,
  idPrefix = "stream-create",
  label,
}: {
  readonly media: Draft["media"];
  readonly storage: ArtStorage;
  readonly onChange: (media: Draft["media"]) => void;
  readonly idPrefix?: string;
  readonly label?: string;
}) {
  const locale = useBrowserLocale();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <label htmlFor={`${idPrefix}-media`} className={FIELD_LABEL}>
        {label ?? t(locale, "streamSepolia.create.art")}
      </label>
      <input
        id={`${idPrefix}-media`}
        type="file"
        disabled={busy}
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        className="tw-block tw-w-full tw-text-sm tw-text-iron-300 file:tw-mr-3 file:tw-h-10 file:tw-cursor-pointer file:tw-rounded-lg file:tw-border-0 file:tw-bg-white/[0.07] file:tw-px-4 file:tw-text-sm file:tw-font-semibold file:tw-text-iron-100"
        aria-describedby={`${idPrefix}-media-hint`}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setBusy(true);
          onChange(null);
          setError(null);
          try {
            const mimeType = file.type.toLowerCase();
            const prepared = await prepareMedia(file);
            const original = ipfsCanTake(mimeType, file.size)
              ? { bytes: new Uint8Array(await file.arrayBuffer()), mimeType, name: file.name }
              : undefined;
            const choice = draftMedia(prepared, original);
            if (choice) {
              onChange(choice);
            } else {
              setError(t(locale, "streamSepolia.create.artTooLarge"));
              onChange(null);
            }
          } finally {
            setBusy(false);
          }
        }}
      />
      <p id={`${idPrefix}-media-hint`} className={HINT}>
        {mediaHint(busy, media, storage, locale)}
      </p>
      {error ? (
        <p role="alert" className="tw-m-0 tw-mt-1 tw-text-sm tw-text-red">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function EditionsField({
  draft,
  available,
  onChange,
}: {
  readonly draft: Draft;
  readonly available: boolean;
  readonly onChange: (patch: Partial<Draft>) => void;
}) {
  const locale = useBrowserLocale();
  const capValid = !draft.editions || parseCap(draft.cap) !== null;
  return (
    <div className="tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          className="tw-mt-1 tw-accent-primary-500"
          checked={draft.editions}
          disabled={!available}
          onChange={(event) => onChange({ editions: event.target.checked })}
        />
        <span>
          <span className="tw-block tw-font-semibold">{t(locale, "streamSepolia.create.editions")}</span>
          <span className="tw-block tw-text-xs tw-text-iron-400">
            {available ? t(locale, "streamSepolia.create.editionsHelp") : t(locale, "streamSepolia.create.editionsNeedContract")}
          </span>
        </span>
      </label>
      {draft.editions ? (
        <div className="tw-mt-3 tw-max-w-xs">
          <label htmlFor="stream-create-cap" className={FIELD_LABEL}>
            {t(locale, "streamSepolia.create.cap")}
          </label>
          <input
            id="stream-create-cap"
            className={darkInputClassName}
            inputMode="numeric"
            value={draft.cap}
            aria-invalid={!capValid}
            aria-describedby="stream-create-cap-hint"
            onChange={(event) => onChange({ cap: event.target.value })}
          />
          <p id="stream-create-cap-hint" className={capValid ? HINT : `${HINT} tw-text-red`}>
            {t(locale, capValid ? "streamSepolia.create.capHelp" : "streamSepolia.create.capInvalid")}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Where the art is stored: on IPFS as it is (the default), or every byte on chain. */
function StorageField({ draft, onChange }: { readonly draft: Draft; readonly onChange: (patch: Partial<Draft>) => void }) {
  const locale = useBrowserLocale();
  // Art IPFS cannot take goes on chain whatever was chosen: show that, and keep the choice for the next file.
  const chainOnly = artOnChainOnly(draft);
  const shown: ArtStorage = chainOnly ? "onchain" : draft.storage;
  const option = (value: ArtStorage, title: string, help: string) => (
    <label className={`tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100 ${chainOnly && value === "ipfs" ? "tw-opacity-50" : ""}`}>
      <input
        type="radio"
        name="stream-create-storage"
        className="tw-mt-1 tw-accent-primary-500"
        checked={shown === value}
        disabled={(chainOnly && value === "ipfs") || (value === "onchain" && requiresIpfs(draft) && shown === "ipfs")}
        onChange={() => onChange({ storage: value })}
      />
      <span>
        <span className="tw-block tw-font-semibold">{title}</span>
        <span className="tw-block tw-text-xs tw-text-iron-400">{help}</span>
      </span>
    </label>
  );
  return (
    <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <legend className="tw-px-1 tw-text-sm tw-font-semibold tw-text-iron-200">{t(locale, "streamSepolia.create.storage")}</legend>
      {option(
        "ipfs",
        t(locale, "streamSepolia.create.storageIpfs"),
        t(locale, "streamSepolia.create.storageIpfsHelp", { max: formatBytes(MAX_IPFS_ART_BYTES, locale) })
      )}
      {option(
        "onchain",
        t(locale, "streamSepolia.create.storageChain"),
        t(locale, "streamSepolia.create.storageChainHelp", { max: formatCount(Math.floor(MAX_MEDIA_BYTES / 1024), locale) })
      )}
    </fieldset>
  );
}

/** CC0 (the default) or another license by SPDX ID with its text, which is stored as a file. */
function LicenseField({ draft, onChange }: { readonly draft: Draft; readonly onChange: (patch: Partial<Draft>) => void }) {
  const locale = useBrowserLocale();
  const spdxValid = parseSpdxId(draft.spdxId) !== null;
  const option = (value: Draft["license"], title: string, help: string) => (
    <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
      <input
        type="radio"
        name="stream-create-license"
        className="tw-mt-1 tw-accent-primary-500"
        checked={draft.license === value}
        onChange={() => onChange({ license: value })}
      />
      <span>
        <span className="tw-block tw-font-semibold">{title}</span>
        <span className="tw-block tw-text-xs tw-text-iron-400">{help}</span>
      </span>
    </label>
  );
  return (
    <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <legend className="tw-px-1 tw-text-sm tw-font-semibold tw-text-iron-200">{t(locale, "streamSepolia.create.license")}</legend>
      {option("cc0", t(locale, "streamSepolia.create.licenseCc0"), t(locale, "streamSepolia.create.licenseCc0Help"))}
      {option("other", t(locale, "streamSepolia.create.licenseOther"), t(locale, "streamSepolia.create.licenseOtherHelp"))}
      {draft.license === "other" ? (
        <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-pl-7">
          <div className="tw-max-w-xs">
            <label htmlFor="stream-create-spdx" className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.spdx")}
            </label>
            <input
              id="stream-create-spdx"
              className={darkInputClassName}
              value={draft.spdxId}
              maxLength={64}
              placeholder="CC-BY-4.0"
              aria-invalid={draft.spdxId.length > 0 && !spdxValid}
              aria-describedby="stream-create-spdx-hint"
              onChange={(event) => onChange({ spdxId: event.target.value })}
            />
            <p id="stream-create-spdx-hint" className={draft.spdxId.length > 0 && !spdxValid ? `${HINT} tw-text-red` : HINT}>
              {t(locale, "streamSepolia.create.spdxHelp")}
            </p>
          </div>
          <div>
            <label htmlFor="stream-create-license-text" className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.licenseText")}
            </label>
            <textarea
              id="stream-create-license-text"
              className={`${darkInputClassName} tw-h-28 tw-py-2.5`}
              value={draft.licenseText}
              maxLength={MAX_LICENSE_TEXT_BYTES}
              aria-describedby="stream-create-license-text-hint"
              onChange={(event) => onChange({ licenseText: event.target.value })}
            />
            <p id="stream-create-license-text-hint" className={HINT}>
              {t(locale, "streamSepolia.create.licenseTextHelp")}
            </p>
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}

const SMALL_BUTTON =
  "tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-semibold tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

/**
 * Credited collaborators on a 6529 Stream work, each with a share of the
 * artist portion, paid at their own address. Each accepts the work from their
 * Activity page before the sale can start.
 */
function CollaboratorsField({
  draft,
  onChange,
  independent,
}: {
  readonly draft: Draft;
  readonly onChange: (patch: Partial<Draft>) => void;
  readonly independent: boolean;
}) {
  const locale = useBrowserLocale();
  const rows = draft.collaborators;
  const update = (index: number, patch: Partial<CollaboratorDraft>) =>
    onChange({ collaborators: rows.map((row, at) => (at === index ? { ...row, ...patch } : row)) });
  const total = rows.reduce((sum, row) => sum + (parseShare(row.percent) ?? 0), 0);
  const valid = collaboratorsReady(rows);
  return (
    <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <legend className="tw-px-1 tw-text-sm tw-font-semibold tw-text-iron-200">{t(locale, "streamSepolia.create.collaborators")}</legend>
      <p className="tw-m-0 tw-text-xs tw-text-iron-400">
        {t(locale, independent ? "streamSepolia.create.collaboratorsHelpIndependent" : "streamSepolia.create.collaboratorsHelp")}
      </p>
      {rows.map((row, index) => (
        <div key={index} className="tw-grid tw-gap-2 sm:tw-grid-cols-[minmax(0,1fr)_7rem_auto] sm:tw-items-end">
          <div>
            <label htmlFor={`stream-collab-${index}-address`} className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.collaboratorAddress", { n: String(index + 1) })}
            </label>
            <input
              id={`stream-collab-${index}-address`}
              className={darkInputClassName}
              value={row.address}
              placeholder="0x…"
              spellCheck={false}
              onChange={(event) => update(index, { address: event.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`stream-collab-${index}-share`} className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.collaboratorShare")}
            </label>
            <input
              id={`stream-collab-${index}-share`}
              className={darkInputClassName}
              inputMode="decimal"
              value={row.percent}
              onChange={(event) => update(index, { percent: event.target.value })}
            />
          </div>
          <button
            type="button"
            className={`${SMALL_BUTTON} tw-mb-2.5 tw-justify-self-start`}
            onClick={() => onChange({ collaborators: rows.filter((_row, at) => at !== index) })}
          >
            {t(locale, "streamSepolia.create.collaboratorRemove")}
          </button>
        </div>
      ))}
      {rows.length > 0 ? (
        <p className={valid ? HINT : `${HINT} tw-text-red`}>
          {valid
            ? t(locale, "streamSepolia.create.collaboratorsSplit", { you: formatShare((100_000 - total) / 1000, locale) })
            : t(locale, "streamSepolia.create.collaboratorsInvalid")}
        </p>
      ) : null}
      {rows.length < 15 ? (
        <div>
          <button type="button" className={SMALL_BUTTON} onClick={() => onChange({ collaborators: [...rows, { address: "", percent: "" }] })}>
            {t(locale, "streamSepolia.create.collaboratorAdd")}
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}

/**
 * More works in the same package (6529 Stream): each with its own art, title
 * and description. One approval and one acceptance cover the package; each
 * work then starts its own sale. A package of several works is by the artist
 * alone (no collaborators) and starts now (not left for anyone to start).
 */
function MoreWorksField({ draft, onChange }: { readonly draft: Draft; readonly onChange: (patch: Partial<Draft>) => void }) {
  const locale = useBrowserLocale();
  const works = draft.moreWorks;
  const update = (index: number, patch: Partial<Draft["moreWorks"][number]>) =>
    onChange({ moreWorks: works.map((work, at) => (at === index ? { ...work, ...patch } : work)) });
  return (
    <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <legend className="tw-px-1 tw-text-sm tw-font-semibold tw-text-iron-200">{t(locale, "streamSepolia.create.moreWorks")}</legend>
      <p className="tw-m-0 tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.create.moreWorksHelp")}</p>
      {works.map((work, index) => (
        <div key={index} className="tw-flex tw-flex-col tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-3">
          <MediaPicker
            idPrefix={`stream-more-${index}`}
            label={t(locale, "streamSepolia.create.moreWorkArt", { n: String(index + 2) })}
            media={work.media}
            storage={draft.storage}
            onChange={(media) => update(index, { media })}
          />
          <div>
            <label htmlFor={`stream-more-${index}-title`} className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.moreWorkTitle", { n: String(index + 2) })}
            </label>
            <input
              id={`stream-more-${index}-title`}
              className={darkInputClassName}
              maxLength={80}
              value={work.title}
              onChange={(event) => update(index, { title: event.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`stream-more-${index}-description`} className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.description")}
            </label>
            <textarea
              id={`stream-more-${index}-description`}
              className={`${darkInputClassName} tw-h-20 tw-py-2.5`}
              maxLength={600}
              value={work.description}
              onChange={(event) => update(index, { description: event.target.value })}
            />
          </div>
          <div>
            <button type="button" className={SMALL_BUTTON} onClick={() => onChange({ moreWorks: works.filter((_work, at) => at !== index) })}>
              {t(locale, "streamSepolia.create.collaboratorRemove")}
            </button>
          </div>
        </div>
      ))}
      {works.length < 9 ? (
        <div>
          <button
            type="button"
            className={SMALL_BUTTON}
            onClick={() => onChange({ moreWorks: [...works, { media: null, title: "", description: "" }], collaborators: [], shelve: false })}
          >
            {t(locale, "streamSepolia.create.moreWorksAdd")}
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}

/** A checkbox with a title and one line of help, in the form's boxed style. */
function CheckField({
  checked,
  title,
  help,
  onChange,
}: {
  readonly checked: boolean;
  readonly title: string;
  readonly help: string;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <div className="tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-p-3">
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          className="tw-mt-1 tw-accent-primary-500"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>
          <span className="tw-block tw-font-semibold">{title}</span>
          <span className="tw-block tw-text-xs tw-text-iron-400">{help}</span>
        </span>
      </label>
    </div>
  );
}

/** Also store a small preview made from the art, which the on-chain renderer can show inline. */
function PreviewField({ draft, onChange }: { readonly draft: Draft; readonly onChange: (patch: Partial<Draft>) => void }) {
  const locale = useBrowserLocale();
  return (
    <CheckField
      checked={draft.preview}
      title={t(locale, "streamSepolia.create.preview")}
      help={t(locale, "streamSepolia.create.previewHelp", { kb: formatCount(MAX_PREVIEW_BYTES / 1024, locale) })}
      onChange={(preview) => onChange({ preview })}
    />
  );
}

/**
 * The work's fields. Shown and fillable without a wallet; the wallet is asked
 * for only when the steps start. Royalty is the artist's choice only on
 * Independent Stream (on 6529 Stream the network sets the terms).
 */
export function WorkForm({
  draft,
  onChange,
  withRoyalty,
  editionsAvailable,
  artistPlaceholder,
}: {
  readonly draft: Draft;
  readonly onChange: (patch: Partial<Draft>) => void;
  readonly withRoyalty: boolean;
  readonly editionsAvailable: boolean;
  readonly artistPlaceholder: string;
}) {
  const locale = useBrowserLocale();
  const royaltyValid = parseRoyalty(draft.royalty) !== null;
  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      <MediaPicker media={draft.media} storage={draft.storage} onChange={(media) => onChange({ media })} />
      <StorageField draft={draft} onChange={onChange} />
      <div>
        <label htmlFor="stream-create-title" className={FIELD_LABEL}>
          {t(locale, "streamSepolia.create.titleField")}
        </label>
        <input
          id="stream-create-title"
          className={darkInputClassName}
          maxLength={80}
          value={draft.title}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </div>
      <div>
        <label htmlFor="stream-create-description" className={FIELD_LABEL}>
          {t(locale, "streamSepolia.create.description")}
        </label>
        <textarea
          id="stream-create-description"
          className={`${darkInputClassName} tw-h-24 tw-py-2.5`}
          maxLength={600}
          value={draft.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </div>
      <div className="tw-grid tw-gap-5 sm:tw-grid-cols-2">
        <div>
          <label htmlFor="stream-create-artist" className={FIELD_LABEL}>
            {t(locale, "streamSepolia.create.artistName")}
          </label>
          <input
            id="stream-create-artist"
            className={darkInputClassName}
            maxLength={48}
            placeholder={artistPlaceholder}
            value={draft.artistName}
            onChange={(event) => onChange({ artistName: event.target.value })}
          />
        </div>
        {withRoyalty ? (
          <div>
            <label htmlFor="stream-create-royalty" className={FIELD_LABEL}>
              {t(locale, "streamSepolia.create.royalty")}
            </label>
            <input
              id="stream-create-royalty"
              className={darkInputClassName}
              inputMode="decimal"
              value={draft.royalty}
              aria-invalid={!royaltyValid}
              aria-describedby="stream-create-royalty-hint"
              onChange={(event) => onChange({ royalty: event.target.value })}
            />
            <p id="stream-create-royalty-hint" className={HINT}>
              {t(locale, "streamSepolia.create.royaltyHelp")}
            </p>
          </div>
        ) : null}
      </div>
      <EditionsField draft={draft} available={editionsAvailable} onChange={onChange} />
      {withRoyalty ? null : <MoreWorksField draft={draft} onChange={onChange} />}
      {/* On Independent Stream each collaborator signs a consent; offered where the instance takes them. */}
      {draft.moreWorks.length === 0 && (!withRoyalty || getStreamInstance().independentCollaborators) ? (
        <CollaboratorsField draft={draft} onChange={onChange} independent={withRoyalty} />
      ) : null}
      {draft.moreWorks.length > 0 ? null : (
      <CheckField
        checked={draft.shelve}
        title={t(locale, "streamSepolia.create.shelve")}
        help={t(locale, withRoyalty ? "streamSepolia.create.shelveHelpIndependent" : "streamSepolia.create.shelveHelp")}
        onChange={(shelve) => onChange({ shelve })}
      />
      )}
      <LicenseField draft={draft} onChange={onChange} />
      <PreviewField draft={draft} onChange={onChange} />
    </div>
  );
}
