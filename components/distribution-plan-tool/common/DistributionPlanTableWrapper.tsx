import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";
export default function DistributionPlanTableWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = useBrowserLocale();

  return (
    <div className="tw-flow-root">
      <section
        aria-label={t(locale, "emma.scrollableDataTable")}
        className="tw-w-full tw-max-w-full tw-overflow-x-auto tw-overscroll-x-contain tw-rounded-lg tw-pb-1 tw-ring-1 tw-ring-white/10 tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-iron-700/70 desktop-hover:hover:tw-scrollbar-thumb-iron-500"
      >
        <table className="tw-min-w-full tw-divide-y tw-divide-iron-700/60">
          {children}
        </table>
      </section>
    </div>
  );
}
