/**
 * Asset IDs as the burn screens and the asset records show them. This file
 * imports nothing, so a record can use it without loading a screen's
 * pickers or the reads behind them.
 */

/** "0x1234…cdef": enough of an ID to tell two tokens of one symbol apart. */
export const shortTokenId = (assetId: string): string =>
  `${assetId.slice(0, 6)}…${assetId.slice(-4)}`;
