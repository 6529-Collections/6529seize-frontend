import { faSignature } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import "@/i18n/namespaces/profile-identity-statements";
import type { IdentityContent } from "@/lib/identity-content/profileContent";
import type { NetworkGroups } from "./utils/statement-sources";
import { StatementRow } from "./utils/UserPageIdentityStatementsStatement";

const categories = ["socialMediaAccounts", "nftAccounts", "contacts"] as const;

export default function NetworkDetails({
  network,
  classification,
}: {
  readonly network: NetworkGroups;
  readonly classification: IdentityContent["classification"];
}) {
  const locale = useBrowserLocale();
  return (
    <section>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-1">
        <h4 className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-text-base tw-font-semibold tw-text-iron-100">
          <FontAwesomeIcon
            icon={faSignature}
            aria-hidden="true"
            className="tw-size-4 tw-shrink-0 tw-text-iron-400"
          />
          {t(locale, "user.profile.identity.statements.signedOnNetwork")}
        </h4>
        {classification !== undefined && (
          <span className="tw-text-xs tw-text-iron-400">
            {t(locale, "identityPage.networkClassification")} ·{" "}
            {profileClassificationLabel(locale, classification)}
          </span>
        )}
      </div>
      <p className="tw-m-0 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-iron-400">
        {t(locale, "identityPage.networkNotice")}
      </p>
      {categories.map(
        (category) =>
          network[category].length > 0 && (
            <div className="tw-mt-5" key={category}>
              <h5 className="tw-m-0 tw-text-[11px]/4 tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-400">
                {t(
                  locale,
                  `user.profile.identity.statements.${category === "contacts" ? "contact" : category}`
                )}
              </h5>
              <ul className="tw-m-0 tw-mt-1 tw-list-none tw-p-0">
                {network[category].map((item) => (
                  <StatementRow key={item.id} statement={item} signed />
                ))}
              </ul>
            </div>
          )
      )}
    </section>
  );
}
