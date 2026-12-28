import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { tRich } from "@/i18n/messages";
import "@/i18n/namespaces/distribution-plan-actions";
export default function MapDelegationsDone({ contract }: { contract: string }) {
  const locale = useBrowserLocale();
  return (
    <p className="tw-mb-0 tw-text-base tw-font-normal tw-text-white">
      {tRich(locale, "distributionPlanActions.delegationContract", {
        contract: (
          <span key="contract" className="tw-font-bold">
            {contract}
          </span>
        ),
      })}
    </p>
  );
}
