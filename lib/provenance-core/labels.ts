// Copied from 6529-Collections/6529-provenance-app src/labels.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, hexToBytes, type Abi, type Address, type Hex, type PublicClient } from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyGetReleaseAbi } from "./abi/legacy";
import { blockFor } from "./read";
import { readBuild, releaseHasSealedBy } from "./registry";

/**
 * A label as the registry holds it. The contract takes any bytes up to its build's limit
 * (`maxLabelBytes`: 128 up to beta.1, 256 from beta.2) and does not check them as UTF-8, while viem decodes
 * an ABI string with a replacement character for each invalid sequence. A screen that needs to tell
 * the two apart reads the bytes.
 */
export interface LabelBytes {
  bytes: Hex;
  /** The bytes as UTF-8, with U+FFFD for each invalid sequence and a leading byte order mark kept. */
  text: string;
  /** False when the bytes are not valid UTF-8, so `text` holds replacement characters the publisher did not write. */
  validUtf8: boolean;
}

const utf8Lenient = new TextDecoder("utf-8", { ignoreBOM: true });
const utf8Fatal = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * The on-chain label as a hint a screen shows before a record's payload is fetched: its text, in
 * the language the registry's declaration gives in `label_lang`. Undefined when the label is empty
 * or is not valid UTF-8, since the registry checks neither its encoding nor its language. The label
 * a reader shows for a record is the payload's `body.label`, read in the reader's language, once
 * the payload is fetched and verified; the hint then gives way to it.
 */
export function labelHint(label: LabelBytes, labelLang: string): { text: string; lang: string } | undefined {
  if (!label.validUtf8 || label.text === "") return undefined;
  return { text: label.text, lang: labelLang };
}

/** Decodes label bytes, saying whether they are valid UTF-8. */
export function decodeLabel(bytes: Hex | Uint8Array): LabelBytes {
  const raw = typeof bytes === "string" ? hexToBytes(bytes) : bytes;
  let validUtf8 = true;
  try {
    utf8Fatal.decode(raw);
  } catch {
    validUtf8 = false;
  }
  return { bytes: bytesToHex(raw), text: utf8Lenient.decode(raw), validUtf8 };
}

type AbiParam = { name?: string; type: string; internalType?: string; components?: readonly AbiParam[] };
type AbiFunction = { type: string; name?: string; outputs?: readonly AbiParam[] };

// `bytes` has the same encoding as `string`, so a `label` read as `bytes` arrives undecoded.
function labelAsBytes(p: AbiParam): AbiParam {
  return {
    ...p,
    ...(p.name === "label" && p.type === "string" ? { type: "bytes", internalType: "bytes" } : {}),
    ...(p.components ? { components: p.components.map(labelAsBytes) } : {}),
  };
}

function withLabelBytes(source: readonly unknown[], name: string): Abi {
  const item = (source as readonly AbiFunction[]).find((x) => x.type === "function" && x.name === name);
  if (!item?.outputs) throw new Error(`the ABI has no function ${name}`);
  return [{ ...item, outputs: item.outputs.map(labelAsBytes) }] as unknown as Abi;
}

// getVersion returns the same tuple in every known build (their ABI snapshots agree), so one
// fragment reads them all; getRelease gained sealedBy in test build 3.
const versionLabelAbi = withLabelBytes(abi, "getVersion");
const releaseLabelAbi = withLabelBytes(abi, "getRelease");
const legacyReleaseLabelAbi = withLabelBytes(legacyGetReleaseAbi, "getRelease");

/** The label bytes of a version. A deleted version's label is empty. */
export async function readVersionLabel(
  client: PublicClient,
  address: Address,
  subjectId: Hex,
  version: number,
  blockNumber?: bigint,
): Promise<LabelBytes> {
  const v = (await client.readContract({
    address,
    abi: versionLabelAbi,
    functionName: "getVersion",
    args: [subjectId, version],
    blockNumber: await blockFor(client, blockNumber),
  })) as { label: Hex };
  return decodeLabel(v.label);
}

/** The label bytes of a release header, read with the `getRelease` of the registry's build. */
export async function readReleaseLabel(
  client: PublicClient,
  address: Address,
  releaseId: number,
  blockNumber?: bigint,
): Promise<LabelBytes> {
  const block = await blockFor(client, blockNumber);
  const withSealedBy = releaseHasSealedBy(await readBuild(client, address, block));
  const r = (await client.readContract({
    address,
    abi: withSealedBy ? releaseLabelAbi : legacyReleaseLabelAbi,
    functionName: "getRelease",
    args: [releaseId],
    blockNumber: block,
  })) as { label: Hex };
  return decodeLabel(r.label);
}
