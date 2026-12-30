import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-rep";
import { getMessageLocale, t } from "@/i18n/messages";
import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";
import RepCategorySearchItem from "./RepCategorySearchItem";

const NO_DISABLED_CATEGORIES: string[] = [];

function getStatusKey(
  tooShort: boolean,
  loading: boolean,
  failed: boolean,
  hasResults: boolean
) {
  if (tooShort) return "rep.categories.search.minChars";
  if (loading) return "rep.categories.search.loading";
  if (failed) return "rep.categories.search.error";
  return hasResults ? null : "common.noResults";
}

export default function RepCategorySearchDropdown({
  open,
  resultsId,
  tooShort = false,
  loading = false,
  failed = false,
  categories,
  selected,
  disabledCategories = NO_DISABLED_CATEGORIES,
  onSelect,
}: {
  readonly open: boolean;
  readonly resultsId?: string;
  readonly tooShort?: boolean;
  readonly loading?: boolean;
  readonly failed?: boolean;
  readonly categories: string[];
  readonly selected: string | null;
  readonly disabledCategories?: string[] | undefined;
  readonly onSelect: (newV: string) => void;
}) {
  const locale = useBrowserLocale();
  const reducedMotion = useReducedMotion();
  if (!open) return null;

  const statusKey = getStatusKey(
    tooShort,
    loading,
    failed,
    categories.length > 0
  );
  return (
    <LazyMotion features={domAnimation}>
      <m.div
        id={resultsId}
        className="tw-absolute tw-z-50 tw-mt-1.5 tw-max-h-52 tw-w-full tw-overflow-y-auto tw-overflow-x-hidden tw-overscroll-contain tw-rounded-lg tw-bg-iron-900 tw-py-1 tw-shadow-2xl tw-ring-1 tw-ring-white/10"
        initial={reducedMotion ? false : { opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <output
          id={resultsId ? `${resultsId}-status` : undefined}
          lang={statusKey ? getMessageLocale(locale, statusKey) : undefined}
        >
          {statusKey && (
            <span className="tw-block tw-break-words tw-px-4 tw-py-2 tw-text-sm tw-font-medium tw-text-white">
              {t(locale, statusKey)}
            </span>
          )}
        </output>
        {categories.length > 0 && (
          <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-px-2">
            {categories.map((category) => (
              <RepCategorySearchItem
                key={category}
                category={category}
                selected={selected}
                disabledCategories={disabledCategories}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}
      </m.div>
    </LazyMotion>
  );
}
