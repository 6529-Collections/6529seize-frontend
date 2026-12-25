import type { Hex } from "viem";
import {
  asRecord,
  bodyOf,
  bodyText,
  cleanLabel,
  familyOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { recordLinkHref } from "./sourceFiles";
import type {
  CatalogueLink,
  CatalogueSignedStatement,
  RecordProof,
} from "./types";

/** The instrument kind (`ext.6529networkmuseum.instrument`) of a deed of gift. */
export const DEED_OF_GIFT_INSTRUMENT = "deed_of_gift";

/**
 * Signed statements in the records: a PRV_DOCUMENT whose payload carries the
 * signed text, the signature and the signer. A deed of gift transfers title;
 * other signed statements, such as a donor's statement of a gift of funds or
 * a purchasing agent's statement, do not. Field names follow the Museum's
 * release 3 mapping and accept a few spellings so the page renders as soon
 * as the record is on chain. A statement without a well-formed address and
 * 65-byte signature is not shown.
 */

const ADDRESS = /^0x[0-9a-fA-F]{40}$/u;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/u;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function strings(value: unknown): string[] {
  if (typeof value === "string")
    return value.trim() === "" ? [] : [value.trim()];
  return Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === "string" && item.trim() !== ""
      )
    : [];
}

function listOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined ? [] : [value];
}

/** https links, and `ipfs://` ones on the IPFS gateway; never the Museum's GitHub. */
function httpsLinks(value: unknown): CatalogueLink[] {
  return listOf(value)
    .map((item): CatalogueLink | null => {
      const object = asRecord(item);
      const href = recordLinkHref(
        object?.["url"] ?? object?.["uri"] ?? object?.["href"] ?? item
      );
      if (href === null) return null;
      return { label: text(object?.["label"]) ?? new URL(href).host, href };
    })
    .filter((link): link is CatalogueLink => link !== null);
}

/** A title that opens as a deed's does: "Deed of Gift, …". */
const DEED_TITLE = /^deed of gift\b/iu;

/**
 * The instrument kind of a statement in the signature-block shape, whose
 * `instrument` is a title ("Deed of Gift, …"), not a kind: the kind the
 * record gives in `ext.6529networkmuseum.instrument`, as the other shape
 * does, else a deed of gift when the title opens as a deed's does. A title
 * that only mentions a gift, such as a donor's statement of a gift of funds,
 * names no kind. The block's own fields give no kind: on a signature object
 * a bare `kind` can name the signature, not the instrument.
 */
function blockInstrument(
  record: OnchainMuseumRecord,
  title: string | null
): string | null {
  const kind = text(museumExt(record)?.["instrument"]);
  if (kind !== null) return kind;
  return title !== null && DEED_TITLE.test(title.trim())
    ? DEED_OF_GIFT_INSTRUMENT
    : null;
}

/** The signature block of a payload: `body.signature` as an object, or flat fields. */
function signatureBlock(
  record: OnchainMuseumRecord
): Record<string, unknown> | null {
  const body = bodyOf(record);
  const nested =
    asRecord(body["signature"]) ?? asRecord(body["signed_statement"]);
  if (nested !== null)
    return {
      ...nested,
      ...{
        message: nested["message"] ?? body["message"] ?? body["signed_text"],
      },
    };
  if (typeof body["signature"] === "string") return body;
  return null;
}

/** A CAIP-10 account (`eip155:1:0x…`) as its address; other values unchanged. */
function accountAddress(value: string | null): string | null {
  return value?.replace(/^eip155:\d+:/u, "") ?? null;
}

/** Evidence links that support a fact, such as `signature_publication`. */
function evidenceLinks(
  record: OnchainMuseumRecord,
  supports: string
): CatalogueLink[] {
  const evidence = record.content?.payload["evidence"];
  return httpsLinks(
    (Array.isArray(evidence) ? evidence : [])
      .map((item) => asRecord(item))
      .filter((item) => item?.["supports"] === supports)
      .map((item) => ({ url: item?.["ref"], label: item?.["label"] }))
  );
}

/**
 * Release 3's shape: a title document (the Deed of Gift is a `report`) whose
 * own verified content is the signed message, with `signature`,
 * `signature_scheme`, a CAIP-10 `signer`, `lots` and `instrument` (a type,
 * never the title) in `ext.6529networkmuseum`; the title is `body.title`.
 */
function extStatement(
  record: OnchainMuseumRecord,
  proof: RecordProof,
  label: string
): CatalogueSignedStatement | null {
  const ext = museumExt(record);
  if (ext === null || typeof ext["signature"] !== "string") return null;
  const signature = text(ext["signature"]);
  const signer = accountAddress(text(ext["signer"]));
  const message = record.text?.state === "verified" ? record.text.text : null;
  if (signature === null || signer === null || message === null) return null;
  if (!SIGNATURE.test(signature) || !ADDRESS.test(signer)) return null;
  if (
    !/eip-?191|personal_sign/iu.test(text(ext["signature_scheme"]) ?? "eip191")
  )
    return null;
  return {
    title: cleanLabel(bodyText(record, "title") ?? label),
    instrument: text(ext["instrument"]),
    message,
    signature: signature as Hex,
    scheme: "eip191",
    signer: signer as Hex,
    signerNames: strings(ext["signer_ens"]),
    signedOn: text(ext["signed_on"] ?? record.profile?.effectiveAt ?? null),
    publishedAt: evidenceLinks(record, "signature_publication"),
    lots: strings(ext["lots"]),
    proof,
  };
}

export function signedStatementOf(
  record: OnchainMuseumRecord,
  proof: RecordProof,
  label: string
): CatalogueSignedStatement | null {
  if (familyOf(record) !== "PRV_DOCUMENT") return null;
  const block = signatureBlock(record);
  if (block === null) return extStatement(record, proof, label);
  const signature = text(block["signature"] ?? block["value"]);
  const signerBlock = asRecord(block["signer"]);
  const signer = accountAddress(
    text(signerBlock?.["address"] ?? block["signer_address"] ?? block["signer"])
  );
  const message =
    text(block["message"] ?? block["message_utf8"] ?? block["signed_text"]) ??
    (record.text?.state === "verified" ? record.text.text : null);
  if (signature === null || signer === null || message === null) return null;
  if (!SIGNATURE.test(signature) || !ADDRESS.test(signer)) return null;
  const scheme = text(block["scheme"] ?? block["signature_scheme"]) ?? "eip191";
  if (!/eip-?191|personal_sign/iu.test(scheme)) return null;
  const title = text(block["instrument"] ?? block["title"]);
  return {
    title: cleanLabel(title ?? label),
    instrument: blockInstrument(record, title),
    message,
    signature: signature as Hex,
    scheme: "eip191",
    signer: signer as Hex,
    signerNames: strings(signerBlock?.["ens"] ?? block["signer_ens"]).map(
      (name) => name.replace(/\s*\(.*\)\s*$/u, "")
    ),
    signedOn: text(
      block["signed_on"] ??
        block["signed_at"] ??
        record.profile?.effectiveAt ??
        null
    ),
    publishedAt: httpsLinks(
      block["published"] ?? block["published_at"] ?? block["sources"]
    ),
    lots: strings(block["lots"] ?? block["accession_numbers"]),
    proof,
  };
}
