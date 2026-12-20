import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import CollectionCardMetadataBadge from "@/components/collection-page/CollectionCardMetadataBadge";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

jest.mock("react-tooltip", () => ({
  Tooltip: ({ isOpen }: { readonly isOpen: boolean }) =>
    isOpen ? <div role="tooltip" /> : null,
}));

describe("MediaTypeBadge", () => {
  it("names the format icon and keeps its tooltip available to the keyboard", async () => {
    const user = userEvent.setup();
    render(<MediaTypeBadge mimeType="video/mp4" dropId="submission" />);
    const badge = screen.getByRole("img", { name: "Vidéo – MP4" });
    expect(badge).toHaveAttribute("data-tooltip-content", "Vidéo – MP4");
    await user.tab();
    expect(badge).toHaveFocus();
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(badge).toHaveFocus();
  });

  it("keeps the icon named without a tooltip inside a whole-card link", () => {
    render(
      <MediaTypeBadge mimeType={undefined} dropId="art" showTooltip={false} />
    );
    const badge = screen.getByRole("img", { name: "Inconnu" });
    expect(badge).not.toHaveAttribute("tabindex");
    expect(badge).not.toHaveAttribute("data-tooltip-id");
  });

  it("only exposes the visible format text when the icon is redundant", () => {
    const { container } = render(
      <MediaTypeBadge mimeType="video/mp4" dropId="submission" showLabel />
    );
    expect(screen.getByText("Vidéo – MP4")).toBeVisible();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(container.querySelector("[aria-label]")).toBeNull();
    expect(container.querySelector("[tabindex]")).toBeNull();
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("preserves the token identifier in the name and text of the metadata group", () => {
    render(
      <CollectionCardMetadataBadge tokenId="0012" mediaMimeType="video/mp4" />
    );
    const metadata = screen.getByRole("group", { name: "Jeton #0012" });
    expect(metadata).toHaveTextContent("#0012");
    expect(metadata).toContainElement(
      screen.getByRole("img", { name: "Vidéo – MP4" })
    );
  });
});
