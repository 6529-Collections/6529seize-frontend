import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { formatList, selectPluralCategory } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import type {
  OnchainMuseumRecord,
  OnchainRecordState,
} from "@/lib/museum/onchain/museum";
import {
  asRecord,
  bodyOf,
  familyOf,
  identifiersOf,
  museumExtString,
  ONCHAIN_MUSEUM_BASE_PATH,
  ONCHAIN_MUSEUM_TEXTS_HREF,
  onchainMuseumRecordHref,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import {
  observedSubject,
  workMediaState,
} from "@/lib/museum/onchain/recordData";
import {
  codeWords,
  compactIdRange,
  httpsHost,
  parseAccessionStatement,
  valueWords,
} from "@/lib/museum/onchain/recordFormat";
import {
  isGenerative,
  workImage,
  worksAbout,
} from "@/lib/museum/onchain/works";
import { formatRecordDate } from "../../_components/labels";
import { StateBadge, TEXT_LINK } from "../../_components/OnchainParts";
import { EntityLink } from "../../_components/RecordFacts";

const locale = DEFAULT_LOCALE;

const STATE_DETAIL_KEYS = {
  nonconforming: "museum.onchain.stateDetail.nonconforming",
  mismatch: "museum.onchain.stateDetail.mismatch",
  unavailable: "museum.onchain.stateDetail.unavailable",
  unsupported: "museum.onchain.stateDetail.unsupported",
  deleted: "museum.onchain.stateDetail.deleted",
} as const satisfies Record<
  Exclude<OnchainRecordState, "verified">,
  MessageKey
>;

const TEXT_DETAIL_KEYS = {
  text_mismatch: "museum.onchain.stateDetail.textMismatch",
  text_unavailable: "museum.onchain.stateDetail.textUnavailable",
  text_unsupported: "museum.onchain.stateDetail.textUnsupported",
  text_reference: "museum.onchain.stateDetail.textUnsupported",
} as const satisfies Record<string, MessageKey>;

/**
 * What the check established, beside the badge that names its result. A
 * verified record matches the hash stored in the registry and, when it was
 * fetched by it, its IPFS content ID; the bytes themselves are on IPFS.
 * @api Exported for its copy test.
 */
export function stateDetail(
  record: OnchainMuseumRecord,
  fixture: boolean
): string {
  if (record.state === "verified" && fixture) {
    return t(
      locale,
      record.text === null
        ? "museum.onchain.stateDetail.verifiedFixture"
        : "museum.onchain.stateDetail.verifiedTextFixture"
    );
  }
  if (record.state === "verified") {
    const cid = record.cidMatches === true;
    if (record.text === null) {
      return t(
        locale,
        cid
          ? "museum.onchain.record.verifiedWithCid"
          : "museum.onchain.record.verifiedHash"
      );
    }
    return t(
      locale,
      cid
        ? "museum.onchain.record.verifiedTextWithCid"
        : "museum.onchain.record.verifiedTextHash"
    );
  }
  const check = record.check ?? "";
  if (Object.hasOwn(TEXT_DETAIL_KEYS, check)) {
    return t(locale, TEXT_DETAIL_KEYS[check as keyof typeof TEXT_DETAIL_KEYS]);
  }
  return t(locale, STATE_DETAIL_KEYS[record.state]);
}

/** Rich copy with each placeholder's node keyed by its position. */
function Rich({
  parts,
}: Readonly<{ parts: ReadonlyArray<string | ReactNode> }>) {
  return (
    <>
      {parts.map((part, index) => (
        // The parts are a fixed template's pieces, in order.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}

const ACCESSION_SENTENCE_KEYS = {
  one: "museum.onchain.decision.accessionOne",
  other: "museum.onchain.decision.accessionOther",
} as const satisfies Record<string, MessageKey>;

/**
 * A decision's statement. The Museum's tooling assembles accession
 * statements from fields; those read as a sentence here, and the statement
 * as stored stays one click away. Any other statement is shown as stored.
 */
export function DecisionStatement({
  statement,
}: Readonly<{ statement: string }>) {
  const parsed = parseAccessionStatement(statement);
  if (parsed === null) return <>{statement}</>;
  const range = compactIdRange(parsed.objects);
  let objects = "";
  if (range?.kind === "single") objects = range.id;
  else if (range?.kind === "range") {
    objects = t(locale, "museum.onchain.decision.range", {
      first: range.first,
      last: range.last,
    });
  } else if (range?.kind === "list") objects = formatList(locale, range.ids);
  const category = selectPluralCategory(locale, parsed.count);
  return (
    <span className="tw-block tw-space-y-2">
      <span className="tw-block">
        {t(
          locale,
          category === "one"
            ? ACCESSION_SENTENCE_KEYS.one
            : ACCESSION_SENTENCE_KEYS.other,
          {
            institution: parsed.institution,
            count: parsed.count,
            objects,
            method: codeWords(parsed.method),
            date: formatRecordDate(parsed.acceptedAt),
          }
        )}
      </span>
      <details className="tw-text-iron-300">
        <summary className="tw-cursor-pointer tw-text-primary-300 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
          {t(locale, "museum.onchain.decision.stored")}
        </summary>
        <span className="tw-mt-2 tw-block tw-break-words">{statement}</span>
      </details>
    </span>
  );
}

/** An accessioned object titled with its number, unlike its work's title. */
function objectTitle(record: OnchainMuseumRecord, label: string): string {
  const number = identifiersOf(record, "accession_number")[0];
  return number === undefined || label.includes(number)
    ? label
    : t(locale, "museum.onchain.record.objectTitle", { label, number });
}

/**
 * A status observation of a web page, titled by what it was about and what
 * it found: the record that cites the page, else the page's host.
 */
function statusObservationTitle(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  label: string
): string {
  const body = bodyOf(record);
  const host = httpsHost(body["target"]);
  const result = asRecord(body["result"]);
  const status = result?.["source_status"] ?? result?.["drop_type"];
  const observedTo = body["observed_to"];
  if (host === null || typeof status !== "string") return label;
  const subject = observedSubject(view, record);
  const date = formatRecordDate(
    typeof observedTo === "string"
      ? observedTo
      : (record.profile?.effectiveAt ?? "")
  );
  return t(
    locale,
    subject === null
      ? "museum.onchain.observation.titleHost"
      : "museum.onchain.observation.titleSubject",
    {
      subject: subject === null ? "" : view.labelOf(subject),
      host,
      status: valueWords(status),
      date,
    }
  );
}

/** The page title: the record's label, or a fuller one where it falls short. */
export function recordTitle(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string {
  const label = view.labelOf(record);
  const family = familyOf(record);
  const kind = record.profile?.kind;
  if (family === "PRV_ENTITY" && kind === "object") {
    return objectTitle(record, label);
  }
  if (family === "PRV_OBSERVATION" && kind === "api_status") {
    return statusObservationTitle(view, record, label);
  }
  return label;
}

const RELATION_SENTENCE_KEYS: Readonly<Record<string, MessageKey>> = {
  created_by: "museum.onchain.relationSentence.created_by",
  member_of: "museum.onchain.relationSentence.member_of",
  documents: "museum.onchain.relationSentence.documents",
  held_by: "museum.onchain.relationSentence.held_by",
};

/** A reference inside a sentence: an underlined link when it is a record. */
function SentenceRef({
  view,
  value,
}: Readonly<{ view: OnchainMuseumView; value: unknown }>) {
  const link = view.resolveRef(value);
  return link.href === null ? (
    <EntityLink link={link} />
  ) : (
    <Link href={link.href} className={TEXT_LINK}>
      {link.label}
    </Link>
  );
}

/** A relation as a plain sentence, each end a link to its record. */
function RelationSentence({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const { source, target } = bodyOf(record);
  const kind = record.profile?.kind ?? "";
  const key = Object.hasOwn(RELATION_SENTENCE_KEYS, kind)
    ? RELATION_SENTENCE_KEYS[kind]
    : undefined;
  return (
    <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-100">
      <Rich
        parts={tRich<ReactNode>(
          locale,
          key ?? "museum.onchain.relationSentence.other",
          {
            source: <SentenceRef view={view} value={source} />,
            target: <SentenceRef view={view} value={target} />,
          }
        )}
      />
    </p>
  );
}

/** Why a work shows no image, said once, with its live generator. */
function NoImageNote({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const route = museumExtString(record, "canonical_route");
  const media = workMediaState(view, record);
  const generative = isGenerative(record);
  const sentences = [
    ...(generative ? [t(locale, "museum.onchain.work.generative")] : []),
    t(
      locale,
      media.stillCatalogued
        ? "museum.onchain.work.stillCatalogued"
        : "museum.onchain.work.noStill"
    ),
  ];
  const generator = generative ? media.generatorUrl : null;
  const site = route?.startsWith("/museum/network/") === true ? route : null;
  return (
    <div className="tw-space-y-1 tw-text-sm tw-leading-6 tw-text-iron-300">
      <p className="tw-m-0">{sentences.join(" ")}</p>
      {generator === null && site === null ? null : (
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-5 tw-gap-y-1">
          {generator === null ? null : (
            <a
              href={generator}
              rel="noreferrer"
              aria-label={t(locale, "museum.onchain.work.generatorLinkLabel")}
              className={TEXT_LINK}
            >
              {t(locale, "museum.onchain.work.generatorLink")}
            </a>
          )}
          {site === null ? null : (
            <Link href={site} className={TEXT_LINK}>
              {t(locale, "museum.onchain.image.siteLink")}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

function TextContext({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const group = view.textGroupOf(record);
  const named = worksAbout(view, record);
  // A text about one or a few works names them.
  const works = named.length > 0 && named.length <= 3 ? named : [];
  const authors = bodyOf(record)["authors"];
  const unsigned = !Array.isArray(authors) || authors.length === 0;
  return (
    <>
      {group === null ? null : (
        <p className="tw-m-0 tw-text-base tw-text-iron-200">
          {t(locale, "museum.onchain.record.partOf")}{" "}
          <Link
            href={
              group.contextHref ??
              `${ONCHAIN_MUSEUM_TEXTS_HREF}#${group.anchor}`
            }
            className={TEXT_LINK}
          >
            {group.heading}
          </Link>
        </p>
      )}
      {works.length === 0 ? null : (
        <p className="tw-m-0 tw-text-base tw-text-iron-200">
          {t(locale, "museum.onchain.record.about")}{" "}
          {works.map((work, index) => (
            <span key={work.subjectId}>
              {index > 0 ? ", " : null}
              <Link
                href={onchainMuseumRecordHref(work.subjectId)}
                className={TEXT_LINK}
              >
                {view.labelOf(work)}
              </Link>
            </span>
          ))}
        </p>
      )}
      {unsigned && record.profile !== null ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "museum.onchain.text.unsigned")}
        </p>
      ) : null}
    </>
  );
}

/**
 * Under the title: where a text belongs and whom it names, the check
 * result, and the one plain sentence a record of this kind needs first.
 */
export function HeadingAside({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const family = familyOf(record);
  const isWork = view.groupKeyOf(record) === "work";
  const verified = record.profile !== null;
  return (
    <div className="tw-mt-5 tw-space-y-3">
      {family === "PRV_DOCUMENT" ? (
        <TextContext view={view} record={record} />
      ) : null}
      {verified && family === "PRV_RELATION" ? (
        <RelationSentence view={view} record={record} />
      ) : null}
      {verified && family === "PRV_REGISTRY" ? (
        <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-200">
          {t(locale, "museum.onchain.declaration.recordLead")}{" "}
          <Link
            href={`${ONCHAIN_MUSEUM_BASE_PATH}#declaration`}
            className={TEXT_LINK}
          >
            {t(locale, "museum.onchain.declaration.indexLink")}
          </Link>
        </p>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-items-start tw-gap-x-3 tw-gap-y-2">
        <StateBadge state={record.state} />
        <p className="tw-m-0 tw-min-w-0 tw-flex-1 tw-basis-60 tw-text-sm tw-leading-6 tw-text-iron-300">
          {stateDetail(record, view.snapshot.source === "fixture")}
        </p>
      </div>
      {isWork && verified && workImage(view, record) === null ? (
        <NoImageNote view={view} record={record} />
      ) : null}
    </div>
  );
}

/** A list entry's kind, shown when two entries of a list share a label. */
export function sameLabelKinds(
  view: OnchainMuseumView,
  records: readonly (OnchainMuseumRecord | null)[]
): Map<string, string> {
  const counts = new Map<string, number>();
  for (const record of records) {
    if (record === null) continue;
    const label = view.labelOf(record);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const kinds = new Map<string, string>();
  for (const record of records) {
    if (record !== null && (counts.get(view.labelOf(record)) ?? 0) > 1) {
      kinds.set(record.subjectId, view.kindOf(record));
    }
  }
  return kinds;
}
