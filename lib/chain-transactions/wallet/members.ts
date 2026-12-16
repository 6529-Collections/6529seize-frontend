/** An address shortened as 6529.io's chain pages show one. */
export const shortAddress = (address: string): string =>
  `${address.slice(0, 8)}…${address.slice(-6)}`;
