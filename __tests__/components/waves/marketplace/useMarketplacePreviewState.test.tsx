import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import React from "react";

import { useMarketplacePreviewState } from "@/components/waves/marketplace/useMarketplacePreviewState";
import { fetchLinkPreview } from "@/services/api/link-preview-api";
import { fetchNftLink } from "@/services/api/nft-link-api";
import { createTestQueryClient } from "../../../utils/reactQuery";

jest.mock("@/services/api/link-preview-api", () => ({
  fetchLinkPreview: jest.fn(),
}));

jest.mock("@/services/api/nft-link-api", () => ({
  fetchNftLink: jest.fn(),
}));

const createWrapper = () => {
  const queryClient = createTestQueryClient();
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe("useMarketplacePreviewState", () => {
  const mockedFetchLinkPreview = fetchLinkPreview as jest.MockedFunction<
    typeof fetchLinkPreview
  >;
  const mockedFetchNftLink = fetchNftLink as jest.MockedFunction<
    typeof fetchNftLink
  >;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: null,
    });
  });

  it("returns success from nft-link media and skips open-graph fallback", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "manifold:123",
        platform: "manifold",
        chain: "ethereum",
        contract: "0x123",
        token: "1",
        name: "Wave Artifact",
        description: "Some description",
        media_uri: "https://cdn.example.com/nft-image.png",
        last_error_message: null,
        price: "1.25 ETH",
        price_currency: "ETH",
        last_successfully_updated: 1735689600,
        failed_since: null,
      },
    });

    const wrapper = createWrapper();
    const { result, unmount } = renderHook(
      () => useMarketplacePreviewState({ href }),
      {
        wrapper,
      }
    );

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedTitle: "Wave Artifact",
          resolvedPrice: "1.25 ETH",
          resolvedPriceCurrency: "ETH",
          resolvedMedia: {
            url: "https://cdn.example.com/nft-image.png",
            mimeType: "image/png",
          },
        })
      )
    );
    expect(mockedFetchLinkPreview).not.toHaveBeenCalled();
    unmount();
    const remounted = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper,
    });
    await waitFor(() => expect(remounted.result.current.type).toBe("success"));
    expect(mockedFetchNftLink).toHaveBeenCalledTimes(1);
  });

  it("resolves fresh data health when nft-link update is recent", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "manifold:123",
        platform: "manifold",
        chain: "ethereum",
        contract: "0x123",
        token: "1",
        name: "Wave Artifact",
        description: "Some description",
        media_uri: "https://cdn.example.com/nft-image.png",
        last_error_message: null,
        price: "1.25 ETH",
        price_currency: "ETH",
        last_successfully_updated: Math.floor(Date.now() / 1000),
        failed_since: null,
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedDataHealth: expect.objectContaining({
            state: "fresh",
          }),
        })
      )
    );
  });

  it("falls back to link preview title when nft-link title is missing", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "manifold:123",
        platform: "manifold",
        chain: "ethereum",
        contract: "0x123",
        token: "1",
        name: null,
        description: null,
        media_uri: "https://cdn.example.com/nft-image.png",
        last_error_message: null,
        price: "0.42 ETH",
        price_currency: "ETH",
        last_successfully_updated: 1735689600,
        failed_since: null,
      },
    });
    mockedFetchLinkPreview.mockResolvedValue({
      title: "Fallback title",
      description: "Fallback description",
      image: {
        url: "https://cdn.example.com/fallback-image.webp",
        type: "image/webp",
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedTitle: "Fallback title",
          resolvedMedia: {
            url: "https://cdn.example.com/nft-image.png",
            mimeType: "image/png",
          },
          resolvedPrice: "0.42 ETH",
          resolvedPriceCurrency: "ETH",
        })
      )
    );
    expect(mockedFetchLinkPreview).toHaveBeenCalledWith(href);
  });

  it("keeps nft-link media when title fallback fails", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "manifold:123",
        platform: "manifold",
        chain: "ethereum",
        contract: "0x123",
        token: "1",
        name: null,
        description: null,
        media_uri: "https://cdn.example.com/nft-image.png",
        last_error_message: null,
        price: "0.42 ETH",
        price_currency: "ETH",
        last_successfully_updated: 1735689600,
        failed_since: null,
      },
    });
    mockedFetchLinkPreview.mockRejectedValue(
      new Error("open-graph unavailable")
    );

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedMedia: {
            url: "https://cdn.example.com/nft-image.png",
            mimeType: "image/png",
          },
          resolvedPrice: "0.42 ETH",
          resolvedPriceCurrency: "ETH",
        })
      )
    );
    expect(
      result.current.type === "success" ? result.current.resolvedTitle : null
    ).toBeUndefined();
    expect(mockedFetchLinkPreview).toHaveBeenCalledWith(href);
  });

  it("falls back to link preview media when nft-link has no media", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchLinkPreview.mockResolvedValue({
      type: "manifold.listing",
      image: {
        url: "https://arweave.net/test-image.webp",
        type: "image/webp",
      },
      manifold: {
        listingId: "123",
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedMedia: {
            url: "https://arweave.net/test-image.webp",
            mimeType: "image/webp",
          },
        })
      )
    );
    expect(mockedFetchLinkPreview).toHaveBeenCalledWith(href);
  });

  it("sanitizes OpenSea overlay media in opensea-sanitized mode", async () => {
    const href =
      "https://opensea.io/item/ethereum/0x495f947276749ce646f68ac8c248420045cb7b5e/31136811317196283853097434082447684930607990400663529852029007509349076041729";
    mockedFetchLinkPreview.mockResolvedValue({
      image: {
        url: "https://opensea.io/item/test/opengraph-image?ts=1",
        type: "image/png",
      },
      images: [
        {
          url: "https://opensea.io/item/test/opengraph-image?ts=1",
          type: "image/png",
        },
        {
          url: "https://i.seadn.io/s/raw/files/radar-dome.png",
          type: "image/png",
        },
      ],
    });

    const { result } = renderHook(
      () => useMarketplacePreviewState({ href, mode: "opensea-sanitized" }),
      { wrapper: createWrapper() }
    );

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedMedia: {
            url: "https://i.seadn.io/s/raw/files/radar-dome.png",
            mimeType: "image/png",
          },
        })
      )
    );
  });

  it("returns error when both sources provide no media", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchLinkPreview.mockResolvedValue({
      type: "manifold.listing",
      title: "No media",
      manifold: {
        listingId: "123",
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "error",
          href,
          resolvedTitle: "No media",
          error: expect.objectContaining({
            message: "Failed to load marketplace preview",
          }),
        })
      )
    );
  });

  it("keeps known Foundation metadata without trying its closed marketplace page", async () => {
    const href =
      "https://foundation.app/mint/eth/0x330e35276fc1f8cd4f6e4039dd0e3ebe7389d86f/1";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "FOUNDATION:eth:token:1",
        platform: "FOUNDATION",
        name: "Known title",
        media_uri: null,
        last_error_message: "MEDIA_UNAVAILABLE",
      },
    } as Awaited<ReturnType<typeof fetchNftLink>>);
    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });
    await waitFor(() =>
      expect(result.current).toMatchObject({
        type: "error",
        resolvedTitle: "Known title",
      })
    );
    expect(mockedFetchLinkPreview).not.toHaveBeenCalled();
  });

  it("keeps a known title when non-Foundation Open Graph enrichment fails", async () => {
    const href = "https://manifold.xyz/@creator/id/123";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: { name: "Known title", media_uri: null },
    } as Awaited<ReturnType<typeof fetchNftLink>>);
    mockedFetchLinkPreview.mockRejectedValue(new Error("unavailable page"));
    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });
    await waitFor(() =>
      expect(result.current).toMatchObject({
        type: "error",
        resolvedTitle: "Known title",
      })
    );
  });

  it("refetches a media-free fallback on remount and recovers without losing the known title", async () => {
    const href = "https://manifold.xyz/@creator/id/123";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: { name: "Known title", media_uri: null },
    } as Awaited<ReturnType<typeof fetchNftLink>>);
    mockedFetchLinkPreview.mockRejectedValueOnce(new Error("unavailable page"));
    const wrapper = createWrapper();
    const first = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper,
    });
    await waitFor(() =>
      expect(first.result.current).toMatchObject({
        type: "error",
        resolvedTitle: "Known title",
      })
    );
    first.unmount();
    mockedFetchLinkPreview.mockResolvedValueOnce({
      title: "Recovered page",
      image: { url: "https://cdn.example.com/recovered.png" },
    });
    const recovered = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper,
    });
    await waitFor(() =>
      expect(recovered.result.current).toMatchObject({
        type: "success",
        resolvedTitle: "Known title",
        resolvedMedia: { url: "https://cdn.example.com/recovered.png" },
      })
    );
    expect(mockedFetchNftLink).toHaveBeenCalledTimes(2);
    expect(mockedFetchLinkPreview).toHaveBeenCalledTimes(2);
  });

  it("returns error health state when nft-link includes last_error_message", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: {
        canonical_id: "manifold:123",
        platform: "manifold",
        chain: "ethereum",
        contract: "0x123",
        token: "1",
        name: "Wave Artifact",
        description: "Some description",
        media_uri: "https://cdn.example.com/nft-image.png",
        last_error_message: "Metadata provider timeout",
        price: "1.25 ETH",
        price_currency: "ETH",
        last_successfully_updated: Math.floor(Date.now() / 1000),
        failed_since: Math.floor(Date.now() / 1000),
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedDataHealth: expect.objectContaining({
            state: "error",
          }),
        })
      )
    );

    if (result.current.type === "success") {
      expect(result.current.resolvedDataHealth.details).toContain(
        "Metadata provider timeout"
      );
    }
  });

  it("returns success from open-graph when nft-link request fails", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockRejectedValue(new Error("nft-link unavailable"));
    mockedFetchLinkPreview.mockResolvedValue({
      title: "Open graph title",
      image: {
        url: "https://arweave.net/og-image.png",
        type: "image/png",
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedTitle: "Open graph title",
          resolvedMedia: {
            url: "https://arweave.net/og-image.png",
            mimeType: "image/png",
          },
        })
      )
    );
    expect(mockedFetchLinkPreview).toHaveBeenCalledWith(href);
  });

  it("returns validation error and skips requests for blank href", () => {
    const { result } = renderHook(
      () => useMarketplacePreviewState({ href: "   " }),
      { wrapper: createWrapper() }
    );

    expect(result.current).toEqual(
      expect.objectContaining({
        type: "error",
        href: "   ",
        error: expect.objectContaining({
          message: "A valid URL is required to fetch link preview metadata.",
        }),
      })
    );
    expect(mockedFetchNftLink).not.toHaveBeenCalled();
    expect(mockedFetchLinkPreview).not.toHaveBeenCalled();
  });

  it("returns unknown data health when metadata fields are missing", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";
    mockedFetchNftLink.mockResolvedValue({
      is_enrichable: true,
      validation_error: null,
      data: null,
    });
    mockedFetchLinkPreview.mockResolvedValue({
      title: "Open graph title",
      image: {
        url: "https://arweave.net/og-image.png",
        type: "image/png",
      },
    });

    const { result } = renderHook(() => useMarketplacePreviewState({ href }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.objectContaining({
          type: "success",
          href,
          resolvedDataHealth: {
            state: "unknown",
            details: "NFT data update status unavailable",
          },
        })
      )
    );
  });
});
