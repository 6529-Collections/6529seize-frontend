import { loadLocaleMessages } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import MemeDropTrait from "@/components/memes/drops/MemeDropTrait";

jest.mock("@/components/waves/memes/traits/schema", () => ({
  FIELD_TO_LABEL_MAP: { pointsLoki: "Points" },
}));
jest.mock("@/hooks/isMobileDevice", () => () => false);

describe("MemeDropTrait", () => {
  it("converts boolean values", () => {
    render(<MemeDropTrait label="flag" value="true" />);
    expect(screen.getByText("Yes")).toBeInTheDocument();
  });

  it("formats numeric values", () => {
    render(<MemeDropTrait label="num" value="1234" />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
  });

  it("shows raw text for others", () => {
    render(<MemeDropTrait label="text" value="hello" />);
    expect(screen.getByText("hello")).toBeInTheDocument();
  });
});

it("localizes boolean traits and decimal values without changing text", async () => {
  await loadLocaleMessages("de-DE");
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["de-DE"]);
  try {
    render(
      <>
        <MemeDropTrait label="flag" value="false" />
        <MemeDropTrait label="points" value="1234.56789" />
      </>
    );
    expect(screen.getByText("Nein")).toBeInTheDocument();
    expect(screen.getByText("1.234,56789")).toBeInTheDocument();
  } finally {
    languages.mockRestore();
  }
});
