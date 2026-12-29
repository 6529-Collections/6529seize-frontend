// The indexer resolves contract references into the NFT's media URLs.
// Browsers and native webviews cannot use the references as file URLs.
export function browserMedia(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (
    !url ||
    /^(?:(?:onchain|web3|w3):|data:(?!image\/|video\/|audio\/))/i.test(url)
  )
    return undefined;
  return url;
}
