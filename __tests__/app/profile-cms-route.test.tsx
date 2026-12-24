import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";

import ProfileCmsPage, {
  generateMetadata,
} from "@/app/[user]/[...cmsPath]/page";
import exhibitionRoomPackage from "@/ops/workstreams/profile-native-cms-roadmap/phase-1/fixtures/valid/exhibition-room.package.json";
import minimalPackage from "@/ops/workstreams/profile-native-cms-roadmap/phase-1/fixtures/valid/minimal-profile-homepage.package.json";
import type { CmsPackageV1 } from "@/lib/profile-cms/protocol/v1";
import { getProfileCmsPrimarySite } from "@/lib/profile-cms/runtime/fetcher";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { getUserProfile } from "@/helpers/server.helpers";
import { publicEnv } from "@/config/env";

jest.mock("@/components/profile-cms/CmsSiteRenderer", () => ({
  __esModule: true,
  default: ({
    page,
  }: {
    readonly page: { readonly metadata: { title: string } };
  }) => <div data-testid="cms-renderer">{page.metadata.title}</div>,
}));

jest.mock("@/helpers/server.app.helpers", () => ({
  getAppCommonHeaders: jest.fn(),
}));

jest.mock("@/helpers/server.helpers", () => ({
  getUserProfile: jest.fn(),
}));

jest.mock("@/lib/profile-cms/runtime/fetcher", () => ({
  getProfileCmsPrimarySite: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: jest.fn((target: string) => {
    throw new Error(`NEXT_REDIRECT:${target}`);
  }),
}));

const getAppCommonHeadersMock = getAppCommonHeaders as jest.Mock;
const getUserProfileMock = getUserProfile as jest.Mock;
const getProfileCmsPrimarySiteMock = getProfileCmsPrimarySite as jest.Mock;
const cmsPackage = minimalPackage as unknown as CmsPackageV1;
const roomCmsPackage = exhibitionRoomPackage as unknown as CmsPackageV1;

describe("profile CMS App Router catch-all", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getAppCommonHeadersMock.mockResolvedValue({});
    getUserProfileMock.mockResolvedValue({
      handle: "punk6529",
      primary_wallet: "0xf58fE66AF1A8C792Cd64D8d706edDabAdFCB2FD0",
    });
    getProfileCmsPrimarySiteMock.mockResolvedValue({
      cmsPackage,
      source: "fixture",
    });
  });

  it("does not claim the bare profile route", async () => {
    await expect(
      ProfileCmsPage({
        params: Promise.resolve({ user: "punk6529" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("turns a structured missing-profile response into a route 404", async () => {
    getUserProfileMock.mockRejectedValueOnce(
      Object.assign(new Error("missing identity"), { status: 404 })
    );

    await expect(
      ProfileCmsPage({
        params: Promise.resolve({
          user: "missing",
          cmsPath: ["index.html"],
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("does not fetch profile data for non-CMS nested profile paths", async () => {
    await expect(
      ProfileCmsPage({
        params: Promise.resolve({
          user: "punk6529",
          cmsPath: ["collected"],
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getUserProfileMock).not.toHaveBeenCalled();
    expect(getProfileCmsPrimarySiteMock).not.toHaveBeenCalled();
  });

  it("renders the CMS website at /:handle/index.html", async () => {
    const page = await ProfileCmsPage({
      params: Promise.resolve({
        user: "punk6529",
        cmsPath: ["index.html"],
      }),
    });

    render(page);

    expect(screen.getByTestId("cms-renderer")).toHaveTextContent("punk6529");
    expect(getProfileCmsPrimarySiteMock).toHaveBeenCalledWith({
      handle: "punk6529",
      headers: {},
    });
  });

  it("renders a published room package through the CMS catch-all route", async () => {
    getProfileCmsPrimarySiteMock.mockResolvedValueOnce({
      cmsPackage: roomCmsPackage,
      source: "fixture",
    });

    const page = await ProfileCmsPage({
      params: Promise.resolve({
        user: "punk6529",
        cmsPath: ["index.html"],
      }),
    });

    render(page);

    expect(screen.getByTestId("cms-renderer")).toHaveTextContent(
      "3D Room Fixture"
    );
  });

  it("serves a readable page and emits its trusted canonical address", async () => {
    const studioPackage: CmsPackageV1 = {
      ...cmsPackage,
      payload: {
        ...cmsPackage.payload,
        pages: cmsPackage.payload.pages.map((page) => ({
          ...page,
          path: "/punk6529/studio/index.html",
          metadata: {
            ...page.metadata,
            canonical_url: "https://untrusted.example/",
          },
        })),
        routes: [
          {
            path: "/punk6529/index.html",
            kind: "alias",
            target: "/punk6529/studio/index.html",
          },
          {
            path: "/punk6529/studio/index.html",
            kind: "page",
            page_id: "page-home",
          },
        ],
      },
    };
    getProfileCmsPrimarySiteMock.mockResolvedValue({
      cmsPackage: studioPackage,
      source: "fixture",
    });
    const params = Promise.resolve({ user: "punk6529", cmsPath: ["studio"] });
    render(await ProfileCmsPage({ params }));
    expect(screen.getByTestId("cms-renderer")).toBeInTheDocument();
    const metadata = await generateMetadata({ params });
    const canonical = new URL("/punk6529/studio", publicEnv.BASE_ENDPOINT).href;
    expect(metadata.alternates?.canonical).toBe(canonical);
    expect(metadata.openGraph).toMatchObject({ url: canonical });
  });

  it("returns a safe empty state when no primary CMS site exists", async () => {
    getProfileCmsPrimarySiteMock.mockResolvedValueOnce(null);

    const page = await ProfileCmsPage({
      params: Promise.resolve({
        user: "punk6529",
        cmsPath: ["index.html"],
      }),
    });

    render(page);

    expect(screen.getByText("Website page not found")).toBeInTheDocument();
  });

  it("uses the picker for a missing website without claiming it is published", async () => {
    getProfileCmsPrimarySiteMock.mockResolvedValue(null);
    const params = Promise.resolve({
      user: "punk6529",
      cmsPath: ["index.html"],
    });
    try {
      act(() => setLanguagePreference("de-DE"));
      render(await ProfileCmsPage({ params }));
      const title = await screen.findByRole("heading", {
        name: t("de-DE", "profileCms.state.empty.title"),
      });
      expect(title.closest("[lang]")).toHaveAttribute("lang", "de-DE");
      expect(title.closest("[lang]")).toHaveClass("[overflow-wrap:anywhere]");
      expect(
        screen.queryByText(t("de-DE", "profileCms.state.empty.description"))
      ).toBeNull();
      const metadata = await generateMetadata({ params });
      expect(metadata.description).not.toContain(
        t("en-US", "profileCms.state.empty.description")
      );
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("keeps the published-page explanation in the requested language", async () => {
    render(
      await ProfileCmsPage({
        params: Promise.resolve({
          user: "punk6529",
          cmsPath: ["missing", "index.html"],
        }),
        searchParams: Promise.resolve({ locale: "fr-FR" }),
      })
    );
    expect(
      await screen.findByText(t("fr-FR", "profileCms.state.empty.description"))
    ).toBeInTheDocument();
  });

  it("respects an author's noindex choice while keeping the published page reachable", async () => {
    const hiddenFromSearch = {
      ...cmsPackage,
      payload: {
        ...cmsPackage.payload,
        pages: cmsPackage.payload.pages.map((page) => ({
          ...page,
          metadata: { ...page.metadata },
        })),
      },
    };
    hiddenFromSearch.payload.pages[0]!.metadata.robots = "noindex";
    getProfileCmsPrimarySiteMock.mockResolvedValue({
      cmsPackage: hiddenFromSearch,
      source: "fixture",
    });
    const params = Promise.resolve({
      user: "punk6529",
      cmsPath: ["index.html"],
    });
    const metadata = await generateMetadata({ params });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    render(await ProfileCmsPage({ params }));
    expect(screen.getByTestId("cms-renderer")).toBeInTheDocument();
  });

  it.each([null, { cmsPackage, source: "fixture" }])(
    "does not claim an unpublished readable address",
    async (site) => {
      getProfileCmsPrimarySiteMock.mockResolvedValue(site);
      await expect(
        ProfileCmsPage({
          params: Promise.resolve({
            user: "punk6529",
            cmsPath: ["missing-page"],
          }),
        })
      ).rejects.toThrow("NEXT_NOT_FOUND");
    }
  );

  it("does not throw from metadata when no primary CMS site exists", async () => {
    getProfileCmsPrimarySiteMock.mockResolvedValueOnce(null);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        user: "punk6529",
        cmsPath: ["index.html"],
      }),
    });

    expect(metadata.title).toBeDefined();
  });

  it("keeps non-CMS profile paths as not-found", async () => {
    await expect(
      ProfileCmsPage({
        params: Promise.resolve({
          user: "punk6529",
          cmsPath: ["collected"],
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows an empty state for published packages missing a route", async () => {
    const page = await ProfileCmsPage({
      params: Promise.resolve({
        user: "punk6529",
        cmsPath: ["missing", "index.html"],
      }),
    });

    render(page);

    expect(screen.getByText("Website page not found")).toBeInTheDocument();
  });
});
