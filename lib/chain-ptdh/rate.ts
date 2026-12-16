import type { Hex } from "viem";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { PTDH_RATE } from "@/lib/chain/codec/ops";
import { isRepCategoryName, PHASE1_PARAMS } from "@/lib/chain/codec/rules";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ChainOperationRequest } from "@/lib/chain-waves/ops";
import type { PtdhActor } from "./ops";

export interface PtdhRateTarget {
  readonly matter: "rep" | "nic" | "waveRep";
  readonly target: Hex;
  readonly category: string;
}

interface PtdhRateInput extends PtdhRateTarget {
  readonly grantId: Hex;
  readonly value: bigint;
  readonly priorVersion: bigint;
}

export const rateError = (code: string, message: string) =>
  new ChainOperationError("rejected", message, code);

export function rateId(id: Hex): Hex {
  if (!/^0x[0-9a-fA-F]{64}$/.test(id) || id === ZERO32) {
    throw rateError("PTDH_RATE_INVALID", "Expected a nonzero 32-byte id.");
  }
  return id.toLowerCase() as Hex;
}

function ratingCategory(input: PtdhRateTarget) {
  const name = input.category.trim();
  if (
    name === ""
      ? input.matter === "rep"
      : input.matter === "nic" || !isRepCategoryName(name)
  ) {
    throw rateError(
      "PTDH_RATE_CATEGORY",
      "Check the category for this rating."
    );
  }
  return {
    category: name === "" ? ZERO32 : repCategoryId(name),
    categoryName: name,
  };
}

function signerFields({ principal, signer }: PtdhActor) {
  if (signer.kind === "wallet") {
    if (
      !/^0x[0-9a-fA-F]{40}$/.test(signer.address) ||
      /^0x0+$/.test(signer.address)
    ) {
      throw rateError("PTDH_RATE_INVALID", "Expected a signing wallet.");
    }
    return { keyType: 1, signer: signer.address.toLowerCase() as Hex } as const;
  }
  if (principal === null || signer.kind !== "session") {
    throw rateError(
      "PTDH_NOT_GRANTEE",
      "A wallet acting on its own must sign directly."
    );
  }
  return {
    keyType: 2,
    keyId: rateId(signer.keyId),
    authRef: rateId(signer.grantId),
  } as const;
}

/** The same target and category select the state record and the signed change. */
export function rateFields(actor: PtdhActor, input: PtdhRateTarget) {
  const principal = actor.principal === null ? null : rateId(actor.principal);
  const target = rateId(input.target);
  if (!["rep", "nic", "waveRep"].includes(input.matter)) {
    throw rateError("PTDH_RATE_INVALID", "Choose REP, NIC or wave REP.");
  }
  if (input.matter !== "waveRep" && target === principal) {
    throw rateError("SELF_RATING", "You can't rate yourself.");
  }
  return {
    principal,
    ...signerFields(actor),
    body: {
      matter: input.matter === "nic" ? 2 : 1,
      targetKind: input.matter === "waveRep" ? 2 : 1,
      target,
      ...ratingCategory(input),
    },
  };
}

/** The grantee signs an absolute rating against the grantor's prior version. */
export function ptdhRateRequest(
  actor: PtdhActor,
  input: PtdhRateInput
): ChainOperationRequest {
  const { value, priorVersion } = input;
  const max = PHASE1_PARAMS.MAX_VOTE_ABS;
  if (typeof value !== "bigint" || value < -max || value > max) {
    throw rateError(
      "PTDH_RATE_VALUE",
      "This rating is outside the network's range."
    );
  }
  if (
    typeof priorVersion !== "bigint" ||
    priorVersion < 0n ||
    priorVersion >= 1n << 64n
  ) {
    throw rateError("PTDH_RATE_INVALID", "Check the version of the rating.");
  }
  const { body, ...header } = rateFields(actor, input);
  return {
    primaryType: PTDH_RATE.primaryType,
    request: {
      opType: PTDH_RATE.name,
      ...header,
      body: {
        ...body,
        value: value.toString(),
        priorVersion: priorVersion.toString(),
        grantId: rateId(input.grantId),
      },
    },
  };
}
