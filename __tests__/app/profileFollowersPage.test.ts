import FollowersPage from "@/app/[user]/followers/page";
import { notFound, redirect } from "next/navigation";

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: jest.fn(),
}));

describe("profile Followers redirect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns not found without a user", async () => {
    await expect(FollowersPage({})).rejects.toThrow("NEXT_NOT_FOUND");

    expect(redirect).not.toHaveBeenCalled();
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
    await FollowersPage({ params: Promise.resolve({ user }) });

    expect(notFound).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(expected);
  });

  it.each([
    ["a slash", "/example.com", "/%2Fexample.com"],
    ["a backslash", "\\example.com", "/%5Cexample.com"],
  ])(
    "stays on the site when the decoded segment starts with %s",
    async (_, user, expected) => {
      await FollowersPage({ params: Promise.resolve({ user }) });

      expect(redirect).toHaveBeenCalledWith(expected);
      const [[target]] = jest.mocked(redirect).mock.calls as [[string]];
      expect(new URL(target, "https://6529.io").origin).toBe("https://6529.io");
    }
  );
});
