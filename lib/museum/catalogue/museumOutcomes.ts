/**
 * Outcome words a Museum decision's record states (`body.outcome`), read
 * one way everywhere: a refusal is checked first, so "not_accepted" never
 * reads as an acceptance.
 */

/** Outcomes by which a Museum decision refused. */
const REFUSED = /declin|reject|refus|withdr|not_/u;
/**
 * Outcomes by which a Museum decision did what its type says; a correction's
 * `amended` is its act.
 */
const ACTED = /accept|approv|adopt|accession|select|award|grant|amend|correct/u;

export function isMuseumRefusal(stated: string): boolean {
  return REFUSED.test(stated);
}

export function isMuseumOpen(stated: string): boolean {
  return stated === "open" || stated.includes("pend");
}

/**
 * True when the record states that the Museum acted (accepted, approved,
 * accessioned, selected) or states no outcome at all. A refusal, an open
 * decision or an unknown word is no act.
 */
export function isMuseumAct(stated: string | null): boolean {
  if (stated === null) return true;
  if (isMuseumRefusal(stated) || isMuseumOpen(stated)) return false;
  return ACTED.test(stated);
}
