import GroupsPage from "@/app/[user]/groups/page";
import { notFound, redirect } from "next/navigation";

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: jest.fn(),
}));

describe("profile Groups redirect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns not found for the removed Network Groups route", async () => {
    await expect(
      GroupsPage({ params: Promise.resolve({ user: "network" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFound).toHaveBeenCalledTimes(1);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("preserves the profile Groups redirect", async () => {
    await GroupsPage({ params: Promise.resolve({ user: "alice" }) });

    expect(notFound).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/alice");
  });

  it.each([
    ["a slash", "/example.com", "/%2Fexample.com"],
    ["a backslash", "\\example.com", "/%5Cexample.com"],
  ])(
    "stays on the site when the decoded segment starts with %s",
    async (_, user, expected) => {
      await GroupsPage({ params: Promise.resolve({ user }) });

      expect(redirect).toHaveBeenCalledWith(expected);
      const [[target]] = jest.mocked(redirect).mock.calls as [[string]];
      expect(new URL(target, "https://6529.io").origin).toBe("https://6529.io");
    }
  );
});
