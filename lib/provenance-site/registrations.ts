import type { Action } from "@/lib/provenance-core/actions";
import type {
  HashRef,
  Registration,
  Registrations,
} from "@/lib/provenance-core/registry";

export interface RegistrationPlan {
  /** Calls for every registration the target lacks: canonical forms, record types, then schemas. */
  readonly actions: Action[];
  readonly counts: {
    readonly canonicalizations: number;
    readonly recordTypes: number;
    readonly schemas: number;
  };
  /** Literals the target holds with other values than the source; they are left out. */
  readonly conflicts: string[];
}

const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const sameHash = (a: HashRef, b: HashRef) =>
  a.algorithm === b.algorithm &&
  sameHex(a.digest, b.digest) &&
  sameHex(a.canonicalizationId, b.canonicalizationId);

function byId<T extends Registration>(list: readonly T[]): Map<string, T> {
  return new Map(list.map((entry) => [entry.id.toLowerCase(), entry]));
}

/**
 * The calls that give `target` every registration `source` holds, as the owner Safe sends them.
 * Registrations are keyed by ID, the Keccak-256 of the literal. One the target already holds with
 * the same values is skipped. One it holds with other values, such as another schema hash, cannot
 * be changed, so it is reported as a conflict instead. Schemas are registered by document hash and
 * CID, with no document stored on chain, as the source's are.
 */
export function registrationPlan(
  source: Registrations,
  target: Registrations
): RegistrationPlan {
  const actions: Action[] = [];
  const conflicts: string[] = [];
  const counts = { canonicalizations: 0, recordTypes: 0, schemas: 0 };

  const canon = byId(target.canonicalizations);
  for (const entry of source.canonicalizations) {
    const held = canon.get(entry.id.toLowerCase());
    if (held === undefined) {
      actions.push({
        kind: "registerCanonicalization",
        literal: entry.literal,
        specCid: entry.specCid,
      });
      counts.canonicalizations += 1;
    } else if (!sameHex(held.specCid, entry.specCid)) {
      conflicts.push(entry.literal);
    }
  }

  const types = byId(target.recordTypes);
  for (const entry of source.recordTypes) {
    if (types.has(entry.id.toLowerCase())) continue;
    actions.push({ kind: "registerRecordType", literal: entry.literal });
    counts.recordTypes += 1;
  }

  const schemas = byId(target.schemas);
  for (const entry of source.schemas) {
    const held = schemas.get(entry.id.toLowerCase());
    if (held === undefined) {
      actions.push({
        kind: "registerSchema",
        literal: entry.literal,
        documentHash: { ...entry.documentHash },
        cid: entry.cid,
        document: "0x",
      });
      counts.schemas += 1;
    } else if (
      !sameHash(held.documentHash, entry.documentHash) ||
      !sameHex(held.cid, entry.cid)
    ) {
      conflicts.push(entry.literal);
    }
  }

  return { actions, counts, conflicts };
}
