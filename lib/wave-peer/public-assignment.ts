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

// This public site assignment is independent of the signed device grant.
// An epoch change requires a new explicit choice on every device.
const site: Assignment = Object.freeze({
  epochId: "0xf58daef6ed6cc124f1bcf7cc0beb99cb8e449aa6070e327ad153efd9d2bbcb8b",
  waveUuid: "1853ebd4-d620-42b8-b091-854afd37ed8d",
  policyHash:
    "0x1b3cbe7e3f6e5b756a8923b7e91cd93f5c52196b18663fb5b50818b59016ade6",
  signingSpki:
    "0x3059301306072a8648ce3d020106082a8648ce3d0301070342000419b021e6caeba230a5e2762b6125305e8ef490989619c0e4f03f29a5cd04717725b7c73b72bd1171253fb85d53abeee3e02f58e0d62c4804968ef31260673432",
  notBeforeMs: 1797735600000,
  expiresAtMs: 1800327600000,
});

export function designatedWave(): Assignment | null {
  return site;
}
