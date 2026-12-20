import type { SitePins } from "./site-verifier";

type Assignment = Pick<
  SitePins,
  | "epochId"
  | "waveUuid"
  | "policyHash"
  | "signingSpki"
  | "notBeforeMs"
  | "expiresAtMs"
>;

// This release has no authority until the matching site assignment is installed.
export function designatedWave(): Assignment | null {
  return null;
}
