/**
 * An object's id on the 6529 chain: `0x` and 64 hex digits. Waves,
 * identities, drops, groups and competitions on the chain have one, and the
 * API accepts it wherever it takes the object's 6529.io id. A wave made on the
 * chain uses its chain id as its 6529.io id too. The canonical form is
 * lowercase; the API compares chain ids without case.
 */
const CHAIN_ID_PATTERN = /^0x[0-9a-f]{64}$/i;

export const isChainId = (value: string): boolean =>
  CHAIN_ID_PATTERN.test(value);
