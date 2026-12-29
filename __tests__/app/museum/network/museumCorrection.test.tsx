import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MuseumCorrection } from "@/components/museum/catalogue/MuseumCorrection";

it("copies the public series address and record ID only when requested", async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  try {
    render(
      <MuseumCorrection
        path="/museum/network/series/chromie-squiggle"
        subjectId="series-42"
      />
    );
    fireEvent.click(screen.getByText("Suggest a change"));
    expect(
      screen.getByRole("link", { name: "the Museum Wave" })
    ).toHaveAttribute("href", "/waves/5f207393-5418-4a75-8738-e40edb44a94d");
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Copy outline" }));
    await waitFor(() => expect(screen.getByText("Copied")).toBeVisible());
    expect(writeText).toHaveBeenCalledWith(
      "Page: https://6529.io/museum/network/series/chromie-squiggle\nRecord: series-42\nPassage to correct:\nSuggested change:\nSource and what it shows:"
    );
  } finally {
    if (clipboard) {
      Object.defineProperty(navigator, "clipboard", clipboard);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  }
});
