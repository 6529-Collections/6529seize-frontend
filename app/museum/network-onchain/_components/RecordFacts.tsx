import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { isPlainObject } from "@/lib/museum/onchain/profile";
import {
  asRecord,
  bodyOf,
  bodyText,
  familyOf,
  identifiersOf,
  onchainMuseumRecordHref,
} from "@/lib/museum/onchain/fields";
import type {
  OnchainLink,
  OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import { tokenPlatform } from "@/lib/museum/onchain/recordData";
import { textsNaming } from "@/lib/museum/onchain/texts";
import {
  parseCaip10,
  parseCaip19,
  sentenceStart,
} from "@/lib/museum/onchain/recordFormat";
import {
  collectionOf,
  creatorsOf,
  creditLineOf,
  mediumOf,
  memberships,
  objectRecordsOf,
  workForEntity,
} from "@/lib/museum/onchain/works";
import {
  accountText,
  fileSummary,
  formatRecordDate,
  tokenText,
} from "./labels";
import { LIST_LINK, Mono, ReadableCopy, TEXT_LINK } from "./OnchainParts";

const locale = DEFAULT_LOCALE;
const ETHERSCAN: Readonly<Record<string, string>> = {
  "eip155:1": "https://etherscan.io",
  "eip155:11155111": "https://sepolia.etherscan.io",
};

export type Fact = { label: string; value: ReactNode };

/** An account's Etherscan page, on the chains this page links to. */
function accountHref(caip10: string): string | undefined {
  const account = parseCaip10(caip10);
  const base =
    account === null
      ? undefined
      : ETHERSCAN[`${account.namespace}:${account.chainId}`];
  return base === undefined || account === null
    ? undefined
    : `${base}/address/${account.address}`;
}

/** A chain ID (CAIP-10 or CAIP-19) in words, with its stored form to copy. */
export function ChainIdValue({
  value,
  field,
  platform = null,
}: Readonly<{ value: string; field: string; platform?: string | null }>) {
  const token = tokenText(value, platform);
  const account = token === null ? accountText(value) : null;
  const text = token ?? account;
  if (text === null) return <Mono>{value}</Mono>;
  return (
    <ReadableCopy
      text={text}
      value={value}
      field={field}
      href={account === null ? undefined : accountHref(value)}
    />
  );
}

export function EntityLink({ link }: Readonly<{ link: OnchainLink }>) {
  if (link.href !== null) {
    return (
      <Link href={link.href} className={LIST_LINK}>
        {link.label}
      </Link>
    );
  }
  if (parseCaip19(link.id) !== null || parseCaip10(link.id) !== null) {
    return (
      <ChainIdValue
        value={link.id}
        field={t(locale, "museum.onchain.record.chainId")}
      />
    );
  }
  return (
    <span>
      <Mono>{link.id}</Mono>{" "}
      <span className="tw-text-xs tw-text-iron-400">
        {t(locale, "museum.onchain.record.notInRegistry")}
      </span>
    </span>
  );
}

export function RecordLinks({
  view,
  records,
}: Readonly<{
  view: OnchainMuseumView;
  records: readonly OnchainMuseumRecord[];
}>) {
  return (
    <ul className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
      {records.map((record) => (
        <li key={record.subjectId}>
          <Link
            href={onchainMuseumRecordHref(record.subjectId)}
            className={LIST_LINK}
          >
            {view.labelOf(record)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function linksFact(
  view: OnchainMuseumView,
  key: MessageKey,
  records: readonly OnchainMuseumRecord[]
): Fact[] {
  return records.length === 0
    ? []
    : [
        {
          label: t(locale, key),
          value: <RecordLinks view={view} records={records} />,
        },
      ];
}

export function textFact(key: MessageKey, value: string | null): Fact[] {
  return value === null ? [] : [{ label: t(locale, key), value }];
}

/**
 * The year a catalogue entry's title gives a work that records no date of its
 * own, as in "Casey Reas, CENTURY #31, 2021".
 */
function entryYear(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | null {
  const title = view.labelOf(record);
  for (const text of textsNaming(view, title, "includes")) {
    if (text.profile?.kind !== "catalogue_entry") continue;
    const label = view.labelOf(text).trim();
    const year = /, (\d{4})$/u.exec(label)?.[1];
    if (year !== undefined && label.endsWith(`${title}, ${year}`)) return year;
  }
  return null;
}

/** A work's date: as recorded, else the year its catalogue entry gives. */
function workDate(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): ReactNode {
  const date = bodyText(record, "date");
  if (date !== null) return formatRecordDate(date);
  const year = entryYear(view, record);
  if (year === null) {
    return (
      <span className="tw-text-iron-400">
        {t(locale, "museum.onchain.record.dateNotEstablished")}
      </span>
    );
  }
  return (
    <>
      {year}
      <span className="tw-block tw-text-iron-400">
        {t(locale, "museum.onchain.record.dateFromEntry")}
      </span>
    </>
  );
}

/**
 * The credit line as recorded, noting an artist name it spells otherwise
 * than the artist's own record ("Casey REAS" for Casey Reas).
 */
function creditValue(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  credit: string
): ReactNode {
  const folded = credit.toLocaleLowerCase("en-US");
  const respelled = creatorsOf(view, record)
    .map((item) => view.labelOf(item))
    .find((name) => {
      const at = folded.indexOf(name.toLocaleLowerCase("en-US"));
      return at !== -1 && credit.slice(at, at + name.length) !== name;
    });
  if (respelled === undefined) return credit;
  return (
    <>
      {credit}
      <span className="tw-block tw-text-iron-400">
        {t(locale, "museum.onchain.record.creditSpelling", {
          name: respelled,
        })}
      </span>
    </>
  );
}

/** A caption field every work shows, saying so when the record has none. */
function recordedFact(key: MessageKey, value: ReactNode | null): Fact[] {
  return [
    {
      label: t(locale, key),
      value: value ?? (
        <span className="tw-text-iron-400">
          {t(locale, "museum.onchain.record.notRecorded")}
        </span>
      ),
    },
  ];
}

/** Words that mark a clause as a caveat about the record, not a medium. */
const CAVEAT =
  /unverified|not (?:yet )?(?:been )?(?:independently )?verified|not established/iu;

/**
 * The medium as the Museum records it. When the clauses after the first
 * semicolon are a caveat about the record, they are shown on their own line;
 * a list of media stays whole. A clause stored in lower case starts with a
 * capital here; its words are unchanged.
 */
function mediumFacts(medium: string | null): Fact[] {
  const [lead = "", ...rest] = (medium ?? "").split(/;\s*/u);
  const note = rest.join("; ");
  if (note === "" || !CAVEAT.test(note)) {
    return recordedFact(
      "museum.onchain.record.medium",
      medium === null ? null : sentenceStart(medium)
    );
  }
  return [
    ...recordedFact(
      "museum.onchain.record.medium",
      lead === "" ? null : sentenceStart(lead)
    ),
    {
      label: t(locale, "museum.onchain.record.mediumNote"),
      value: sentenceStart(note),
    },
  ];
}

/** A reference shown as a link to its record, or as the URI it names. */
function RefValue({
  view,
  value,
}: Readonly<{ view: OnchainMuseumView; value: unknown }>) {
  const record = view.recordForRef(value);
  if (record !== null) return <RecordLinks view={view} records={[record]} />;
  if (typeof value === "string" && value.startsWith("https://")) {
    return (
      <a href={value} rel="noreferrer" className={TEXT_LINK}>
        {t(locale, "museum.onchain.record.pageOn", {
          host: new URL(value).hostname,
        })}
      </a>
    );
  }
  return <EntityLink link={view.resolveRef(value)} />;
}

export function refsFact(
  view: OnchainMuseumView,
  key: MessageKey,
  refs: readonly unknown[]
): Fact[] {
  return refs.length === 0
    ? []
    : [
        {
          label: t(locale, key),
          value: (
            <ul className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
              {refs.map((ref, index) => (
                // A reference has no identity beyond its place in the record.
                <li key={index}>
                  <RefValue view={view} value={ref} />
                </li>
              ))}
            </ul>
          ),
        },
      ];
}

/** Agents of a `created_by`, `decided_by` or `authors` list. */
export function agentRefs(value: unknown): unknown[] {
  return (Array.isArray(value) ? value : [])
    .map((item) => asRecord(item)?.["agent"])
    .filter((item) => item !== undefined);
}

function identifierFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const token = identifiersOf(record, "caip19")[0] ?? null;
  const asset = parseCaip19(token);
  const label = t(locale, "museum.onchain.record.token");
  return [
    ...(token === null
      ? []
      : [
          {
            label,
            value: (
              <ChainIdValue
                value={token}
                field={label}
                platform={
                  asset === null
                    ? null
                    : tokenPlatform(view, record, asset.contract)
                }
              />
            ),
          },
        ]),
    ...textFact(
      "museum.onchain.record.accessionNumber",
      identifiersOf(record, "accession_number")[0] ?? null
    ),
  ];
}

export interface WorkFactOptions {
  /** The image caption beside the work already shows its credit line. */
  readonly creditShown: boolean;
}

function workFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  { creditShown }: WorkFactOptions
): Fact[] {
  const collection = collectionOf(view, record);
  const acquisitions = memberships(view, record, "acquisition");
  const acquisitionLabels = new Set(
    acquisitions.map((item) => view.labelOf(item))
  );
  // A program named like the acquisition it produced is listed once.
  const programs = memberships(view, record, "program").filter(
    (item) => !acquisitionLabels.has(view.labelOf(item))
  );
  const credit = creditLineOf(view, record);
  const creditValueShown =
    credit === null ? null : creditValue(view, record, credit);
  // The registry names no token for a work that is not minted yet.
  const notHeldKey =
    identifiersOf(record, "caip19").length === 0
      ? "museum.onchain.record.notInCollectionUnminted"
      : "museum.onchain.record.notInCollection";
  return [
    ...linksFact(
      view,
      "museum.onchain.record.creators",
      creatorsOf(view, record)
    ),
    {
      label: t(locale, "museum.onchain.record.date"),
      value: workDate(view, record),
    },
    ...mediumFacts(mediumOf(record)),
    ...(creditShown
      ? []
      : recordedFact("museum.onchain.record.creditLine", creditValueShown)),
    {
      label: t(locale, "museum.onchain.record.collection"),
      value:
        collection === null ? (
          t(locale, notHeldKey)
        ) : (
          <RecordLinks view={view} records={[collection]} />
        ),
    },
    ...linksFact(
      view,
      "museum.onchain.record.accession",
      memberships(view, record, "accession")
    ),
    ...linksFact(view, "museum.onchain.record.acquisition", acquisitions),
    ...linksFact(view, "museum.onchain.record.program", programs),
    ...linksFact(
      view,
      "museum.onchain.record.project",
      memberships(view, record, "project")
    ),
    ...identifierFacts(view, record),
    ...linksFact(
      view,
      "museum.onchain.record.objectRecords",
      objectRecordsOf(view, record)
    ),
  ];
}

function objectFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Fact[] {
  const work = workForEntity(view, record);
  return [
    ...linksFact(
      view,
      "museum.onchain.record.work",
      work === null ? [] : [work]
    ),
    ...identifierFacts(view, record),
    ...textFact("museum.onchain.record.creditLine", creditLineOf(view, record)),
    ...linksFact(
      view,
      "museum.onchain.record.objectRecords",
      view
        .recordsAbout(record)
        .filter((item) => familyOf(item) !== "PRV_DOCUMENT")
    ),
  ];
}

/** Files a digital object's `body.media` names, by role, type and size. */
function mediaFacts(record: OnchainMuseumRecord): Fact[] {
  const media = bodyOf(record)["media"];
  const files = (Array.isArray(media) ? media : []).filter(isPlainObject);
  return [
    {
      label: t(locale, "museum.onchain.record.files"),
      value:
        files.length === 0 ? (
          t(locale, "museum.onchain.record.noFiles")
        ) : (
          <ul className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
            {files.map((file, index) => {
              const content = asRecord(file["content"]);
              const role = file["role"];
              const type = content?.["media_type"];
              const bytes = content?.["bytes"];
              return (
                // A file has no identity beyond its place in the record.
                <li key={index}>
                  {fileSummary(
                    typeof role === "string" ? role : null,
                    typeof type === "string" ? type : null,
                    typeof bytes === "number" ? bytes : null
                  )}
                </li>
              );
            })}
          </ul>
        ),
    },
  ];
}

/** What a verified PRV_ENTITY states, by its kind. */
export function entityFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  options: WorkFactOptions
): Fact[] {
  const kind = record.profile?.kind;
  if (kind === "work") return workFacts(view, record, options);
  if (kind === "object") return objectFacts(view, record);
  const body = bodyOf(record);
  const members = body["members"];
  const date = bodyText(record, "date");
  return [
    ...refsFact(
      view,
      "museum.onchain.record.createdBy",
      agentRefs(body["created_by"])
    ),
    ...textFact(
      "museum.onchain.record.date",
      date === null ? null : formatRecordDate(date)
    ),
    ...textFact(
      "museum.onchain.record.description",
      bodyText(record, "description")
    ),
    ...identifierFacts(view, record),
    ...refsFact(
      view,
      "museum.onchain.record.members",
      Array.isArray(members) ? members : []
    ),
    ...(kind === "digital_object" ? mediaFacts(record) : []),
  ];
}
