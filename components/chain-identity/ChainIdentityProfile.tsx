"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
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
import IdentityFormSelect from "./IdentityFormSelect";
import NetworkStatementEditor from "./NetworkStatementEditor";
import { useChainRuleVersion } from "./chainRuleVersion";
import ProfileFeeRequest, { profileWalletShort } from "./ProfileFeeRequest";
import ProfileMediaEditor from "./ProfileMediaEditor";
import {
  profileCapabilities,
  checkCurrentProfile,
  pinProfile,
} from "@/lib/identity-content/publication";
import ChainActionStatus from "./ChainActionStatus";
import IdentityFormPanel, {
  HELP,
  INPUT,
  LABEL,
  ROW,
  ROW_FIRST,
  TEXTAREA,
} from "./IdentityFormPanel";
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
} as const;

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
  // Keep the session across document refreshes. Switching away and back
  // starts a new session, even if the wallet and identity match again.
  const owner = [wallet, identity.principalId].join(":");
  const session = useMemo(() => Symbol(owner), [owner]);
  const activeSession = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    activeSession.current = session;
    return () => {
      activeSession.current = null;
    };
  }, [session]);
  return (
    <ProfileEditor
      key={[owner, identity.profile?.docCid].join(":")}
      {...props}
      onSaved={(final) => {
        if (activeSession.current === session) props.onSaved?.(final);
      }}
    />
  );
}

interface EditorProps {
  readonly embedded?: boolean;
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  readonly sessionKey: StoredSessionKey | null;
  readonly onChanged: () => void;
  readonly onSaved?: (final: boolean) => void;
  /** Only the managed wallet on the owner's Identity tab. */
  readonly refreshFeeBalance?: (() => void) | undefined;
}

function ProfileEditor({
  wallet,
  config,
  identity,
  sessionKey,
  onChanged,
  onSaved,
  refreshFeeBalance,
  embedded = false,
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
  const status = useRef<HTMLDivElement>(null);
  const action = useChainAction(
    (_, final) => {
      setEdits({});
      setPin(false);
      onChanged();
      onSaved?.(final);
    },
    { onMove: onChanged, wallet }
  );
  const stage = action.state.kind;
  useEffect(() => {
    if (embedded && stage !== "idle" && stage !== "done") {
      status.current?.scrollIntoView({ block: "nearest" });
    }
  }, [embedded, stage]);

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

  return (
    <IdentityFormPanel
      id="chain-identity-profile"
      heading={t(locale, "chainIdentity.profile.heading")}
      embedded={embedded}
    >
      <fieldset
        className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        disabled={locked}
      >
        <div className={ROW_FIRST}>
          <div>
            <p className={HELP}>{t(locale, "chainIdentity.profile.body")}</p>
            {current.isError && (
              <p role="alert" className={`${HELP} tw-mt-3`}>
                {t(locale, readErrorKey(current.error))}
              </p>
            )}
            {unreadable && (
              <p className={`${HELP} tw-mt-3`}>
                {t(locale, "chainIdentity.profile.unreadable")}
              </p>
            )}
          </div>
          <div className="tw-grid tw-min-w-0 tw-gap-5 @lg/own:tw-grid-cols-2">
            <IdentityFormSelect
              id="chain-profile-classification"
              label={t(locale, LABEL_KEYS.classification)}
              value={draft.classification}
              disabled={locked}
              onChange={(value) => set("classification", value)}
              options={[
                {
                  value: "",
                  label: t(locale, "chainIdentity.profile.classificationNone"),
                },
                ...Object.values(ApiProfileClassification).map((value) => ({
                  value,
                  label: profileClassificationLabel(locale, value),
                })),
              ]}
            />
            <div className="tw-min-w-0">
              <label htmlFor="chain-profile-website" className={LABEL}>
                {t(locale, LABEL_KEYS.website)}
              </label>
              <input
                id="chain-profile-website"
                className={INPUT}
                value={draft.website}
                aria-invalid={!validWebsite}
                aria-describedby={
                  validWebsite ? undefined : "chain-profile-website-error"
                }
                autoComplete="off"
                disabled={action.busy || !current.data}
                onChange={(event) => set("website", event.target.value)}
              />
              {!validWebsite && (
                <p
                  id="chain-profile-website-error"
                  role="alert"
                  className={`${HELP} tw-mt-2`}
                >
                  {t(locale, "chainIdentity.profile.badWebsite")}
                </p>
              )}
            </div>
            <div className="@lg/own:tw-col-span-2">
              <label htmlFor="chain-profile-bio" className={LABEL}>
                {t(locale, LABEL_KEYS.bio)}
              </label>
              <textarea
                id="chain-profile-bio"
                className={TEXTAREA}
                value={draft.bio}
                maxLength={2000}
                disabled={action.busy || !current.data}
                onChange={(event) => set("bio", event.target.value)}
              />
            </div>
          </div>
        </div>
        <NetworkStatementEditor fields={fields} edit={edit} disabled={locked} />
        <ProfileMediaEditor
          context={context}
          draft={draft}
          saved={saved}
          canUpload={canUpload}
          locked={locked}
          cooling={cooling}
          edit={edit}
          onBusy={setUploading}
        />
        <div className={ROW}>
          {(canPin || pin) && (
            <div className="tw-min-w-0 @4xl/own:tw-col-start-2 @4xl/own:tw-row-start-1">
              <label className="tw-flex tw-max-w-2xl tw-cursor-pointer tw-items-start tw-gap-3 tw-text-sm tw-leading-5 tw-text-iron-200 [overflow-wrap:anywhere]">
                <input
                  type="checkbox"
                  className="tw-form-checkbox tw-m-0 tw-size-5 tw-shrink-0 tw-cursor-pointer tw-rounded tw-border tw-border-solid tw-border-white/20 tw-bg-white/[0.045] tw-text-primary-400 focus:tw-ring-0 focus:tw-ring-offset-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 contrast-more:tw-border-iron-500"
                  checked={pin}
                  onChange={(e) => setPin(e.target.checked)}
                />
                {t(locale, "chainIdentity.profile.pin")}
              </label>
            </div>
          )}
          <p
            className={`${HELP} @4xl/own:tw-col-start-1 @4xl/own:tw-row-span-2 @4xl/own:tw-row-start-1`}
            id="network-publish-note"
          >
            {t(locale, "chainIdentity.profile.public")}
          </p>
          <div className="@4xl/own:tw-col-start-2 @4xl/own:tw-row-start-2">
            <Button
              aria-describedby="network-publish-note"
              variant="primary"
              size="md"
              className="tw-w-full @lg/own:tw-w-auto"
              disabled={disabled}
              loading={embedded && action.busy}
              onClick={start}
            >
              {t(locale, "chainIdentity.profile.action")}
            </Button>
          </div>
        </div>
      </fieldset>
      <div
        ref={status}
        className={
          action.state.kind === "idle"
            ? undefined
            : "-tw-mt-3 tw-px-5 tw-pb-6 @xl/own:tw-px-7 @xl/own:tw-pb-7 @4xl/own:tw-pl-[25.75rem]"
        }
      >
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
      </div>
    </IdentityFormPanel>
  );
}
