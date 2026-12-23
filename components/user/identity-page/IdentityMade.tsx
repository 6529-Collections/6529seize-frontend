"use client";

import { selectCountKey } from "@/i18n/count-key";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import {
  ChainReadState,
  IDENTITY_CARD_CLASS,
  IdentitySection,
} from "./identityPageUi";
import { readsChain, useMade } from "./useIdentityChain";

/** The Collected tab's "Made": the works and collections it made on the chain. */
export default function IdentityMade({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { chainIdentity, identity, ready } = useIdentityChainSummary(profile);
  const made = useMade(chainIdentity?.principalId ?? null);
  if (!readsChain() || (ready && identity.isSuccess && !chainIdentity)) {
    return null;
  }
  let body;
  if (ready && (identity.isError || made.isError)) {
    body = (
      <ChainReadState
        state="error"
        onRetry={() => {
          void identity.refetch();
          void made.refetch();
        }}
      />
    );
  } else if (!made.data) {
    body = <ChainReadState state="reading" />;
  } else if (made.data.works === 0 && made.data.collections === 0) {
    body = (
      <p className="tw-m-0 tw-text-balance tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500">
        {t(locale, "identityPage.collected.madeNone")}
      </p>
    );
  } else {
    const { works, collections } = made.data;
    body = (
      <p className="tw-m-0 tw-text-base tw-text-iron-100">
        {t(locale, "identityPage.collected.madeCounts", {
          works: t(
            locale,
            selectCountKey(locale, works, {
              one: "identityPage.collected.works.one",
              other: "identityPage.collected.works.other",
              few: "identityPage.collected.works.few",
            }),
            { count: formatInteger(locale, works) }
          ),
          collections: t(
            locale,
            selectCountKey(locale, collections, {
              one: "identityPage.collected.collections.one",
              other: "identityPage.collected.collections.other",
              few: "identityPage.collected.collections.few",
            }),
            { count: formatInteger(locale, collections) }
          ),
        })}
      </p>
    );
  }
  return (
    <div className="tw-mt-10" data-identity-made="">
      <IdentitySection
        id="identity-made"
        heading={t(locale, "identityPage.collected.made")}
      >
        <div className={IDENTITY_CARD_CLASS}>{body}</div>
      </IdentitySection>
    </div>
  );
}
