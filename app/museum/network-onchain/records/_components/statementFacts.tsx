import type { ReactNode } from "react";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { isPlainObject, languageText } from "@/lib/museum/onchain/profile";
import {
  asRecord,
  bodyOf,
  bodyText,
  familyOf,
  onchainMuseumRecordHref,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { observedSubject } from "@/lib/museum/onchain/recordData";
import {
  httpsHost,
  isIsoDate,
  profileVersionNumber,
  refusedUses,
  sentenceStart,
  valueWords,
} from "@/lib/museum/onchain/recordFormat";
import Link from "next/link";
import {
  codeLabel,
  formatRecordDate,
  registryValueLabel,
  usesList,
} from "../../_components/labels";
import {
  formatUtcDateTime,
  Mono,
  TEXT_LINK,
} from "../../_components/OnchainParts";
import {
  agentRefs,
  ChainIdValue,
  refsFact,
  textFact,
  type Fact,
} from "../../_components/RecordFacts";
import { DecisionStatement } from "./RecordSummary";

const locale = DEFAULT_LOCALE;

function aboutFact(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  return refsFact(
    view,
    "museum.onchain.record.aboutRecords",
    (record.profile?.about ?? []).map((item) => item.ref)
  );
}

function relationFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const body = bodyOf(record);
  const role = asRecord(body["qualifier"])?.["role"];
  return [
    {
      label: t(locale, "museum.onchain.record.relationType"),
      value: registryValueLabel("relationKind", record.profile?.kind ?? ""),
    },
    ...refsFact(view, "museum.onchain.record.source", [body["source"]]),
    ...refsFact(view, "museum.onchain.record.target", [body["target"]]),
    ...textFact(
      "museum.onchain.record.role",
      typeof role === "string" ? valueWords(role) : null
    ),
  ];
}

function rightsFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const body = bodyOf(record);
  const licence = asRecord(body["licence"]);
  const uri = licence?.["uri"];
  const refused = refusedUses(record);
  return [
    {
      label: t(locale, "museum.onchain.record.rightsStatus"),
      value: registryValueLabel("rightsStatus", String(body["status"])),
    },
    ...(typeof licence?.["name"] === "string"
      ? [
          {
            label: t(locale, "museum.onchain.record.licence"),
            value:
              typeof uri === "string" && uri.startsWith("https://") ? (
                <a href={uri} rel="noreferrer" className={TEXT_LINK}>
                  {licence["name"]}
                </a>
              ) : (
                licence["name"]
              ),
          },
        ]
      : []),
    ...textFact(
      "museum.onchain.record.refusedUses",
      refused.length === 0 ? null : sentenceStart(usesList(refused))
    ),
    ...textFact("museum.onchain.record.terms", bodyText(record, "terms")),
    ...aboutFact(view, record),
  ];
}

function decisionFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const body = bodyOf(record);
  const statement = bodyText(record, "text");
  const decided = record.profile?.effectiveAt ?? null;
  return [
    {
      label: t(locale, "museum.onchain.record.outcome"),
      value: registryValueLabel("outcome", String(body["outcome"])),
    },
    ...textFact(
      "museum.onchain.record.decided",
      decided === null ? null : formatRecordDate(decided)
    ),
    ...(statement === null
      ? []
      : [
          {
            label: t(locale, "museum.onchain.record.statement"),
            value: <DecisionStatement statement={statement} />,
          },
        ]),
    ...refsFact(
      view,
      "museum.onchain.record.decidedBy",
      agentRefs(body["decided_by"])
    ),
    ...aboutFact(view, record),
  ];
}

/**
 * A result value in reading form: codes as words, numbers grouped, and the
 * fields of an object, one level deep.
 */
function ResultValue({
  value,
  nested = false,
}: Readonly<{ value: unknown; nested?: boolean }>): ReactNode {
  if (typeof value === "boolean") {
    return t(locale, value ? "museum.onchain.yes" : "museum.onchain.no");
  }
  if (typeof value === "number") return formatInteger(locale, value);
  if (typeof value === "string") return valueWords(value);
  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(
      ([, item]) =>
        item !== null &&
        (typeof item !== "object" || (!nested && isPlainObject(item)))
    );
    return (
      <dl className="tw-m-0 tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-3 tw-gap-y-0.5">
        {entries.map(([key, item]) => (
          <div key={key} className="tw-contents">
            <dt className="tw-text-iron-400">
              {codeLabel("resultField", key)}
            </dt>
            <dd className="tw-m-0 tw-min-w-0 tw-break-words">
              <ResultValue value={item} nested />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return null;
}

/** Result fields in reading order: what was found first, then its details. */
const RESULT_ORDER = [
  "outcome",
  "source_status",
  "drop_type",
  "signed",
  "api_reported_is_signed",
  "rater_count",
  "rating",
  "realtime_rating",
  "serial_no",
];

/** A field that repeats the value of the field named here adds nothing. */
const RESULT_SAME_AS: Readonly<Record<string, string>> = {
  drop_type: "source_status",
  realtime_rating: "rating",
};

function resultOrder(key: string): number {
  const index = RESULT_ORDER.indexOf(key);
  return index === -1 ? RESULT_ORDER.length : index;
}

/** A result's primitive fields and objects of primitives; lists stay in the full record. */
function resultFacts(result: unknown): Fact[] {
  if (!isPlainObject(result)) return [];
  const shown = Object.entries(result)
    .filter(
      ([key, value]) =>
        value !== null &&
        (typeof value !== "object" || isPlainObject(value)) &&
        !(
          Object.hasOwn(RESULT_SAME_AS, key) &&
          result[RESULT_SAME_AS[key] ?? ""] === value
        )
    )
    .sort(([left], [right]) => resultOrder(left) - resultOrder(right));
  if (shown.length === 0) return [];
  return [
    {
      label: t(locale, "museum.onchain.record.result"),
      value: <ResultValue value={Object.fromEntries(shown)} />,
    },
  ];
}

/** The observed page, with the record that cites it, if one does. */
function ObservedTarget({
  view,
  record,
  url,
}: Readonly<{
  view: OnchainMuseumView;
  record: OnchainMuseumRecord;
  url: string;
}>) {
  const subject = observedSubject(view, record);
  const host = httpsHost(url) ?? url;
  return (
    <span className="tw-block tw-space-y-1">
      <a href={url} rel="noreferrer" className={`tw-break-words ${TEXT_LINK}`}>
        {t(locale, "museum.onchain.observation.pageLink", { host })}
      </a>
      {subject === null ? null : (
        <span className="tw-block tw-text-iron-300">
          {t(locale, "museum.onchain.observation.citedBy")}{" "}
          <Link
            href={onchainMuseumRecordHref(subject.subjectId)}
            className={TEXT_LINK}
          >
            {view.labelOf(subject)}
          </Link>
        </span>
      )}
    </span>
  );
}

function observationFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const body = bodyOf(record);
  const method = asRecord(body["method"])?.["name"];
  const from = body["observed_from"];
  const to = body["observed_to"];
  const target = body["target"];
  let observed: string | null = null;
  if (isIsoDate(from) && isIsoDate(to)) {
    const time = (value: string) => formatUtcDateTime(Date.parse(value) / 1000);
    observed = from === to ? time(from) : `${time(from)} – ${time(to)}`;
  }
  return [
    ...(typeof target === "string" && target.startsWith("https://")
      ? [
          {
            label: t(locale, "museum.onchain.record.observationTarget"),
            value: <ObservedTarget view={view} record={record} url={target} />,
          },
        ]
      : refsFact(view, "museum.onchain.record.observationTarget", [target])),
    ...resultFacts(body["result"]),
    ...textFact(
      "museum.onchain.record.method",
      typeof method === "string" ? codeLabel("methodPlain", method) : null
    ),
    ...textFact("museum.onchain.record.observed", observed),
  ];
}

function languageName(code: string | null): string | null {
  if (code === null) return null;
  try {
    return (
      new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code
    );
  } catch {
    return code;
  }
}

function documentFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  return [
    ...textFact(
      "museum.onchain.record.language",
      languageName(languageText(bodyOf(record)["content_lang"]))
    ),
    ...refsFact(
      view,
      "museum.onchain.record.authors",
      agentRefs(bodyOf(record)["authors"])
    ),
    ...aboutFact(view, record),
  ];
}

/** The registry declaration's own fields: name, contract, namespace, profile. */
function declarationFacts(record: OnchainMuseumRecord): Fact[] {
  const body = bodyOf(record);
  const registry = body["registry"];
  const predecessor = body["predecessor"];
  const ns = body["ns"];
  const version = profileVersionNumber(body["profile_version"]);
  const chainId = (key: MessageKey, value: unknown): Fact[] => {
    const label = t(locale, key);
    return typeof value === "string"
      ? [{ label, value: <ChainIdValue value={value} field={label} /> }]
      : [];
  };
  return [
    ...textFact("museum.onchain.declaration.name", bodyText(record, "name")),
    ...chainId("museum.onchain.declaration.registry", registry),
    ...(typeof ns === "string"
      ? [
          {
            label: t(locale, "museum.onchain.declaration.namespace"),
            value: <Mono>{ns}</Mono>,
          },
        ]
      : []),
    ...textFact(
      "museum.onchain.declaration.profile",
      version === null
        ? null
        : t(locale, "museum.onchain.declaration.profileVersionValue", {
            version,
          })
    ),
    ...(typeof ns === "string" && body["subject_derivation"] === "v1"
      ? textFact(
          "museum.onchain.declaration.subjectIds",
          t(locale, "museum.onchain.declaration.subjectIdsValue", { ns })
        )
      : []),
    ...chainId("museum.onchain.declaration.predecessor", predecessor),
  ];
}

/** What a verified record other than an entity states, by its family. */
export function statementFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const family = familyOf(record);
  if (family === "PRV_RELATION") return relationFacts(view, record);
  if (family === "PRV_DOCUMENT") return documentFacts(view, record);
  if (family === "PRV_REGISTRY") return declarationFacts(record);
  if (family === "PRV_RIGHTS") return rightsFacts(view, record);
  if (family === "PRV_DECISION") return decisionFacts(view, record);
  if (family === "PRV_OBSERVATION") return observationFacts(view, record);
  return aboutFact(view, record);
}
