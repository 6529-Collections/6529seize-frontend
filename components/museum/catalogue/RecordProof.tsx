import type { ReactNode } from "react";
import AiCopyButton from "@/components/ai-page/AiCopyButton";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-catalogue";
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
}

const locale = DEFAULT_LOCALE;

const RECORD_TYPE_KEYS: Readonly<Record<string, MessageKey>> = {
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

/** "Entity: work": the record type and kind in plain words. */
function recordTypeText(
  recordType: string | null,
  kind: string | null
): string | null {
  const typeKey =
    recordType === null ? undefined : RECORD_TYPE_KEYS[recordType];
  const type = typeKey === undefined ? recordType : t(locale, typeKey);
  const plainKind =
    kind === null ? null : kind.replaceAll(/[_-]+/gu, " ").trim();
  if (type === null) return plainKind === "" ? null : plainKind;
  if (plainKind === null || plainKind === "") return type;
  return t(locale, "museum.catalogue.shell.record.typeKind", {
    type,
    kind: plainKind,
  });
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

  return (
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
}
