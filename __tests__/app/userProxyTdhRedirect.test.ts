import ProxyTdhRedirectPage from "@/app/[user]/proxy-tdh/page";

const redirectMock = jest.fn();

jest.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

describe("/{user}/proxy-tdh", () => {
  beforeEach(() => redirectMock.mockClear());

  it("redirects to the identity's Proxy tab", async () => {
    await ProxyTdhRedirectPage({ params: Promise.resolve({ user: "simo" }) });
    expect(redirectMock).toHaveBeenCalledWith("/simo/proxy");
  });

  it("is a 404 without a user", async () => {
    await expect(ProxyTdhRedirectPage({})).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
