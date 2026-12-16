/**
 * What every P40 schema rule file here uses: the failure a rule returns
 * for a body field, the zero test for a bytes32 word, and the pattern of an
 * address held as a bytes32 word. `rules.ts` and `transferRules.ts` import
 * them from here.
 */
import type { Hex } from "viem";

import { isZeroValue } from "./ce";
import { ChainCodecError, resultDetail } from "./errors";
import { bytes32 } from "./schema";

export function failure(
  code: number,
  reason: string,
  field: number,
  item = 0
): ChainCodecError {
  return new ChainCodecError(code, reason, ["body"], resultDetail(field, item));
}

export const isZero32 = (value: Hex): boolean => isZeroValue(bytes32, value);

export const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/i;
