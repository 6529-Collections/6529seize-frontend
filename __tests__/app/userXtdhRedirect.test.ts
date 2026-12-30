import XtdhTabRedirectPage from "@/app/[user]/xtdh/page";

const redirectMock = jest.fn();

jest.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

describe("/{user}/xtdh", () => {
  beforeEach(() => redirectMock.mockClear());

  it("redirects to the identity page", async () => {
    await XtdhTabRedirectPage({ params: Promise.resolve({ user: "simo" }) });
    expect(redirectMock).toHaveBeenCalledWith("/simo");
  });

  it("keeps a wallet or an ENS name as it is", async () => {
    const wallet = `0x${"ab".repeat(20)}`;
    await XtdhTabRedirectPage({ params: Promise.resolve({ user: wallet }) });
    await XtdhTabRedirectPage({
      params: Promise.resolve({ user: "simo.eth" }),
    });
    expect(redirectMock.mock.calls).toEqual([[`/${wallet}`], ["/simo.eth"]]);
  });

  it("stays on the site when the decoded segment starts with a slash", async () => {
    // "/%2Fexample.com/xtdh" arrives as user "/example.com".
    await XtdhTabRedirectPage({
      params: Promise.resolve({ user: "/example.com" }),
    });
    expect(redirectMock).toHaveBeenCalledWith("/%2Fexample.com");
    const [[target]] = redirectMock.mock.calls as [[string]];
    expect(target.startsWith("//")).toBe(false);
    expect(new URL(target, "https://6529.io").origin).toBe("https://6529.io");
  });

  it("stays on the site when the decoded segment starts with a backslash", async () => {
    // "/%5Cexample.com/xtdh" arrives as user "\example.com", and browsers
    // read "/\" as "//".
    await XtdhTabRedirectPage({
      params: Promise.resolve({ user: "\\example.com" }),
    });
    expect(redirectMock).toHaveBeenCalledWith("/%5Cexample.com");
    const [[target]] = redirectMock.mock.calls as [[string]];
    expect(new URL(target, "https://6529.io").origin).toBe("https://6529.io");
  });

  it("is a 404 without a user", async () => {
    await expect(XtdhTabRedirectPage({})).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
