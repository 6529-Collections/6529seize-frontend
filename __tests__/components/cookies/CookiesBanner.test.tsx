import { act, render, screen, fireEvent } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import CookiesBanner from "@/components/cookies/CookiesBanner";
import { useCookieConsent } from "@/components/cookies/CookieConsentContext";
import useIsMobileDevice from "@/hooks/isMobileDevice";

jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
}));
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: jest.fn(),
}));
jest.mock("@/hooks/isMobileDevice");
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    <img alt={props.alt ?? ""} {...props} />
  ),
}));

const { usePathname } = require("next/navigation");
const mockUseCookieConsent = useCookieConsent as jest.MockedFunction<
  typeof useCookieConsent
>;
const mockUseIsMobileDevice = useIsMobileDevice as jest.MockedFunction<
  typeof useIsMobileDevice
>;

describe("CookiesBanner", () => {
  beforeEach(() => {
    usePathname.mockReturnValue("/");
    mockUseCookieConsent.mockReturnValue({
      consent: jest.fn(),
      reject: jest.fn(),
    } as any);
    mockUseIsMobileDevice.mockReturnValue(false as any);
  });

  it("does not render on restricted routes", () => {
    usePathname.mockReturnValue("/restricted");
    const { container } = render(<CookiesBanner />);
    expect(container.firstChild).toBeNull();
  });

  it("updates the banner language without recording a choice", async () => {
    await loadLocaleMessages("fr-FR");
    const { consent, reject } = mockUseCookieConsent();
    render(<CookiesBanner />);
    expect(
      screen.getByText("seize the cookies of consent")
    ).toBeInTheDocument();
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(
        screen.getByText(t("fr-FR", "interface.cookiesBanner"))
      ).toBeInTheDocument();
      expect(consent).not.toHaveBeenCalled();
      expect(reject).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getByRole("button", {
          name: t("fr-FR", "interface.actionRejectNonEssential"),
        })
      );
      expect(reject).toHaveBeenCalledTimes(1);
      expect(consent).not.toHaveBeenCalled();
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("calls consent when Accept clicked", () => {
    const consent = jest.fn();
    mockUseCookieConsent.mockReturnValue({ consent, reject: jest.fn() } as any);
    render(<CookiesBanner />);
    fireEvent.click(screen.getByRole("button", { name: /Accept/i }));
    expect(consent).toHaveBeenCalled();
  });

  it("calls reject when Reject clicked", () => {
    const reject = jest.fn();
    mockUseCookieConsent.mockReturnValue({ consent: jest.fn(), reject } as any);
    render(<CookiesBanner />);
    fireEvent.click(
      screen.getByRole("button", { name: /Reject Non-Essential/i })
    );
    expect(reject).toHaveBeenCalled();
  });

  it("links to cookie policy", () => {
    render(<CookiesBanner />);
    expect(screen.getByRole("link", { name: /Learn more/i })).toHaveAttribute(
      "href",
      "/about/cookie-policy"
    );
  });
});
