import type { ReactNode } from "react";
import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { Overview, Registrations } from "@/lib/provenance-core/registry";
import { H2, H3, HINT, MONO, SMALL } from "../../_components/ui";
import { cidText, integer, pluralKey } from "./explorerText";

function Field({
  term,
  children,
}: Readonly<{ term: string; children: ReactNode }>) {
  return (
    <div className="tw-flex tw-flex-wrap tw-gap-x-2">
      <dt className={HINT}>{term}</dt>
      <dd className={`tw-m-0 ${MONO}`}>{children}</dd>
    </div>
  );
}

/**
 * One kind of registration. `total` is the count the registry gives and `shown` the number read,
 * at most `MAX_REGISTRATIONS`, from the first registered.
 */
function Group({
  heading,
  shown,
  total,
  children,
}: Readonly<{
  heading: string;
  shown: number;
  total: number;
  children: ReactNode;
}>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <h4 className={H3}>
        {heading}{" "}
        <span className="tw-font-normal tw-tabular-nums tw-text-iron-400">
          {integer(locale, total)}
        </span>
      </h4>
      {shown < total ? (
        <p className={HINT}>
          {t(locale, "provenance.explorer.list.first", {
            shown: integer(locale, shown),
            total: integer(locale, total),
          })}
        </p>
      ) : null}
      {total === 0 ? (
        <p className={SMALL}>
          {t(locale, "provenance.explorer.registrations.empty")}
        </p>
      ) : null}
      {shown === 0 ? null : (
        <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-3 tw-p-0">
          {children}
        </ul>
      )}
    </div>
  );
}

const ITEM =
  "tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-border-l-2 tw-border-solid tw-border-iron-700 tw-pl-3";

/** The canonicalizations, record types and schemas the owner registered. */
export default function RegistrationLists({
  registrations,
  overview,
}: Readonly<{ registrations: Registrations; overview: Overview }>) {
  const locale = useBrowserLocale();
  const { canonicalizations, recordTypes, schemas } = registrations;
  return (
    <section
      aria-labelledby="explorer-registrations-heading"
      className={`tw-flex tw-min-w-0 tw-flex-col tw-gap-5`}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <h3 id="explorer-registrations-heading" className={H2}>
          {t(locale, "provenance.explorer.registrations.heading")}
        </h3>
        <p className={SMALL}>
          {t(locale, "provenance.explorer.registrations.intro")}
        </p>
      </div>
      <Group
        heading={t(
          locale,
          "provenance.explorer.registrations.canonicalizations"
        )}
        shown={canonicalizations.length}
        total={overview.canonicalizationCount}
      >
        {canonicalizations.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-0.5">
              <Field
                term={t(locale, "provenance.explorer.registrations.specCid")}
              >
                {cidText(locale, entry.specCid)}
              </Field>
              <Field term={t(locale, "provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
      <Group
        heading={t(locale, "provenance.explorer.registrations.recordTypes")}
        shown={recordTypes.length}
        total={overview.recordTypeCount}
      >
        {recordTypes.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0">
              <Field term={t(locale, "provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
      <Group
        heading={t(locale, "provenance.explorer.registrations.schemas")}
        shown={schemas.length}
        total={overview.schemaCount}
      >
        {schemas.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-0.5">
              <Field term={t(locale, "provenance.explorer.registrations.cid")}>
                {cidText(locale, entry.cid)}
              </Field>
              <Field
                term={t(
                  locale,
                  "provenance.explorer.registrations.documentLength"
                )}
              >
                {entry.documentLength === 0
                  ? t(locale, "provenance.explorer.none")
                  : t(
                      locale,
                      pluralKey(locale, entry.documentLength, {
                        one: "provenance.explorer.registrations.byte",
                        other: "provenance.explorer.registrations.bytes",
                      }),
                      { count: integer(locale, entry.documentLength) }
                    )}
              </Field>
              <Field term={t(locale, "provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
    </section>
  );
}
