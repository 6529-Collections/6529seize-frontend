"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { CLASSIFICATIONS } from "@/entities/IProfile";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  ChainGatewayError,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import {
  PROFILE_DOC_KEYS,
  type ProfileDoc,
} from "@/lib/chain-identity/profileDoc";
import {
  changesProfileField,
  nextProfileFields,
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";
import type { StoredSessionKey } from "@/lib/chain-identity/sessionKey";
import ChainActionStatus from "./ChainActionStatus";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainSection,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";

const EDITED = [
  PROFILE_DOC_KEYS.classification,
  PROFILE_DOC_KEYS.bio,
  PROFILE_DOC_KEYS.website,
  PROFILE_DOC_KEYS.avatar,
  PROFILE_DOC_KEYS.banner1,
  PROFILE_DOC_KEYS.banner2,
] as const;
type EditedKey = (typeof EDITED)[number];
type Draft = Record<EditedKey, string>;

const LABEL_KEYS = {
  classification: "chainIdentity.profile.classification",
  bio: "chainIdentity.profile.bio",
  website: "chainIdentity.profile.website",
  avatar: "chainIdentity.profile.avatar",
  banner1: "chainIdentity.profile.banner1",
  banner2: "chainIdentity.profile.banner2",
} as const;

/** The name of each colour's Clear button, for a screen reader. */
const CLEAR_KEYS = {
  banner1: "chainIdentity.profile.banner1Clear",
  banner2: "chainIdentity.profile.banner2Clear",
} as const;

/** A colour the picker can show: "#1f3a8a". */
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The colour picker as a round swatch, as 6529.io's settings show it. */
const COLOR_SWATCH_CLASS =
  "tw-block tw-size-10 tw-shrink-0 tw-cursor-pointer tw-overflow-hidden tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-ring-1 tw-ring-iron-700 focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 [&::-moz-color-swatch]:tw-rounded-full [&::-moz-color-swatch]:tw-border-0 [&::-webkit-color-swatch-wrapper]:tw-p-0 [&::-webkit-color-swatch]:tw-rounded-full [&::-webkit-color-swatch]:tw-border-0";

const emptyDraft = (): Draft => ({
  classification: "",
  bio: "",
  website: "",
  avatar: "",
  banner1: "",
  banner2: "",
});

const draftOf = (doc: ProfileDoc | null): Draft => {
  const draft = emptyDraft();
  for (const key of EDITED) {
    draft[key] = doc?.fields.get(key) ?? "";
  }
  return draft;
};

/** Why the current document can't be read, in the person's words. */
const readErrorKey = (error: unknown) => {
  const code = error instanceof ChainGatewayError ? error.code : null;
  if (code === "import_running") {
    return "chainIdentity.profile.readErrorImport" as const;
  }
  if (code === "imported_doc_missing") {
    return "chainIdentity.profile.readErrorImportedDoc" as const;
  }
  return "chainIdentity.profile.readError" as const;
};

/**
 * PROFILE_REPLACE: writes a new profile document with the edited fields and
 * every other field kept, stores it with the gateway, and points the
 * identity at it. This browser's session key signs when it has one.
 */
export default function ChainIdentityProfile({
  wallet,
  config,
  identity,
  sessionKey,
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  readonly sessionKey: StoredSessionKey | null;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const current = useQuery({
    queryKey: [
      QueryKey.CHAIN_IDENTITY,
      "doc",
      identity.profile?.docCid ?? null,
    ],
    queryFn: ({ signal }) => readCurrentProfile(identity, signal),
    staleTime: 60_000,
  });
  // Only what the person changed; the rest reads from the current document.
  const [edits, setEdits] = useState<Partial<Draft>>({});
  // The fee was above what this browser's key signs on its own.
  const [walletSigns, setWalletSigns] = useState(false);
  const draft: Draft = { ...draftOf(current.data?.doc ?? null), ...edits };
  const action = useChainAction(
    () => {
      setEdits({});
      onChanged();
    },
    { onMove: onChanged, wallet }
  );

  // Saving with nothing changed would still cost a fee. An edit counts as a
  // change the way the save counts it.
  const saved = draftOf(current.data?.doc ?? null);
  const edited = Object.entries(edits).some(([key, value]) =>
    changesProfileField(value, saved[key as EditedKey])
  );

  const set = (key: EditedKey, value: string) =>
    setEdits((previous) => ({ ...previous, [key]: value }));

  // Each colour's swatch, so Clear can hand focus to it: the button goes away
  // once the colour is off.
  const swatches = useRef<
    Partial<Record<"banner1" | "banner2", HTMLInputElement | null>>
  >({});

  const start = () => {
    if (!current.data) {
      return;
    }
    const fields = nextProfileFields(current.data.doc, edits);
    setWalletSigns(false);
    void action.prepare(async (progress) => {
      const { draft: prepared, signer } = await prepareProfileReplace(
        identity,
        fields,
        {
          config,
          wallet,
          sessionKey,
          onWalletPrompt: progress.walletPrompt,
          onDocumentSigned: progress.preparing,
          onWalletFallback: () => setWalletSigns(true),
        }
      );
      return { draft: prepared, signer, payer: "identity" };
    });
  };

  // The banner colours as 6529.io's settings pick them: a swatch that opens
  // the colour picker, with the hex kept only as the value.
  const colorField = (key: "banner1" | "banner2") => {
    const value = draft[key];
    const hasColor = HEX_COLOR.test(value);
    const noneId = `chain-profile-${key}-none`;
    return (
      <div key={key}>
        <label htmlFor={`chain-profile-${key}`} className={CHAIN_LABEL_CLASS}>
          {t(locale, LABEL_KEYS[key])}
        </label>
        <div className="tw-flex tw-min-h-10 tw-items-center tw-gap-3">
          <input
            ref={(node) => {
              swatches.current[key] = node;
            }}
            id={`chain-profile-${key}`}
            type="color"
            className={COLOR_SWATCH_CLASS}
            value={hasColor ? value.toLowerCase() : "#000000"}
            aria-describedby={hasColor ? undefined : noneId}
            disabled={action.busy || !current.data}
            onChange={(event) => {
              const picked = event.target.value;
              // The saved colour picked again is no change: it would cost
              // a fee for nothing.
              set(
                key,
                picked.toLowerCase() === saved[key].toLowerCase()
                  ? saved[key]
                  : picked
              );
            }}
          />
          {hasColor ? (
            // A colour set is taken off by saving the field empty.
            <Button
              variant="ghost"
              size="xs"
              aria-label={t(locale, CLEAR_KEYS[key])}
              disabled={action.busy || !current.data}
              onClick={() => {
                // The swatch then reads "Not set" where the button was.
                flushSync(() => set(key, ""));
                swatches.current[key]?.focus();
              }}
            >
              {t(locale, "chainIdentity.profile.colorClear")}
            </Button>
          ) : (
            <span id={noneId} className={CHAIN_HINT_CLASS}>
              {t(locale, "chainIdentity.profile.colorNone")}
            </span>
          )}
        </div>
      </div>
    );
  };

  const textField = (key: Exclude<EditedKey, "classification" | "bio">) => (
    <div key={key}>
      <label htmlFor={`chain-profile-${key}`} className={CHAIN_LABEL_CLASS}>
        {t(locale, LABEL_KEYS[key])}
      </label>
      <input
        id={`chain-profile-${key}`}
        className={CHAIN_INPUT_CLASS}
        value={draft[key]}
        autoComplete="off"
        disabled={action.busy || !current.data}
        onChange={(event) => set(key, event.target.value)}
      />
    </div>
  );

  return (
    <ChainSection
      id="chain-identity-profile"
      heading={t(locale, "chainIdentity.profile.heading")}
      body={t(locale, "chainIdentity.profile.body")}
    >
      {current.isError && (
        <p role="alert" className={`${CHAIN_HINT_CLASS} tw-mb-3`}>
          {t(locale, readErrorKey(current.error))}
        </p>
      )}
      {current.data?.unreadable === true && (
        <p className={`${CHAIN_HINT_CLASS} tw-mb-3`}>
          {t(locale, "chainIdentity.profile.unreadable")}
        </p>
      )}
      <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
        <div>
          <label
            htmlFor="chain-profile-classification"
            className={CHAIN_LABEL_CLASS}
          >
            {t(locale, LABEL_KEYS.classification)}
          </label>
          <select
            id="chain-profile-classification"
            className={CHAIN_INPUT_CLASS}
            value={draft.classification}
            disabled={action.busy || !current.data}
            onChange={(event) => set("classification", event.target.value)}
          >
            <option value="">
              {t(locale, "chainIdentity.profile.classificationNone")}
            </option>
            {Object.values(ApiProfileClassification).map((value) => (
              <option key={value} value={value}>
                {CLASSIFICATIONS[value].title}
              </option>
            ))}
          </select>
        </div>
        {textField("website")}
        <div className="sm:tw-col-span-2">
          <label htmlFor="chain-profile-bio" className={CHAIN_LABEL_CLASS}>
            {t(locale, LABEL_KEYS.bio)}
          </label>
          <textarea
            id="chain-profile-bio"
            className={`${CHAIN_INPUT_CLASS} tw-min-h-24`}
            value={draft.bio}
            maxLength={2000}
            disabled={action.busy || !current.data}
            onChange={(event) => set("bio", event.target.value)}
          />
        </div>
        {textField("avatar")}
        {colorField("banner1")}
        {colorField("banner2")}
      </div>
      <div className="tw-mt-4">
        <Button
          variant="primary"
          size="md"
          disabled={
            action.busy ||
            !current.data ||
            !edited ||
            action.state.kind === "confirm"
          }
          onClick={start}
        >
          {t(locale, "chainIdentity.profile.action")}
        </Button>
      </div>
      <ChainActionStatus
        state={action.state}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
        note={
          walletSigns ? t(locale, "chainIdentity.profile.walletFee") : undefined
        }
      />
    </ChainSection>
  );
}
