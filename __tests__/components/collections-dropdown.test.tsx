import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { fireEvent, render, screen } from "@testing-library/react";
import CollectionsDropdown from "@/components/collections-dropdown/CollectionsDropdown";

const useRouterMock = jest.fn();
const pushMock = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => useRouterMock(),
}));

describe("CollectionsDropdown", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useRouterMock.mockReturnValue({ push: pushMock });
  });

  it("includes the active collection name in the localized title and preserves navigation", () => {
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        <CollectionsDropdown activePage="memes" variant="title" />
      </RouteLanguageContext.Provider>
    );
    const trigger = screen.getByRole("button", {
      name: "Collection : The Memes",
    });
    expect(trigger).toHaveTextContent("The Memes");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("menuitem", { name: "NextGen" }));
    expect(pushMock).toHaveBeenCalledWith("/nextgen");
  });

  it("does not include xTDH in collection options", () => {
    render(<CollectionsDropdown activePage="memes" />);

    fireEvent.click(screen.getByRole("button", { name: "The Memes" }));

    expect(screen.queryByText("xTDH")).not.toBeInTheDocument();
    expect(screen.getByText("ReMemes")).toBeInTheDocument();
  });

  it("navigates to selected collection path", () => {
    render(<CollectionsDropdown activePage="gradient" />);

    fireEvent.click(screen.getByRole("button", { name: "6529 Gradient" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Meme Lab" }));

    expect(pushMock).toHaveBeenCalledWith("/meme-lab");
  });
});
