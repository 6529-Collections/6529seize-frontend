"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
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
import { readsChain, useIdentityControl } from "./useIdentityChain";

/**
 * The Control tab, read-only on 6529.io: whether the identity is merged
 * into another and its groups for everyone; on your own identity also its
 * signing rules, recovery, devices and Auto-approve.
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

  let state = null;
  if (!readsChain()) {
    state = <ChainReadState state="no-gateway" />;
  } else if (summary.identity.isError || control.isError) {
    state = (
      <ChainReadState
        state="error"
        onRetry={() => {
          void summary.identity.refetch();
          void control.refetch();
        }}
      />
    );
  } else if (summary.identity.isPending) {
    state = <ChainReadState state="reading" />;
  } else if (!chainIdentity) {
    state = (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  }

  const merged = chainIdentity?.mergedInto
    ? t(locale, "identityPage.control.mergedInto")
    : t(locale, "identityPage.control.notMerged");
  const read = control.data;
  const seniors = read?.control?.seniors ?? null;
  const walletCount = read?.control?.wallets.length ?? null;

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
              {isOwn && read ? (
                <>
                  <IdentityFact
                    label={t(locale, "identityPage.control.signingRules")}
                  >
                    {read.rules
                      ? t(locale, "identityPage.control.rules", {
                          count: formatInteger(locale, read.rules.members),
                        })
                      : t(locale, "identityPage.control.noRules")}
                  </IdentityFact>
                  {seniors !== null && walletCount !== null ? (
                    <IdentityFact
                      label={t(locale, "identityPage.control.wallets")}
                    >
                      {t(locale, "identityPage.control.seniors", {
                        count: formatInteger(locale, seniors),
                        total: formatInteger(locale, walletCount),
                      })}
                    </IdentityFact>
                  ) : null}
                  <IdentityFact
                    label={t(locale, "identityPage.control.recoveryCode")}
                  >
                    {read.rules?.recovery
                      ? t(locale, "identityPage.control.recoverySet")
                      : t(locale, "identityPage.control.recoveryNotSet")}
                  </IdentityFact>
                  <IdentityFact
                    label={t(locale, "identityPage.control.devices")}
                  >
                    {t(
                      locale,
                      read.devices === 1
                        ? "identityPage.control.devicesCount.one"
                        : "identityPage.control.devicesCount.other",
                      { count: formatInteger(locale, read.devices) }
                    )}
                  </IdentityFact>
                  <IdentityFact
                    label={t(locale, "identityPage.control.autoApprove")}
                  >
                    {read.autoApprove > 0
                      ? t(locale, "identityPage.control.autoApproveOn", {
                          count: formatInteger(locale, read.autoApprove),
                        })
                      : t(locale, "identityPage.control.autoApproveOff")}
                  </IdentityFact>
                  <IdentityFact
                    label={t(locale, "identityPage.control.waiting")}
                  >
                    {formatInteger(locale, read.control?.pending.length ?? 0)}
                  </IdentityFact>
                </>
              ) : null}
            </dl>
          )}
          {isOwn && !state && control.isPending ? (
            <ChainReadState state="reading" />
          ) : null}
          {isOwn ? (
            <p className="tw-m-0 tw-text-[13px] tw-leading-5 tw-text-iron-400">
              {t(locale, "identityPage.control.readOnly")}{" "}
              <Link
                href="/network/identity"
                className="desktop-hover:hover:tw-text-primary-200 tw-font-medium tw-text-primary-300 tw-no-underline"
              >
                {t(locale, "identityPage.control.changeLink")}
              </Link>
            </p>
          ) : null}
        </div>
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
