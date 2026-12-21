import { ChainOperationError } from "@/lib/chain-identity/operation";

/**
 * Why this site stops a moved wave's settings change before anything is
 * signed. The page words each through the `wave-chain-settings` messages
 * (`waves.chainSettings.refusal.<code>`); the English message is kept for
 * logs and tests only.
 */
export type WaveSettingsRefusalCode =
  | "closed"
  | "unconfirmed"
  | "notManager"
  | "noDocument"
  | "mismatch"
  | "stale"
  | "notWaveDocument"
  | "slowMode"
  | "nameLength"
  | "connectWallet"
  | "inFlight"
  | "notController"
  | "groupNotOnChain"
  | "adminChatScope"
  | "inDesktop";

export class WaveSettingsRefusal extends ChainOperationError {
  constructor(
    readonly code: WaveSettingsRefusalCode,
    message: string,
    values: Readonly<Record<string, string>> = {}
  ) {
    // A local stale check carries the chain's own name for it.
    super(
      "rejected",
      message,
      code === "stale" ? "STALE_VERSION" : null,
      values
    );
    this.name = "WaveSettingsRefusal";
  }
}
