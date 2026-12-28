"use client";

import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { useId, useState, type ReactNode } from "react";
import type { CicStatement } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import NetworkDetails from "./NetworkDetails";
import { useProfileStatements } from "./useProfileStatements";
import UserPageIdentityStatementsStatementsList from "./utils/UserPageIdentityStatementsStatementsList";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import "@/i18n/namespaces/profile-identity-statements";
import UserPageIdentityStatementsContacts from "./contacts/UserPageIdentityStatementsContacts";
import UserPageIdentityAddStatementsHeader from "./header/UserPageIdentityAddStatementsHeader";
import UserPageIdentityStatementsNFTAccounts from "./nft-accounts/UserPageIdentityStatementsNFTAccounts";
import UserPageIdentityStatementsSocialMediaAccounts from "./social-media-accounts/UserPageIdentityStatementsSocialMediaAccounts";
import UserPageIdentityStatementsSocialMediaVerificationPosts from "./social-media-verification-posts/UserPageIdentityStatementsSocialMediaVerificationPosts";

function MatchingSiteStatements({
  matches,
  allMatch,
  profile,
}: {
  readonly matches: CicStatement[];
  readonly allMatch: boolean;
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const count = matches.length;
  const messageLocale = getMessageLocale(
    locale,
    "user.profile.identity.statements.matches.other"
  );
  const category =
    selectPluralCategory(messageLocale, count) === "one" ? "one" : "other";
  const variant = allMatch && count > 1 ? "all" : category;
  return (
    <div>
      <button
        type="button"
        aria-controls={id}
        aria-expanded={expanded}
        className="tw-flex tw-min-h-11 tw-w-full tw-items-center tw-justify-between tw-gap-2 tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-start tw-text-sm tw-font-medium tw-text-iron-400 hover:tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        onClick={() => setExpanded((open) => !open)}
      >
        <span>
          {t(locale, `user.profile.identity.statements.matches.${variant}`, {
            count: formatInteger(locale, count),
          })}
        </span>
        <span className="tw-flex tw-items-center tw-gap-1.5 tw-text-primary-300">
          {t(
            locale,
            expanded
              ? "user.profile.identity.statements.hideMatches"
              : "user.profile.identity.statements.showMatches"
          )}
          <ChevronDownIcon
            aria-hidden="true"
            className={`tw-size-4 tw-shrink-0 ${expanded ? "tw-rotate-180" : ""}`}
          />
        </span>
      </button>
      <div id={id} hidden={!expanded}>
        {expanded && (
          <UserPageIdentityStatementsStatementsList
            statements={matches}
            profile={profile}
            loading={false}
            noItemsMessage=""
          />
        )}
      </div>
    </div>
  );
}

export default function UserPageIdentityStatements({
  profile,
  headerAction,
}: {
  readonly profile: ApiIdentity;
  readonly headerAction?: ReactNode;
}) {
  const locale = useBrowserLocale();

  const {
    network,
    classification,
    hasNetworkStatements,
    matches,
    site,
    isReady,
    networkFailure,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useProfileStatements(profile);
  const showNetwork =
    hasNetworkStatements ||
    (classification !== undefined && classification !== profile.classification);
  const shouldShowStatementGroup = (group: CicStatement[]) =>
    isLoading || group.length > 0;
  const hasDistinct = Object.values(site).some((group) => group.length > 0);
  const hasSite = isLoading || isError || matches.length > 0 || hasDistinct;
  const showNetworkError =
    !!networkFailure && !isError && !hasNetworkStatements;
  const labelSite = showNetwork || (showNetworkError && hasDistinct);

  return (
    <div className="tw-min-w-0 tw-px-4 tw-pt-4 sm:tw-px-6 lg:tw-border-x-0 lg:tw-border-b-0 lg:tw-border-t lg:tw-border-solid lg:tw-border-white/10 lg:tw-pt-6">
      <UserPageIdentityAddStatementsHeader
        profile={profile}
        headerAction={headerAction}
      />
      <div className="tw-mt-4 tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-5 tw-pb-6 lg:tw-pb-8">
        {showNetwork && (
          <NetworkDetails network={network} classification={classification} />
        )}
        {showNetworkError && (
          <div
            role="alert"
            className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-text-sm tw-text-iron-400"
          >
            {t(locale, "identityPage.common.readError")}
            <Button
              variant="secondary"
              size="sm"
              loading={networkFailure.isFetching}
              onClick={() => void networkFailure.retry()}
            >
              {t(locale, "user.profile.identity.statements.retry")}
            </Button>
          </div>
        )}
        {isReady && !hasNetworkStatements && !hasSite && (
          <p
            lang={getMessageLocale(
              locale,
              "user.profile.identity.statements.empty"
            )}
            className="tw-m-0 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500"
          >
            {t(locale, "user.profile.identity.statements.empty")}
          </p>
        )}
        {hasSite && (
          <section
            className={
              labelSite
                ? "tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-5"
                : undefined
            }
          >
            {labelSite && (
              <h4 className="tw-m-0 tw-mb-2 tw-text-base tw-font-semibold tw-text-iron-100">
                {t(locale, "user.profile.identity.statements.savedOnSite")}
              </h4>
            )}
            <div className="tw-grid tw-grid-cols-1 tw-gap-y-5">
              {isError && (
                <div
                  role="alert"
                  className="tw-rounded-lg tw-border tw-border-solid tw-border-red/30 tw-bg-red/10 tw-p-4"
                >
                  <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100">
                    {t(locale, "user.profile.identity.statements.loadError")}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={isFetching || !!networkFailure?.isFetching}
                    className="tw-mt-3"
                    onClick={() => {
                      void refetch();
                      void networkFailure?.retry();
                    }}
                  >
                    {t(locale, "user.profile.identity.statements.retry")}
                  </Button>
                </div>
              )}
              {!isError &&
                shouldShowStatementGroup(site.socialMediaAccounts) && (
                  <div>
                    <UserPageIdentityStatementsSocialMediaAccounts
                      statements={site.socialMediaAccounts}
                      profile={profile}
                      loading={isLoading}
                    />
                  </div>
                )}
              {!isError && shouldShowStatementGroup(site.nftAccounts) && (
                <div>
                  <UserPageIdentityStatementsNFTAccounts
                    statements={site.nftAccounts}
                    profile={profile}
                    loading={isLoading}
                  />
                </div>
              )}

              {!isError && shouldShowStatementGroup(site.contacts) && (
                <div>
                  <UserPageIdentityStatementsContacts
                    statements={site.contacts}
                    profile={profile}
                    loading={isLoading}
                  />
                </div>
              )}
              {!isError &&
                shouldShowStatementGroup(site.socialMediaVerificationPosts) && (
                  <div>
                    <UserPageIdentityStatementsSocialMediaVerificationPosts
                      statements={site.socialMediaVerificationPosts}
                      profile={profile}
                      loading={isLoading}
                    />
                  </div>
                )}
            </div>
            {matches.length > 0 && (
              <MatchingSiteStatements
                key={profile.id}
                profile={profile}
                matches={matches}
                allMatch={!hasDistinct}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
