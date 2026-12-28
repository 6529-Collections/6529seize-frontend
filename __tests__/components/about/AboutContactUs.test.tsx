import { render, screen } from "@testing-library/react";
import AboutContactUs from "@/components/about/AboutContactUs";

describe("AboutContactUs", () => {
  it("shows contact header", () => {
    render(<AboutContactUs />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Contact Us" })
    ).toBeInTheDocument();
  });

  it("contains twitter link", () => {
    render(<AboutContactUs />);
    const link = screen.getByRole("link", {
      name: "https://x.com/6529collections",
    });
    expect(link).toHaveAttribute("href", "https://x.com/6529collections");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("provides support email", () => {
    render(<AboutContactUs />);
    const email = screen.getByRole("link", { name: /support@6529.io/i });
    expect(email).toHaveAttribute("href", "mailto:support@6529.io");
  });

  it("displays postal address", () => {
    render(<AboutContactUs />);
    const address = screen.getByText(/6529 Collection LLC/);
    expect(address).toBeInTheDocument();
    expect(address).toHaveAttribute("lang", "en-US");
    expect(screen.getByText(/Wilmington, DE/)).toBeInTheDocument();
  });
});
