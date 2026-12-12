jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/components/user/layout/UserPageDropModal", () => () => null);
import { render, screen } from "@testing-library/react";
import React from "react";

// Mocks for helpers used by the factory
jest.mock("@/helpers/server.app.helpers", () => ({
  getAppCommonHeaders: jest.fn(async () => ({ "x-test": "1" })),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/helpers/server.helpers", () => ({
  getUserProfile: jest.fn(async ({ user }: { user: string }) => ({
    handle: user,
    walletAddress: "0xabc",
    tdh: 0,
    rep: 0,
    level: 0,
  })),
  userPageNeedsRedirect: jest.fn(() => null),
}));

jest.mock("@/components/providers/metadata", () => ({
  getAppMetadata: jest.fn((v: any) => v),
  getLargeSocialCardMetadata: jest.fn((v: any) => v),
}));

// Use the real helpers impl for metadata but we'll spy on the call
import * as Helpers from "@/helpers/Helpers";

jest.mock("@/components/user/layout/UserPageTabTransition", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="tab-transition">{children}</div>
  ),
}));

// Mock redirect from next/navigation so we can assert it
const redirectMock = jest.fn();
const notFoundMock = jest.fn();
jest.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
  notFound: () => notFoundMock(),
}));

// Import after mocks
import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import { getAppMetadata } from "@/components/providers/metadata";
import {
  getUserProfile,
  userPageNeedsRedirect,
} from "@/helpers/server.helpers";

// Dummy tabs for index and proxy
function DummyHomeTab({ profile }: { readonly profile: any }) {
  return <div data-testid="home">HOME:{profile.handle}</div>;
}
function DummyProxyTab({ profile }: { readonly profile: any }) {
  return <div data-testid="proxy">PROXY:{profile.handle}</div>;
}

const buildHomeFactory = () =>
  createUserTabPage({
    subroute: null as any,
    Tab: DummyHomeTab,
  });
const buildProxyFactory = () =>
  createUserTabPage({
    subroute: "proxy",
    Tab: DummyProxyTab,
  });

describe("user index page via createUserTabPage", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    notFoundMock.mockClear();
    (getUserProfile as jest.Mock).mockClear();
    (userPageNeedsRedirect as jest.Mock).mockReturnValue(null);
  });

  it("renders tab when no redirect needed", async () => {
    const { Page } = buildHomeFactory();
    const element = await Page({
      params: Promise.resolve({ user: "Alice" }),
      searchParams: Promise.resolve({}),
    } as any);
    render(element);
    expect(await screen.findByTestId("home")).toHaveTextContent("HOME:alice");
  });

  it("redirects when needed", async () => {
    (userPageNeedsRedirect as jest.Mock).mockReturnValue({
      redirect: { destination: "/bob" },
    });
    const { Page } = buildHomeFactory();
    await Page({
      params: Promise.resolve({ user: "Carol" }),
      searchParams: Promise.resolve({}),
    } as any);
    expect(redirectMock).toHaveBeenCalledWith("/bob");
  });

  it("generateMetadata works for index", async () => {
    const spy = jest.spyOn(Helpers, "getMetadataForUserPage");
    const { generateMetadata } = buildHomeFactory();
    await generateMetadata({
      params: Promise.resolve({ user: "dave" }),
      searchParams: Promise.resolve({}),
    } as any);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ handle: "dave" }),
      null,
      null,
      { sitePicture: true }
    );
    expect(getAppMetadata).toHaveBeenCalled();
  });

  it("calls notFound early for probe-like user slugs in Page", async () => {
    const { Page } = buildHomeFactory();

    await Page({
      params: Promise.resolve({ user: "vt-test-non-existent.html" }),
      searchParams: Promise.resolve({}),
    } as any);

    expect(notFoundMock).toHaveBeenCalled();
    expect(getUserProfile).not.toHaveBeenCalled();
  });

  it("calls notFound early for probe-like user slugs in generateMetadata", async () => {
    const { generateMetadata } = buildHomeFactory();

    await generateMetadata({
      params: Promise.resolve({ user: "vt-test-non-existent.html" }),
    } as any);

    expect(notFoundMock).toHaveBeenCalled();
    expect(getUserProfile).not.toHaveBeenCalled();
  });
});

describe("proxy page via createUserTabPage", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    notFoundMock.mockClear();
    (getUserProfile as jest.Mock).mockClear();
    (userPageNeedsRedirect as jest.Mock).mockReturnValue(null);
  });

  it("renders proxy tab when no redirect needed", async () => {
    const { Page } = buildProxyFactory();
    const element = await Page({
      params: Promise.resolve({ user: "Alice" }),
      searchParams: Promise.resolve({ foo: "bar" }),
    } as any);
    render(element);
    expect(await screen.findByTestId("proxy")).toHaveTextContent("PROXY:alice");
  });

  it("redirects when needed", async () => {
    (userPageNeedsRedirect as jest.Mock).mockReturnValue({
      redirect: { destination: "/bob/proxy" },
    });
    const { Page } = buildProxyFactory();
    await Page({
      params: Promise.resolve({ user: "Carol" }),
      searchParams: Promise.resolve({}),
    } as any);
    expect(redirectMock).toHaveBeenCalledWith("/bob/proxy");
  });

  it("generateMetadata works for proxy", async () => {
    const spy = jest.spyOn(Helpers, "getMetadataForUserPage");
    const { generateMetadata } = buildProxyFactory();
    await generateMetadata({
      params: Promise.resolve({ user: "dave" }),
      searchParams: Promise.resolve({}),
    } as any);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ handle: "dave" }),
      "proxy",
      null,
      { sitePicture: true }
    );
    expect(getAppMetadata).toHaveBeenCalled();
  });
});
