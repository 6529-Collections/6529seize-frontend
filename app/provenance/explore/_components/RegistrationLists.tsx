import type { ReactNode } from "react";
import "@/i18n/namespaces/provenance-explorer";
import type { Registrations } from "@/lib/provenance-core/registry";
import { CARD, H2, H3, HINT, MONO, SMALL } from "../../_components/ui";
import { cidText, integer, tr } from "./explorerText";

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

function Group({
  heading,
  count,
  children,
}: Readonly<{ heading: string; count: number; children: ReactNode }>) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <h3 className={H3}>
        {heading}{" "}
        <span className="tw-font-normal tw-tabular-nums tw-text-iron-400">
          {integer(count)}
        </span>
      </h3>
      {count === 0 ? (
        <p className={SMALL}>{tr("provenance.explorer.registrations.empty")}</p>
      ) : (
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
}: Readonly<{ registrations: Registrations }>) {
  const { canonicalizations, recordTypes, schemas } = registrations;
  return (
    <section
      aria-labelledby="explorer-registrations-heading"
      className={`${CARD} tw-flex tw-flex-col tw-gap-5`}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <h2 id="explorer-registrations-heading" className={H2}>
          {tr("provenance.explorer.registrations.heading")}
        </h2>
        <p className={SMALL}>{tr("provenance.explorer.registrations.intro")}</p>
      </div>
      <Group
        heading={tr("provenance.explorer.registrations.canonicalizations")}
        count={canonicalizations.length}
      >
        {canonicalizations.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-0.5">
              <Field term={tr("provenance.explorer.registrations.specCid")}>
                {cidText(entry.specCid)}
              </Field>
              <Field term={tr("provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
      <Group
        heading={tr("provenance.explorer.registrations.recordTypes")}
        count={recordTypes.length}
      >
        {recordTypes.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0">
              <Field term={tr("provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
      <Group
        heading={tr("provenance.explorer.registrations.schemas")}
        count={schemas.length}
      >
        {schemas.map((entry) => (
          <li key={entry.id} className={ITEM}>
            <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
              {entry.literal}
            </span>
            <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-0.5">
              <Field term={tr("provenance.explorer.registrations.cid")}>
                {cidText(entry.cid)}
              </Field>
              <Field
                term={tr("provenance.explorer.registrations.documentLength")}
              >
                {entry.documentLength === 0
                  ? tr("provenance.explorer.none")
                  : tr("provenance.explorer.registrations.bytes", {
                      count: integer(entry.documentLength),
                    })}
              </Field>
              <Field term={tr("provenance.explorer.registrations.id")}>
                {entry.id}
              </Field>
            </dl>
          </li>
        ))}
      </Group>
    </section>
  );
}
