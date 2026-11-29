import type { Hex } from "viem";
import { asRecord, bodyOf, cleanLabel, familyOf } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { CatalogueLink, CatalogueSignedStatement, RecordProof } from "./types";

/**
 * Signed statements in the records: a PRV_DOCUMENT (a title instrument such
 * as a deed of gift, or a purchasing agent's statement) whose payload carries
 * the signed text, the signature and the signer. Field names follow the
 * Museum's release 3 mapping and accept a few spellings so the page renders
 * as soon as the record is on chain. A statement without a well-formed
 * address and 65-byte signature is not shown.
 */

const ADDRESS = /^0x[0-9a-fA-F]{40}$/u;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/u;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return value.trim() === "" ? [] : [value.trim()];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
}

function listOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined ? [] : [value];
}

function httpsLinks(value: unknown): CatalogueLink[] {
  return listOf(value)
    .map((item): CatalogueLink | null => {
      const object = asRecord(item);
      const href = text(object?.["url"] ?? object?.["uri"] ?? object?.["href"] ?? item);
      if (href?.startsWith("https://") !== true) return null;
      try {
        const url = new URL(href);
        return { label: text(object?.["label"]) ?? url.host, href: url.href };
      } catch {
        return null;
      }
    })
    .filter((link): link is CatalogueLink => link !== null);
}

/** The signature block of a payload: `body.signature` as an object, or flat fields. */
function signatureBlock(record: OnchainMuseumRecord): Record<string, unknown> | null {
  const body = bodyOf(record);
  const nested = asRecord(body["signature"]) ?? asRecord(body["signed_statement"]);
  if (nested !== null) return { ...nested, ...{ message: nested["message"] ?? body["message"] ?? body["signed_text"] } };
  if (typeof body["signature"] === "string") return body;
  return null;
}

export function signedStatementOf(
  record: OnchainMuseumRecord,
  proof: RecordProof,
  label: string
): CatalogueSignedStatement | null {
  if (familyOf(record) !== "PRV_DOCUMENT") return null;
  const block = signatureBlock(record);
  if (block === null) return null;
  const signature = text(block["signature"] ?? block["value"]);
  const signerBlock = asRecord(block["signer"]);
  const signer = text(signerBlock?.["address"] ?? block["signer_address"] ?? block["signer"]);
  const message =
    text(block["message"] ?? block["message_utf8"] ?? block["signed_text"]) ??
    (record.text?.state === "verified" ? record.text.text : null);
  if (signature === null || signer === null || message === null) return null;
  if (!SIGNATURE.test(signature) || !ADDRESS.test(signer)) return null;
  const scheme = text(block["scheme"] ?? block["signature_scheme"]) ?? "eip191";
  if (!/eip-?191|personal_sign/iu.test(scheme)) return null;
  return {
    title: cleanLabel(text(block["instrument"] ?? block["title"]) ?? label),
    message,
    signature: signature as Hex,
    scheme: "eip191",
    signer: signer as Hex,
    signerNames: strings(signerBlock?.["ens"] ?? block["signer_ens"]).map((name) =>
      name.replace(/\s*\(.*\)\s*$/u, "")
    ),
    signedOn: text(block["signed_on"] ?? block["signed_at"] ?? record.profile?.effectiveAt ?? null),
    publishedAt: httpsLinks(block["published"] ?? block["published_at"] ?? block["sources"]),
    lots: strings(block["lots"] ?? block["accession_numbers"]),
    proof,
  };
}
