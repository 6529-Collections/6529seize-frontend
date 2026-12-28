import { useIdentityContent } from "@/components/user/identity-page/useIdentityContent";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

export default function NetworkDetails({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { content } = useIdentityContent(profile);
  if (
    !content ||
    content.imported ||
    (content.classification === undefined &&
      (content.statements?.length ?? 0) === 0)
  )
    return null;
  return (
    <section className="tw-mb-5 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-p-4">
      <h3 className="tw-mb-1 tw-text-base tw-font-semibold">
        {t(locale, "identityPage.networkDetails")}
      </h3>
      <p className="tw-mb-3 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.networkNotice")}
      </p>
      <dl className="tw-mb-0 tw-grid tw-gap-3 tw-text-sm [overflow-wrap:anywhere]">
        {content.classification !== undefined && (
          <div>
            <dt className="tw-text-iron-300">
              {t(locale, "identityPage.networkClassification")}
            </dt>
            <dd className="tw-m-0">
              {profileClassificationLabel(locale, content.classification)}
            </dd>
          </div>
        )}
        {content.statements?.map((item) => (
          <div key={item.key}>
            <dt className="tw-text-iron-300">{item.label}</dt>
            <dd className="tw-m-0 tw-whitespace-pre-wrap">
              <bdi>{item.value}</bdi>
              {item.comment && (
                <div className="tw-text-iron-300">
                  <bdi>{item.comment}</bdi>
                </div>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
