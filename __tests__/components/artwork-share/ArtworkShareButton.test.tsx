import { render, screen, fireEvent } from "@testing-library/react";
import { t } from "@/i18n/messages";
import ArtworkShareButton from "@/components/artwork-share/ArtworkShareButton";

const mockQuery: { current: URLSearchParams | null } = {
  current: new URLSearchParams(),
};

jest.mock("next/navigation", () => ({
  useSearchParams: () => mockQuery.current,
}));
afterEach(() => {
  jest.restoreAllMocks();
});
jest.mock("@/components/artwork-share/ArtworkShareDialog", () => ({
  __esModule: true,
  default: ({ locale }: { locale: string }) => (
    <div role="dialog" lang={locale} />
  ),
}));

const artwork = {
  kind: "memes" as const,
  tokenId: 1,
  title: "Synthetic Meme",
  collection: "6529 Memes",
};

it.each([
  { query: "", expectedLang: "ja-JP" },
  { query: "?locale=en-US", expectedLang: "en-US" },
  { query: "?locale=FR-fr", expectedLang: "fr-FR" },
  { query: "?locale=pt-BR", expectedLang: "ja-JP" },
  { query: null, expectedLang: "ja-JP" },
] as const)(
  "uses $expectedLang for trigger and dialog with query $query",
  ({ query, expectedLang }) => {
    const title = t(expectedLang, "artworkShare.title");
    jest
      .spyOn(globalThis.navigator, "languages", "get")
      .mockReturnValue(["ja-JP"]);
    mockQuery.current = query === null ? null : new URLSearchParams(query);
    render(<ArtworkShareButton artwork={artwork} />);
    const button = screen.getByRole("button", { name: title });
    expect(button).toHaveAttribute("title", title);
    expect(button).toHaveAttribute("lang", expectedLang);
    fireEvent.click(button);
    expect(screen.getByRole("dialog")).toHaveAttribute("lang", expectedLang);
  }
);
