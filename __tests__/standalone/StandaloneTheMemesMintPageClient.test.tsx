import StandaloneTheMemesMintPageClient from "../../standalone/standalone-memes-mint/src/app/StandaloneTheMemesMintPageClient";
import { useNowMinting } from "@/hooks/useNowMinting";
import { act, render, screen } from "@testing-library/react";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";

jest.mock("@/hooks/useNowMinting", () => ({
  useNowMinting: jest.fn(),
}));

jest.mock("@/components/the-memes/TheMemesMint", () => ({
  __esModule: true,
  default: (props: { nft: { id: number }; standalone?: boolean }) => (
    <div data-testid="the-memes-mint">
      nft-{props.nft.id}-{String(props.standalone)}
    </div>
  ),
}));

jest.mock("@/styles/Home.module.css", () => ({ main: "main-class" }));

const mockSetTitle = jest.fn();
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({ setTitle: mockSetTitle }),
}));

describe("StandaloneTheMemesMintPageClient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows a loading state while the latest mint is being fetched", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: undefined,
      isFetched: false,
      isFetching: true,
      isLoading: true,
      error: null,
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /loading/i })).toBeInTheDocument();
  });

  it("follows the selected language across loading, alert and empty states", async () => {
    const state = {
      nft: undefined,
      isLoading: true,
      isFetching: true,
      isFetched: false,
      error: null,
      refetch: jest.fn(),
    };
    const hook = jest.mocked(useNowMinting);
    hook.mockReturnValue(state);
    const view = render(<StandaloneTheMemesMintPageClient />);
    try {
      act(() => setLanguagePreference("de-DE"));
      expect(
        await screen.findByRole("img", { name: "Wird geladen" })
      ).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");

      const loaded = {
        ...state,
        isLoading: false,
        isFetching: false,
        isFetched: true,
      };
      hook.mockReturnValue({ ...loaded, error: new Error("Original 00x7") });
      view.rerender(<StandaloneTheMemesMintPageClient />);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Etwas ist schiefgelaufen"
      );
      expect(screen.getByRole("alert")).toHaveTextContent("Original 00x7");
      expect(screen.getByRole("alert")).toHaveAttribute(
        "aria-live",
        "assertive"
      );

      hook.mockReturnValue(loaded);
      view.rerender(<StandaloneTheMemesMintPageClient />);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: "Keine Mint-Informationen gefunden",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Der aktuelle Mint konnte nicht geladen werden. Versuche es später erneut."
        )
      ).toBeInTheDocument();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("renders the mint page once the latest nft is loaded", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: { id: 123 },
      isFetched: true,
      isFetching: false,
      isLoading: false,
      error: null,
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(screen.getByTestId("the-memes-mint")).toHaveTextContent(
      "nft-123-true"
    );
  });

  it("shows an error state when the latest mint fetch fails", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: undefined,
      isFetched: true,
      isFetching: false,
      isLoading: false,
      error: new Error("boom"),
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("boom")).toBeInTheDocument();
  });

  it("shows an empty state when no mint information is returned", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: undefined,
      isFetched: true,
      isFetching: false,
      isLoading: false,
      error: undefined,
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(screen.getByText("No mint information found")).toBeInTheDocument();
  });

  it("keeps the backup label in the tab title until the mint loads", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: undefined,
      isFetched: false,
      isFetching: true,
      isLoading: true,
      error: null,
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(mockSetTitle).toHaveBeenCalledWith(
      "Backup Mint | The Memes by 6529"
    );
  });

  it("leaves the tab title to the mint once it has loaded", () => {
    (useNowMinting as jest.Mock).mockReturnValue({
      nft: { id: 7 },
      isFetched: true,
      isFetching: false,
      isLoading: false,
      error: null,
    });

    render(<StandaloneTheMemesMintPageClient />);

    expect(mockSetTitle).not.toHaveBeenCalled();
  });
});
