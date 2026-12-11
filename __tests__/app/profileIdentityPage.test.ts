import IdentityRedirectPage from "@/app/[user]/identity/page";
import { permanentRedirect } from "next/navigation";

jest.mock("next/navigation", () => ({
  permanentRedirect: jest.fn(),
}));

describe("profile Identity redirect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ["a handle", "alice", "/alice"],
    [
      "a wallet",
      "0x0000000000000000000000000000000000006529",
      "/0x0000000000000000000000000000000000006529",
    ],
    ["an ENS name", "alice.eth", "/alice.eth"],
  ])("keeps %s as it is", async (_, user, expected) => {
    await IdentityRedirectPage({ params: Promise.resolve({ user }) });

    expect(permanentRedirect).toHaveBeenCalledWith(expected);
  });

  it("keeps the query string", async () => {
    await IdentityRedirectPage({
      params: Promise.resolve({ user: "alice" }),
      searchParams: Promise.resolve({ tab: "rep", page: ["1", "2"] }),
    });

    expect(permanentRedirect).toHaveBeenCalledWith(
      "/alice?tab=rep&page=1&page=2"
    );
  });

  it.each([
    ["a slash", "/example.com", "/%2Fexample.com?tab=rep"],
    ["a backslash", "\\example.com", "/%5Cexample.com?tab=rep"],
  ])(
    "stays on the site when the decoded segment starts with %s",
    async (_, user, expected) => {
      await IdentityRedirectPage({
        params: Promise.resolve({ user }),
        searchParams: Promise.resolve({ tab: "rep" }),
      });

      expect(permanentRedirect).toHaveBeenCalledWith(expected);
      const [[target]] = jest.mocked(permanentRedirect).mock.calls as [
        [string],
      ];
      expect(new URL(target, "https://6529.io").origin).toBe("https://6529.io");
    }
  );
});
