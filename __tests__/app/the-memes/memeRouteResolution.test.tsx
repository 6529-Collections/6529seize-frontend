import MemePage, { generateMetadata } from "@/app/the-memes/[id]/page";
import { generateMetadata as generateDistributionMetadata } from "@/app/the-memes/[id]/distribution/page";
import { resolveMemeRoute } from "@/app/the-memes/[id]/memeRouteResolution";
import { getSharedAppServerSideProps } from "@/components/the-memes/MemeShared";
import { MEMES_CONTRACT } from "@/constants/constants";
import { fetchUrl } from "@/services/6529api";
import { render, screen } from "@testing-library/react";

jest.mock("react", () => ({
  ...jest.requireActual("react"),
  cache: (fn: unknown) => fn,
}));
jest.mock("@/services/6529api", () => ({ fetchUrl: jest.fn() }));
jest.mock("@/components/the-memes/MemeShared", () => ({
  getSharedAppServerSideProps: jest.fn(),
  MEME_FOCUS: { LIVE: "live" },
}));
jest.mock("@/components/the-memes/MemePage", () => ({
  __esModule: true,
  default: ({
    nftId,
    initialData,
  }: {
    readonly nftId: string;
    readonly initialData?: { readonly nftNotFound?: boolean };
  }) => (
    <div
      data-testid="meme-page"
      data-token={nftId}
      data-upcoming={initialData?.nftNotFound}
    />
  ),
}));
jest.mock("@/components/distribution/Distribution", () => ({
  __esModule: true,
  default: () => null,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchUrl).mockResolvedValue({ data: [] });
  jest.mocked(getSharedAppServerSideProps).mockResolvedValue({
    title: "The Memes card",
    robots: { index: true, follow: true },
  });
});

it.each(["574", "575", "576", "600", "999999999"])(
  "resolves unpublished card %s to the upcoming view",
  async (id) => {
    await expect(resolveMemeRoute(id)).resolves.toEqual({ kind: "upcoming" });
    expect(fetchUrl).toHaveBeenCalledTimes(2);
  }
);

it.each(["0", "-1", "notanumber", "575x", "1.5", "9007199254740992"])(
  "rejects invalid id %s before fetching",
  async (id) => {
    await expect(resolveMemeRoute(id)).resolves.toEqual({ kind: "missing" });
    expect(fetchUrl).not.toHaveBeenCalled();
  }
);

it("resolves indexed cards as published", async () => {
  const nft = { id: 574, contract: MEMES_CONTRACT };
  jest.mocked(fetchUrl).mockImplementation(async (url) => ({
    data: String(url).includes("/nfts?") ? [nft] : [{ id: 574 }],
  }));
  await expect(resolveMemeRoute("574")).resolves.toEqual({
    kind: "published",
    nft,
    nftMeta: { id: 574 },
  });
});

it("does not disguise failed reads as an upcoming card", async () => {
  jest.mocked(fetchUrl).mockRejectedValue(new Error("Fixture unavailable"));
  await expect(resolveMemeRoute("576")).resolves.toEqual({
    kind: "unavailable",
  });
});

it("does not replace partially indexed data with a scheduled placeholder", async () => {
  jest.mocked(fetchUrl).mockImplementation(async (url) => ({
    data: String(url).includes("/nfts?") ? [] : [{ id: 576 }],
  }));
  await expect(resolveMemeRoute("576")).resolves.toEqual({
    kind: "unavailable",
  });
});

it.each(["575", "600", "999999999"])(
  "opens the existing upcoming view for %s",
  async (id) => {
    render(await MemePage({ params: Promise.resolve({ id }) }));
    expect(screen.getByTestId("meme-page")).toHaveAttribute("data-token", id);
    expect(screen.getByTestId("meme-page")).toHaveAttribute(
      "data-upcoming",
      "true"
    );
  }
);

it.each([
  ["575", false],
  ["600", false],
  ["999999999", false],
])("sets search indexing for %s to %s", async (id, index) => {
  const metadata = await generateMetadata({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({}),
  });
  expect(metadata.title).toBe("The Memes card");
  expect(metadata.robots).toEqual({ index, follow: true });
});

it.each([
  ["575", false],
  ["600", false],
  ["999999999", false],
])(
  "keeps the matching distribution placeholder's indexing consistent for %s",
  async (id, index) => {
    const metadata = await generateDistributionMetadata({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata.title).toBe("The Memes card");
    expect(metadata.robots).toEqual({ index, follow: true });
  }
);
