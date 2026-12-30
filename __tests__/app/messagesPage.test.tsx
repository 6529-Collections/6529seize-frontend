import MessagesPage from "@/app/messages/page";
import { redirect } from "next/navigation";

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
}));

jest.mock("@/app/messages/page.client", () => ({
  __esModule: true,
  default: () => <div data-testid="messages-page-client" />,
}));

describe("Messages page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(["dm-wave-123", `0x${"a".repeat(64)}`])(
    "redirects ?wave=%s to the wave path before rendering the inbox",
    async (wave) => {
      jest.mocked(redirect).mockImplementation(() => {
        throw new Error("NEXT_REDIRECT");
      });

      await expect(
        MessagesPage({
          searchParams: Promise.resolve({
            wave,
            drop: "drop-1",
            divider: "7",
          }),
        })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(redirect).toHaveBeenCalledWith(
        `/messages/${wave}?drop=drop-1&divider=7`
      );
    }
  );

  it("renders messages page when no legacy wave query exists", async () => {
    const result = await MessagesPage({
      searchParams: Promise.resolve({ drop: "drop-1" }),
    });

    expect(redirect).not.toHaveBeenCalled();
    expect(result).toBeTruthy();
  });
});
