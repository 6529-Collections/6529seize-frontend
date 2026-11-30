import { getMarketplaceFallback } from "@/components/waves/marketplace/marketplaceFallback";

const contract = "0x330e35276fc1f8cd4f6e4039dd0e3ebe7389d86f";

it.each(["foundation.app", "www.foundation.app"])(
  "derives the Foundation token identity from %s",
  (host) => {
    const href = `https://${host}/mint/eth/${contract}/1`;
    expect(getMarketplaceFallback(href)).toMatchObject({
      href,
      marketplace: "Foundation",
      tokenId: "1",
      contract,
    });
    expect(getMarketplaceFallback(href).displayUrl).toContain("0x330e…d86f/1");
  }
);

it("retains a token ID above Number.MAX_SAFE_INTEGER exactly", () => {
  const tokenId =
    "115792089237316195423570985008687907853269984665640564039457584007913129639935";
  expect(
    getMarketplaceFallback(
      `https://foundation.app/mint/eth/${contract}/${tokenId}`
    ).tokenId
  ).toBe(tokenId);
});

it.each([
  "javascript:alert(1)",
  "data:text/html,unsafe",
  "https://user:secret@foundation.app/mint/eth/contract/1",
  "invalid",
])("does not make an unsafe or invalid destination openable", (href) => {
  expect(getMarketplaceFallback(href).href).toBeNull();
});

it.each([
  `https://foundation.app.evil.example/mint/eth/${contract}/1`,
  `https://foundation.app/mint/eth/${contract}/not-a-token`,
  "https://manifold.xyz/@creator/id/123",
  "https://foundation.app/123",
])(
  "does not invent an Ethereum token identity from unrelated paths",
  (href) => {
    expect(getMarketplaceFallback(href).tokenId).toBeNull();
    expect(getMarketplaceFallback(href).contract).toBeNull();
  }
);

it("keeps query and fragment in the destination while shortening only the visible identity", () => {
  const href = `https://foundation.app/mint/eth/${contract}/1?source=wave#original`;
  const fallback = getMarketplaceFallback(href);
  expect(fallback.href).toBe(href);
  expect(fallback.displayUrl).toBe("foundation.app/mint/eth/0x330e…d86f/1");
});
