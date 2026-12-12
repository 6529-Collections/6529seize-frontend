import { getDesktopWallet, isDesktopApp } from "@/helpers/desktop-shell";
import { supportsPqFirstEnrolment } from "@/services/desktop/pqFirstCapability";

jest.mock("@/helpers/desktop-shell", () => ({
  getDesktopWallet: jest.fn(),
  isDesktopApp: jest.fn(),
}));

describe("first enrolment on the desktop", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(isDesktopApp).mockReturnValue(true);
  });

  it("doesn't require the desktop bridge in a browser or on mobile", async () => {
    jest.mocked(isDesktopApp).mockReturnValue(false);
    await expect(supportsPqFirstEnrolment()).resolves.toBe(true);
    expect(getDesktopWallet).not.toHaveBeenCalled();
  });

  it("refuses a desktop without a bridge", async () => {
    jest.mocked(getDesktopWallet).mockReturnValue(null);
    await expect(supportsPqFirstEnrolment()).resolves.toBe(false);
  });

  it("requires the exact advertised version each time", async () => {
    const capabilities = jest
      .fn()
      .mockResolvedValueOnce({ pq_first_enrolment_version: 1 })
      .mockResolvedValueOnce({ version: 1, methods: ["eth_signTypedData_v4"] })
      .mockResolvedValueOnce({ pq_first_enrolment_version: "1" })
      .mockResolvedValueOnce({ pq_first_enrolment_version: 2 })
      .mockRejectedValueOnce(new Error("unavailable"));
    (getDesktopWallet as jest.Mock).mockReturnValue({ capabilities });
    await expect(supportsPqFirstEnrolment()).resolves.toBe(true);
    for (let i = 0; i < 4; i += 1) {
      await expect(supportsPqFirstEnrolment()).resolves.toBe(false);
    }
  });
});
