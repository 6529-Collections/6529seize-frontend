"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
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
  type PendingProfilePin,
  changesProfileField,
  nextProfileFields,
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";
import type { StoredSessionKey } from "@/lib/chain-identity/sessionKey";
import NetworkStatementEditor from "./NetworkStatementEditor";
import { useChainRuleVersion } from "./chainRuleVersion";
import ProfileFeeRequest, { profileWalletShort } from "./ProfileFeeRequest";
import ProfileImagePicker from "./ProfileImagePicker";
import {
  profileCapabilities,
  checkCurrentProfile,
  pinProfile,
} from "@/lib/identity-content/publication";
import { parseContentCid } from "@/lib/identity-content/contentCid";
import ChainActionStatus from "./ChainActionStatus";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainSection,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";

function isWebsite(value: string) {
  try {
    const parsed = new URL(value);
    return (
      ["https:", "http:"].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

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
export default function ChainIdentityProfile(props: EditorProps) {
  const { identity, wallet } = props;
  return (
    <ProfileEditor
      key={[wallet, identity.principalId, identity.profile?.docCid].join(":")}
      {...props}
    />
  );
}

interface EditorProps {
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  readonly sessionKey: StoredSessionKey | null;
  readonly onChanged: () => void;
  /** Only the managed wallet on the owner's Identity tab. */
  readonly refreshFeeBalance?: (() => void) | undefined;
}

function ProfileEditor({
  wallet,
  config,
  identity,
  sessionKey,
  onChanged,
  refreshFeeBalance,
}: EditorProps) {
  const rule = useChainRuleVersion();
  const [attempt, setAttempt] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const actor = sessionKey?.grantId ?? wallet;
  const locale = useBrowserLocale();
  const retry = useRef<PendingProfilePin | null>(null);
  const [cooling, setCooling] = useState(false);
  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), 10000);
    return () => window.clearTimeout(timer);
  }, [cooling]);
  const context = {
    wallet,
    identity,
    locale,
    onStoreEnd: () => setCooling(true),
  };
  const capability = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "content-capabilities"],
    queryFn: ({ signal }) => profileCapabilities(signal),
    retry: false,
    staleTime: 30_000,
  });
  const [pin, setPin] = useState(false);
  const [uploading, setUploading] = useState(false);
  const current = useQuery({
    queryKey: [
      QueryKey.CHAIN_IDENTITY,
      "doc",
      identity.principalId,
      identity.profile?.docCid ?? null,
    ],
    queryFn: ({ signal }) => readCurrentProfile(identity, signal),
    staleTime: 60_000,
  });
  // Only what the person changed; the rest reads from the current document.
  const [edits, setEdits] = useState<Record<string, string>>({});
  // The fee was above what this browser's key signs on its own.
  const [walletSigns, setWalletSigns] = useState(false);
  const draft: Draft = { ...draftOf(current.data?.doc ?? null), ...edits };
  const action = useChainAction(
    () => {
      setEdits({});
      setPin(false);
      onChanged();
    },
    { onMove: onChanged, wallet }
  );

  // Saving with nothing changed would still cost a fee. An edit counts as a
  // change the way the save counts it.
  const saved = draftOf(current.data?.doc ?? null);
  const record = current.data?.doc;
  const unreadable =
    current.data?.unreadable === true ||
    (record !== null &&
      record !== undefined &&
      (record.principal.toLowerCase() !== identity.principalId.toLowerCase() ||
        record.version !== identity.profile?.version));
  const fields = nextProfileFields(record ?? null, edits);
  const edited = Object.entries(edits).some(([key, value]) =>
    changesProfileField(value, record?.fields.get(key))
  );
  const edit = (changes: Record<string, string>) =>
    setEdits((previous) => ({ ...previous, ...changes }));
  const canPin = capability.isSuccess && capability.data.documents;
  const canUpload = canPin && capability.data.images;
  const locked =
    requesting ||
    action.busy ||
    action.state.kind === "confirm" ||
    uploading ||
    !current.data ||
    current.isError ||
    unreadable;
  const validWebsite =
    !edits["website"]?.trim() || isWebsite(draft.website.trim());
  const disabled =
    locked || !edited || !validWebsite || (pin && (!canPin || cooling));

  const set = (key: EditedKey, value: string) =>
    setEdits((previous) => ({ ...previous, [key]: value }));

  // Each colour's swatch, so Clear can hand focus to it: the button goes away
  // once the colour is off.
  const swatches = useRef<
    Partial<Record<"banner1" | "banner2", HTMLInputElement | null>>
  >({});

  const start = () => {
    if (disabled) return;
    setWalletSigns(false);
    setAttempt(refreshFeeBalance ? actor : null);
    void action.prepare(async (progress) => {
      const { draft: prepared, signer } = await prepareProfileReplace(
        identity,
        fields,
        {
          config,
          wallet,
          sessionKey,
          retry,
          checkCurrent: () => checkCurrentProfile(context),
          ...(pin
            ? {
                pin: (bytes: Uint8Array, cid: Hex) =>
                  pinProfile(context, bytes, cid),
              }
            : {}),
          onWalletPrompt: progress.walletPrompt,
          onDocumentSigned: progress.preparing,
          onWalletFallback: () => setWalletSigns(true),
        }
      );
      return {
        draft: prepared,
        signer: {
          keyType: signer.keyType,
          sign: async (tx) => {
            await checkCurrentProfile(context);
            return signer.sign(tx);
          },
        },
        payer: "identity",
      };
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
      {unreadable && (
        <p className={`${CHAIN_HINT_CLASS} tw-mb-3`}>
          {t(locale, "chainIdentity.profile.unreadable")}
        </p>
      )}
      <fieldset className="tw-min-w-0 tw-border-0 tw-p-0" disabled={locked}>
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
          {!validWebsite && (
            <p role="alert" className={CHAIN_HINT_CLASS}>
              {t(locale, "chainIdentity.profile.badWebsite")}
            </p>
          )}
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
          <NetworkStatementEditor fields={fields} edit={edit} />
          <div className="sm:tw-col-span-2">
            <p className={CHAIN_HINT_CLASS} id="network-media-policy">
              {t(
                locale,
                canUpload
                  ? "chainIdentity.profile.media"
                  : "chainIdentity.profile.noMedia"
              )}
            </p>
            {canUpload && (
              <fieldset
                disabled={cooling}
                className="tw-grid tw-min-w-0 tw-gap-3 tw-border-0 tw-p-0 sm:tw-grid-cols-2"
              >
                <ProfileImagePicker
                  field="avatar"
                  context={context}
                  onBusy={setUploading}
                  onStored={(cid) => set("avatar", cid)}
                />
                <ProfileImagePicker
                  field="banner1"
                  context={context}
                  onBusy={setUploading}
                  onStored={(cid) => edit({ banner1: cid, banner2: "" })}
                />
              </fieldset>
            )}
            {cooling && (
              <p role="status" className={CHAIN_HINT_CLASS}>
                {t(locale, "chainIdentity.profile.pause")}
              </p>
            )}
            {draft.avatar && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => set("avatar", "")}
              >
                {t(locale, "chainIdentity.profile.removePicture")}
              </Button>
            )}
            {parseContentCid(draft.banner1) !== null && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => edit({ banner1: "", banner2: "" })}
              >
                {t(locale, "chainIdentity.profile.removeBanner")}
              </Button>
            )}
          </div>
          {colorField("banner1")}
          {colorField("banner2")}
        </div>
        <div className="tw-mt-4 tw-space-y-3">
          {(canPin || pin) && (
            <label className="tw-flex tw-items-start tw-gap-2 tw-text-sm tw-text-iron-200">
              <input
                type="checkbox"
                checked={pin}
                onChange={(e) => setPin(e.target.checked)}
              />
              {t(locale, "chainIdentity.profile.pin")}
            </label>
          )}
          <p className={CHAIN_HINT_CLASS} id="network-publish-note">
            {t(locale, "chainIdentity.profile.public")}
          </p>
          <Button
            aria-describedby="network-publish-note"
            variant="primary"
            size="md"
            disabled={disabled}
            onClick={start}
          >
            {t(locale, "chainIdentity.profile.action")}
          </Button>
        </div>
      </fieldset>
      {refreshFeeBalance &&
      actor === attempt &&
      action.state.kind === "failed" &&
      profileWalletShort(
        action.state.error,
        rule,
        wallet,
        identity,
        sessionKey !== null && !walletSigns
      ) ? (
        <ProfileFeeRequest
          config={config}
          wallet={wallet}
          disabled={locked}
          refresh={refreshFeeBalance}
          onSigning={setRequesting}
        />
      ) : (
        <ChainActionStatus
          state={action.state}
          onConfirm={() => void action.confirm()}
          onCancel={action.cancel}
          note={
            walletSigns
              ? t(locale, "chainIdentity.profile.walletFee")
              : undefined
          }
        />
      )}
    </ChainSection>
  );
}
