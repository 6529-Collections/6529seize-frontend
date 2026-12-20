import { renderHook } from "@testing-library/react";
import { useCollectionReportFocus } from "@/components/gas-royalties/useCollectionReportFocus";
import { GasRoyaltiesCollectionFocus } from "@/types/enums";
import type { MessageLocale } from "@/i18n/locales";

const mockPush = jest.fn();
const mockRouter = { push: mockPush };
const mockSetTitle = jest.fn();
let mockFocus: string | null = null;
jest.mock("next/navigation", () => ({
  usePathname: () => "/meme-gas",
  useRouter: () => mockRouter,
  useSearchParams: () => ({
    get: (name: string) => (name === "focus" ? mockFocus : null),
  }),
}));
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({ setTitle: mockSetTitle }),
}));

describe("useCollectionReportFocus", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocus = null;
  });
  it.each([
    {
      heading: "memeData.heading.gas",
      us: "Meme Gas - The Memes",
      fr: "Gas des Memes – The Memes",
    },
    {
      heading: "memeData.heading.accounting",
      us: "Meme Accounting - The Memes",
      fr: "Comptabilité des Memes – The Memes",
    },
  ] as const)(
    "updates only the title when the locale changes for $heading",
    ({ heading, us, fr }) => {
      mockFocus = GasRoyaltiesCollectionFocus.MEMES;
      const select = jest.fn();
      const { rerender } = renderHook(
        (locale: MessageLocale) =>
          useCollectionReportFocus(locale, heading, select),
        { initialProps: "en-US" as MessageLocale }
      );
      expect(mockSetTitle).toHaveBeenLastCalledWith(us);
      expect(select).toHaveBeenCalledWith("the-memes");
      rerender("fr-FR");
      expect(mockSetTitle).toHaveBeenLastCalledWith(fr);
      expect(select).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
    }
  );
  it("keeps the Meme Lab brand on the report and redirects an invalid collection", () => {
    mockFocus = GasRoyaltiesCollectionFocus.MEMELAB;
    const select = jest.fn();
    const { rerender } = renderHook(() =>
      useCollectionReportFocus("fr-FR", "memeData.heading.gas", select)
    );
    expect(mockSetTitle).toHaveBeenLastCalledWith("Gas des Memes – Meme Lab");
    expect(select).toHaveBeenCalledWith("meme-lab");
    mockFocus = "unknown";
    rerender();
    expect(mockPush).toHaveBeenCalledWith("/meme-gas?focus=the-memes");
    expect(mockSetTitle).toHaveBeenCalledTimes(1);
  });
});
