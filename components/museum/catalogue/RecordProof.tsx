import Link from "next/link";
import type { ReactNode } from "react";
import AiCopyButton from "@/components/ai-page/AiCopyButton";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-catalogue";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  CatalogueSource,
  RecordProof as Proof,
} from "@/lib/museum/catalogue/types";
import {
  ipfsGatewayUrl,
  sepoliaAddressUrl,
  sepoliaBlockUrl,
  sepoliaTransactionUrl,
  shortenValue,
} from "./explorer";
import { TEXT_LINK } from "./styles";

interface RecordProofProps {
  readonly proof: Proof;
  readonly source: CatalogueSource;
  readonly className?: string | undefined;
  /**
   * One line saying what the rows are, with a link to the About page's
   * Records section: for the page's main Record block, not nested proofs.
   */
  readonly intro?: boolean | undefined;
}

const locale = DEFAULT_LOCALE;

/** A record family in plain words, when its kind adds nothing. */
const RECORD_FAMILY_KEYS: Readonly<Record<string, MessageKey>> = {
  PRV_ENTITY: "museum.catalogue.shell.record.type.PRV_ENTITY",
  PRV_DOCUMENT: "museum.catalogue.shell.record.type.PRV_DOCUMENT",
  PRV_DECISION: "museum.catalogue.shell.record.type.PRV_DECISION",
  PRV_EVENT: "museum.catalogue.shell.record.type.PRV_EVENT",
  PRV_RELATION: "museum.catalogue.shell.record.type.PRV_RELATION",
  PRV_RIGHTS: "museum.catalogue.shell.record.type.PRV_RIGHTS",
  PRV_OBSERVATION: "museum.catalogue.shell.record.type.PRV_OBSERVATION",
  PRV_ATTESTATION: "museum.catalogue.shell.record.type.PRV_ATTESTATION",
  PRV_REGISTRY: "museum.catalogue.shell.record.type.PRV_REGISTRY",
};

/** Kinds that name what a record is better than its family does. */
const RECORD_KIND_KEYS: Readonly<
  Record<string, Readonly<Record<string, MessageKey>>>
> = {
  PRV_ENTITY: {
    work: "museum.catalogue.shell.record.kind.work",
    agent: "museum.catalogue.shell.record.kind.agent",
    group: "museum.catalogue.shell.record.kind.group",
    set: "museum.catalogue.shell.record.kind.set",
    collection: "museum.catalogue.shell.record.kind.collection",
    digital_object: "museum.catalogue.shell.record.kind.digitalObject",
  },
  PRV_OBSERVATION: {
    api_status: "museum.catalogue.shell.record.kind.apiStatus",
    condition: "museum.catalogue.shell.record.kind.condition",
    chain_state: "museum.catalogue.shell.record.kind.chainState",
  },
  PRV_EVENT: {
    transfer: "museum.catalogue.shell.record.kind.transfer",
    sale: "museum.catalogue.shell.record.kind.sale",
    mint: "museum.catalogue.shell.record.kind.mint",
  },
};

/**
 * What the record is, in a visitor's words ("Work record", "Vote result"):
 * its kind where that is plainer, else its family. Never a schema literal.
 * @api
 */
export function recordTypeText(
  recordType: string | null,
  kind: string | null
): string | null {
  if (recordType === null) return null;
  const kindKey =
    kind === null
      ? undefined
      : RECORD_KIND_KEYS[recordType]?.[
          kind
            .trim()
            .toLowerCase()
            .replaceAll(/[\s-]+/gu, "_")
        ];
  if (kindKey !== undefined) return t(locale, kindKey);
  const familyKey = RECORD_FAMILY_KEYS[recordType];
  return familyKey === undefined ? null : t(locale, familyKey);
}

/** "Version 2 of 2"; the current version is always the last. */
function versionText(versionCount: number): string {
  if (versionCount <= 1) {
    return t(locale, "museum.catalogue.shell.record.versionOnly", {
      version: formatInteger(locale, Math.max(versionCount, 1)),
    });
  }
  const count = formatInteger(locale, versionCount);
  return t(locale, "museum.catalogue.shell.record.versionOf", {
    version: count,
    count,
  });
}

function Hash({
  value,
  field,
  href,
  copy = false,
}: Readonly<{ value: string; field: string; href?: string; copy?: boolean }>) {
  const full = t(locale, "museum.catalogue.shell.record.fullValue", {
    field,
    value,
  });
  const short = shortenValue(value, 10, 8);
  const text = (
    <code className="tw-font-mono tw-text-[0.8125rem]">{short}</code>
  );
  return (
    <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
      {href === undefined ? (
        <span title={value}>
          <span aria-hidden="true">{text}</span>
          <span className="tw-sr-only">{full}</span>
        </span>
      ) : (
        <a
          href={href}
          rel="noreferrer"
          title={value}
          aria-label={full}
          className={TEXT_LINK}
        >
          {text}
        </a>
      )}
      {copy ? (
        <AiCopyButton
          plain
          value={value}
          text={t(locale, "museum.catalogue.shell.record.copy")}
          copiedText={t(locale, "museum.catalogue.shell.record.copied")}
          failedText={t(locale, "museum.catalogue.shell.record.copyFailed")}
          label={t(locale, "museum.catalogue.shell.record.copyLabel", {
            field,
          })}
        />
      ) : null}
    </span>
  );
}

/**
 * Where the page's subject sits on the registry: a compact definition list
 * under the caller's "Record" heading. Rows the records do not give are
 * left out. The only place on a page where record data appears.
 */
export function RecordProof({
  proof,
  source,
  className = "",
  intro = false,
}: RecordProofProps) {
  const label = (key: MessageKey) => t(locale, key);
  const rows: {
    readonly key: string;
    readonly label: string;
    readonly value: ReactNode;
  }[] = [];

  if (source.registryAddress !== null) {
    const field = label("museum.catalogue.shell.record.registry");
    rows.push({
      key: "registry",
      label: field,
      value: (
        <span className="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-2">
          <Hash
            value={source.registryAddress}
            field={field}
            href={sepoliaAddressUrl(source.registryAddress)}
          />
          <span className="tw-text-iron-400">
            {label("museum.catalogue.shell.record.registryNetwork")}
          </span>
        </span>
      ),
    });
  }
  const subjectField = label("museum.catalogue.shell.record.subject");
  rows.push({
    key: "subject",
    label: subjectField,
    value: <Hash value={proof.subjectId} field={subjectField} copy />,
  });
  const typeText = recordTypeText(proof.recordType, proof.kind);
  if (typeText !== null) {
    rows.push({
      key: "record",
      label: label("museum.catalogue.shell.record.record"),
      value: typeText,
    });
  }
  rows.push({
    key: "version",
    label: label("museum.catalogue.shell.record.version"),
    value: versionText(proof.versionCount),
  });
  if (proof.releaseId !== null) {
    rows.push({
      key: "release",
      label: label("museum.catalogue.shell.record.release"),
      value: t(locale, "museum.catalogue.shell.record.releaseValue", {
        release: formatInteger(locale, proof.releaseId),
      }),
    });
  }
  if (proof.digest !== null) {
    const field = label("museum.catalogue.shell.record.digest");
    rows.push({
      key: "digest",
      label: field,
      value: <Hash value={proof.digest} field={field} copy />,
    });
  }
  if (proof.cid !== null) {
    const field = label("museum.catalogue.shell.record.cid");
    rows.push({
      key: "cid",
      label: field,
      value: (
        <Hash
          value={proof.cid}
          field={field}
          href={ipfsGatewayUrl(proof.cid)}
          copy
        />
      ),
    });
  }
  if (proof.transactionHash !== null) {
    const field = label("museum.catalogue.shell.record.transaction");
    rows.push({
      key: "transaction",
      label: field,
      value: (
        <Hash
          value={proof.transactionHash}
          field={field}
          href={sepoliaTransactionUrl(proof.transactionHash)}
        />
      ),
    });
  }
  if (proof.blockNumber !== null) {
    rows.push({
      key: "block",
      label: label("museum.catalogue.shell.record.block"),
      value: (
        <a
          href={sepoliaBlockUrl(proof.blockNumber)}
          rel="noreferrer"
          className={TEXT_LINK}
        >
          {formatInteger(locale, proof.blockNumber)}
        </a>
      ),
    });
  }

  const list = (
    <dl
      data-subject={proof.subjectId}
      className={`tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-6 tw-gap-y-1 tw-text-sm tw-leading-6 sm:tw-grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)] sm:tw-gap-y-2 ${className}`}
    >
      {rows.map((row, index) => (
        <div key={row.key} className="tw-contents">
          <dt
            className={`tw-text-iron-400 sm:tw-mt-0 ${index === 0 ? "" : "tw-mt-2"}`}
          >
            {row.label}
          </dt>
          <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-iron-100">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
  if (!intro) return list;
  return (
    <div>
      <p className="tw-m-0 tw-mb-4 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "museum.catalogue.shell.record.intro")}{" "}
        <Link
          href={`${museumRoutes.about}#records`}
          prefetch={false}
          className={TEXT_LINK}
        >
          {t(locale, "museum.catalogue.shell.record.introLink")}
        </Link>
      </p>
      {list}
    </div>
  );
}
