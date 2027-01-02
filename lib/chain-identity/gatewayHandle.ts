import type { Hex } from "viem";

/**
 * The gateway can return eligible even when it could not check TDH or
 * Level. Under Rule 21 the decision for a T- name can still be conclusive
 * when the identity's Level for regular names is unknown.
 */
export interface ChainHandleClaim {
  readonly eligible: boolean;
  readonly seasonedTdh: string | null;
  readonly minTdh: string | null;
  /** Rule 21 supplies this for each name, including zero for T- names. */
  readonly minLevel?: number;
  readonly nextClaimAt: number | null;
  readonly shortNamesOpen: boolean;
  readonly reason:
    | "short"
    | "wait"
    | "tdh"
    | "tdh_unchecked"
    | "level"
    | "level_unchecked"
    | null;
}

export interface ChainHandle {
  readonly handle: string;
  readonly valid: boolean;
  readonly available: boolean;
  readonly status: "free" | "claimed" | "reserved" | "invalid";
  readonly principalId: Hex | null;
  /** With `claimFor`, from gateway 0.30: free and that identity may claim it. */
  readonly claimable?: boolean;
  readonly handleClaim?: ChainHandleClaim;
}
