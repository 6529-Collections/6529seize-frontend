/** @jest-environment node */
import { createHash } from "node:crypto";
import {
  claimFiles,
  checkPublication,
} from "@/components/drop-forge/craft/sections/claim-readback";
import type { MintingClaim } from "@/generated/models/MintingClaim";
const art = "abc";
const id = "x".repeat(43);
const claim = {
  name: "Artwork",
  claim_id: 595,
  metadata_location: "y".repeat(43),
  image_location: id,
  image_details: {
    bytes: 3,
    sha256: createHash("sha256").update(art).digest("hex"),
  },
} as MintingClaim;
const metadata = {
  name: claim.name,
  image: "https://arweave.net/" + id,
  image_url: "https://arweave.net/" + id,
  attributes: [{ trait_type: "Type - Card", value: 595 }],
};
const confirmed = {
  block_height: 123,
  block_indep_hash: "block",
  number_of_confirmations: 1,
};
function check(
  index: number,
  body: string,
  status: unknown = confirmed,
  card: MintingClaim = claim
) {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input) =>
      String(input).endsWith("/status")
        ? Response.json(status)
        : new Response(body)
    );
  return checkPublication(
    claimFiles(card)[index]!,
    card,
    new AbortController().signal
  ).finally(() => fetch.mockRestore());
}
it("keeps header confirmation separate from retrieval and matching bytes", async () => {
  expect(await check(0, "")).toEqual({
    block: 123,
    downloaded: false,
    verified: false,
  });
  expect(await check(0, "Bad Gateway")).toEqual({
    block: 123,
    downloaded: true,
    verified: false,
  });
  expect(
    await check(0, JSON.stringify(metadata), {
      ...confirmed,
      number_of_confirmations: 0,
    })
  ).toEqual({ block: null, downloaded: true, verified: true });
});
it("binds the downloaded document to the published card and artwork", async () => {
  expect((await check(0, JSON.stringify(metadata))).verified).toBe(true);
  for (const change of [
    { name: "other" },
    { image: "other" },
    { image_url: "other" },
    { attributes: [] },
  ]) {
    expect(
      (await check(0, JSON.stringify({ ...metadata, ...change }))).verified
    ).toBe(false);
  }
});
it("checks the digest even for a same-length image and rejects oversized streams", async () => {
  expect((await check(1, art)).verified).toBe(true);
  expect((await check(1, "abd")).verified).toBe(false);
  expect((await check(1, "abcd")).downloaded).toBe(false);
});
it("never requests a non-transaction location", async () => {
  const fetch = jest.spyOn(globalThis, "fetch");
  try {
    const result = await checkPublication(
      { id: "missing", kind: "metadata" },
      claim,
      new AbortController().signal
    );
    expect(result.verified).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});

it("reports unavailable for unknown size and still checks animation identity", async () => {
  const animation = "v".repeat(43);
  const film = { ...claim, animation_location: animation };
  expect(await check(2, "", confirmed, film)).toEqual({
    block: 123,
    downloaded: null,
    verified: null,
  });
  expect(
    (await check(0, JSON.stringify(metadata), confirmed, film)).verified
  ).toBe(false);
  const doc = {
    ...metadata,
    animation_url: "https://arweave.net/" + animation,
  };
  expect((await check(0, JSON.stringify(doc), confirmed, film)).verified).toBe(
    true
  );
  const huge = {
    ...film,
    image_details: { ...film.image_details!, bytes: 250000001 },
  };
  expect((await check(1, art, confirmed, huge)).verified).toBeNull();
});

it("preserves a completed metadata mismatch when only the block lookup times out", async () => {
  jest.useFakeTimers();
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, options) =>
      String(input).endsWith("/status")
        ? new Promise<Response>((_, reject) => {
            options?.signal?.addEventListener(
              "abort",
              () => reject(new Error("timeout")),
              { once: true }
            );
          })
        : new Response("{}")
    );
  try {
    const result = checkPublication(
      claimFiles(claim)[0]!,
      claim,
      new AbortController().signal
    );
    await jest.advanceTimersByTimeAsync(30001);
    await expect(result).resolves.toEqual({
      block: null,
      downloaded: true,
      verified: false,
    });
  } finally {
    jest.useRealTimers();
    fetch.mockRestore();
  }
});
