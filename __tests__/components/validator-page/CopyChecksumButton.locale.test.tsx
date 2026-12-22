import { fireEvent, render, screen } from "@testing-library/react";
import CopyChecksumButton from "@/components/validator-page/CopyChecksumButton";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

it("uses localized fallback actions and copies the exact value", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  try {
    render(<CopyChecksumButton value="0abc" label="SHA-256" />);
    fireEvent.click(screen.getByRole("button", { name: "Copier SHA-256" }));
    expect(writeText).toHaveBeenCalledWith("0abc");
    expect(
      await screen.findByRole("button", { name: "Copié SHA-256" })
    ).toHaveTextContent("Copié");
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});
