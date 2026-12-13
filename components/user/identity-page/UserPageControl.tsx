"use client";

import { useCallback, type ReactElement } from "react";
import { useConfig } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import ChainIdentitySession from "@/components/chain-identity/ChainIdentitySession";
import { ChainDelegationsLink } from "@/components/chain-identity/ChainIdentitySummary";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type {
  IdentityControlRead,
  SigningRule,
} from "@/lib/identity-page/chainReads";
import type { SupportedLocale } from "@/i18n/locales";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import {
  ChainReadState,
  ComingRow,
  IDENTITY_CARD_CLASS,
  IdentityFact,
  IdentitySection,
} from "./identityPageUi";
import { identityName } from "./identityName";
import OwnChainScope from "./OwnChainScope";
import {
  OwnToolsConnectLine,
  OwnToolsReadState,
  SigningWallet,
  walletList,
} from "./OwnToolsLines";
import { useBringIntoView } from "./ownSections";
import { readsChain, useIdentityControl } from "./useIdentityChain";
import { useOwnChainTools } from "./useOwnChainTools";

/** What the Control card says while the chain has no answer, else null. */
function controlState({
  summary,
  control,
  name,
  locale,
}: {
  readonly summary: ReturnType<typeof useIdentityChainSummary>;
  readonly control: ReturnType<typeof useIdentityControl>;
  readonly name: string;
  readonly locale: ReturnType<typeof useBrowserLocale>;
}): ReactElement | null {
  if (!readsChain()) {
    return <ChainReadState state="no-gateway" />;
  }
  if (!summary.ready) {
    return <ChainReadState state="reading" />;
  }
  if (summary.identity.isError || control.isError) {
    return (
      <ChainReadState
        state="error"
        onRetry={() => {
          void summary.identity.refetch();
          void control.refetch();
        }}
      />
    );
  }
  if (summary.identity.isPending) {
    return <ChainReadState state="reading" />;
  }
  if (!summary.chainIdentity) {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  }
  return null;
}

/** Who must sign, in words: "2 of 3 wallets sign", and the like. */
function signingWords(locale: SupportedLocale, rule: SigningRule): string {
  if (rule.kind === "other") {
    return t(locale, "identityPage.control.rulesOther");
  }
  const count = formatInteger(locale, rule.n);
  if (rule.n === 1) return t(locale, "identityPage.control.rulesOne");
  if (rule.kind === "atLeast") {
    return t(locale, "identityPage.control.rulesAtLeast", {
      k: formatInteger(locale, rule.k),
      count,
    });
  }
  return t(
    locale,
    rule.kind === "all"
      ? "identityPage.control.rulesAll"
      : "identityPage.control.rulesAny",
    { count }
  );
}

/** Your own signing rules, wallets, recovery code, devices and Auto-approve. */
function OwnControlFacts({ read }: { readonly read: IdentityControlRead }) {
  const locale = useBrowserLocale();
  // Seniority says who changes your wallets only while no policy is in
  // force; under a policy, the signing rules above say who signs.
  const seniors = read.control?.decides ? read.control.seniors : null;
  const walletCount = read.control?.wallets.length ?? null;
  // Without rules, where the next row says which wallets change your
  // wallets, this row says only that there are none.
  const noRulesKey =
    seniors !== null && walletCount !== null
      ? "identityPage.control.noRulesShort"
      : "identityPage.control.noRules";
  const autoApproveOn =
    read.devices === 1
      ? "identityPage.control.autoApproveOn.one"
      : "identityPage.control.autoApproveOn.other";
  return (
    <>
      <IdentityFact label={t(locale, "identityPage.control.signingRules")}>
        {read.rules
          ? signingWords(locale, read.rules.signing)
          : t(locale, noRulesKey)}
      </IdentityFact>
      {seniors !== null && walletCount !== null ? (
        <IdentityFact label={t(locale, "identityPage.control.wallets")}>
          {t(locale, "identityPage.control.seniors", {
            count: formatInteger(locale, seniors),
            total: formatInteger(locale, walletCount),
          })}
        </IdentityFact>
      ) : null}
      <IdentityFact label={t(locale, "identityPage.control.recoveryCode")}>
        {read.rules?.recovery
          ? t(locale, "identityPage.control.recoverySet")
          : t(locale, "identityPage.control.recoveryNotSet")}
      </IdentityFact>
      {read.devices === null || read.autoApprove === null ? (
        // The keys read failed on its own: one line for both rows.
        <IdentityFact label={t(locale, "identityPage.control.devices")}>
          {t(locale, "identityPage.control.devicesUnread")}
        </IdentityFact>
      ) : (
        <>
          <IdentityFact label={t(locale, "identityPage.control.devices")}>
            {t(
              locale,
              read.devices === 1
                ? "identityPage.control.devicesCount.one"
                : "identityPage.control.devicesCount.other",
              { count: formatInteger(locale, read.devices) }
            )}
          </IdentityFact>
          <IdentityFact label={t(locale, "identityPage.control.autoApprove")}>
            {read.autoApprove > 0
              ? t(locale, autoApproveOn, {
                  count: formatInteger(locale, read.autoApprove),
                  total: formatInteger(locale, read.devices),
                })
              : t(locale, "identityPage.control.autoApproveOff")}
          </IdentityFact>
        </>
      )}
      <IdentityFact label={t(locale, "identityPage.control.waiting")}>
        {formatInteger(locale, read.control?.pending.length ?? 0)}
      </IdentityFact>
    </>
  );
}

/**
 * Your own identity's changes on the Control tab, as /network/identity made
 * them: this browser's key, beside the devices, with the wallet that signs
 * under its heading, and the delegations link. While the chain's reads for
 * them come in, or after they failed, a line says so in their place;
 * signed in with a wallet that can't make them, a line names the wallets
 * to connect.
 */
function OwnControlChanges({ profile }: { readonly profile: ApiIdentity }) {
  const config = useConfig();
  const locale = useBrowserLocale();
  const { wallet, data, identity, readState, retry, connectTo } =
    useOwnChainTools(profile);
  const refresh = data.refresh;
  const changed = useCallback(() => {
    void refresh();
  }, [refresh]);
  const shown = wallet !== null && identity !== null;
  useBringIntoView(shown, [
    "chain-identity-session",
    "chain-identity-delegations",
  ]);
  if (!shown) {
    if (connectTo !== null) {
      return (
        <OwnToolsConnectLine
          text={t(locale, "identityPage.own.connectForKey", {
            name: identityName(profile),
            wallets: walletList(connectTo),
          })}
        />
      );
    }
    return <OwnToolsReadState state={readState} onRetry={retry} />;
  }
  return (
    <OwnChainScope ruleVersion={data.ruleVersion}>
      <ChainIdentitySession
        wallet={wallet}
        config={config}
        principalId={identity.principalId}
        sessionKey={data.session.data ?? null}
        pendingKey={data.pendingSession.data ?? null}
        note={<SigningWallet wallet={wallet} />}
        onChanged={changed}
      />
      <ChainDelegationsLink />
    </OwnChainScope>
  );
}

/**
 * The Control tab: whether the identity is merged into another and its
 * groups for everyone; on your own identity also its signing rules,
 * recovery, devices and Auto-approve, read-only here, and this browser's
 * key and the delegations link.
 */
export default function UserPageControl({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const name = identityName(profile);
  const summary = useIdentityChainSummary(profile);
  const chainIdentity = summary.chainIdentity;
  const control = useIdentityControl(
    isOwn ? (chainIdentity?.principalId ?? null) : null
  );

  const state = controlState({ summary, control, name, locale });

  const merged = chainIdentity?.mergedInto
    ? t(locale, "identityPage.control.mergedInto")
    : t(locale, "identityPage.control.notMerged");
  const read = control.data;

  return (
    <div className="tw-space-y-6" data-identity-tab="control">
      <IdentitySection
        id="identity-control"
        heading={t(locale, "identityPage.control.heading")}
      >
        <div className={`${IDENTITY_CARD_CLASS} tw-space-y-4`}>
          {state ?? (
            <dl className="tw-m-0 tw-grid tw-gap-4 sm:tw-grid-cols-2">
              <IdentityFact label={t(locale, "identityPage.control.merged")}>
                {merged}
              </IdentityFact>
              {isOwn && read ? <OwnControlFacts read={read} /> : null}
            </dl>
          )}
          {isOwn && !state && control.isPending ? (
            <ChainReadState state="reading" />
          ) : null}
          {isOwn ? (
            <p className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-400">
              {t(locale, "identityPage.control.readOnly")}
            </p>
          ) : null}
        </div>
        {isOwn ? <OwnControlChanges profile={profile} /> : null}
        <div className={IDENTITY_CARD_CLASS}>
          <ComingRow label={t(locale, "identityPage.control.groups")} />
          {isOwn ? (
            <ComingRow
              label={t(locale, "identityPage.control.recoveryContacts")}
            />
          ) : null}
        </div>
      </IdentitySection>
    </div>
  );
}
