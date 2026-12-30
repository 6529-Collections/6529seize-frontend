import useIsMobileScreen from "@/hooks/isMobileScreen";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import PdfViewer from "@/components/pdfViewer/PdfViewer";

jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: jest.fn(),
}));

describe("PdfViewer", () => {
  it("renders a link on mobile", () => {
    jest.mocked(useIsMobileScreen).mockReturnValue(true);
    render(<PdfViewer file="/test.pdf" name="Doc" />);
    const link = screen.getByRole("link", {
      name: "Open Doc (opens in a new tab)",
    });
    expect(link).toHaveAttribute("href", "/test.pdf");
  });

  it("allows a language to place the file name before the open action", async () => {
    await loadLocaleMessages("de-DE");
    try {
      act(() => setLanguagePreference("de-DE"));
      jest.mocked(useIsMobileScreen).mockReturnValue(true);
      render(<PdfViewer file="/plan.pdf" name="Plan" />);
      const link = screen.getByRole("link", {
        name: "Plan öffnen (öffnet in neuem Tab)",
      });
      expect(link).toHaveTextContent("Plan öffnen");
      expect(link).toHaveAttribute("href", "/plan.pdf");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveAttribute("lang", "de-DE");
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("renders an iframe on desktop", () => {
    jest.mocked(useIsMobileScreen).mockReturnValue(false);
    render(<PdfViewer file="/test.pdf" name="Doc" />);
    const iframe = screen.getByTitle("Doc");
    expect(iframe).toHaveAttribute("src", "/test.pdf");
  });
});
