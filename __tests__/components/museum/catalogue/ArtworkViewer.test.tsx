import { fireEvent, render, screen } from "@testing-library/react";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import type { VerifiedImageState } from "@/components/museum/catalogue/verifiedImage";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";

const mockRetry = jest.fn();
let mockState: VerifiedImageState = { kind: "pending" };

jest.mock("@/components/museum/catalogue/verifiedImage", () => ({
  useVerifiedImage: () => ({ state: mockState, retry: mockRetry }),
}));

const image: CatalogueImage = {
  key: "seymour",
  altText: "Black-and-white photograph of a soldier on patrol",
  derivatives: [],
  aspectRatio: 0.66,
};

function show(size: "hero" | "card") {
  return render(
    <ArtworkViewer
      image={image}
      caption="David Seymour, Patrolling the border, 1952"
      size={size}
    />
  );
}

beforeEach(() => {
  mockRetry.mockClear();
});

describe("ArtworkViewer", () => {
  it("keeps a quiet frame with the alt text while the image is checked", () => {
    mockState = { kind: "pending" };
    const { container } = show("hero");
    expect(screen.getByRole("img", { name: image.altText })).toBeTruthy();
    expect(container.textContent).toBe("");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says when the image could not be loaded, and tries again", () => {
    mockState = { kind: "unavailable" };
    show("hero");
    expect(screen.getByText("This image could not be loaded.")).toBeTruthy();
    expect(screen.getByRole("img", { name: image.altText })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
  });

  it("says when the bytes do not match the record, with no retry", () => {
    mockState = { kind: "mismatch" };
    show("card");
    expect(
      screen.getByText(
        "This image does not match its record, so it is not shown."
      )
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("shows the verified image with Full screen under it; cards fill their frame", () => {
    mockState = { kind: "verified", url: "blob:seymour", width: 1280 };
    show("hero");
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    const { container } = show("card");
    expect(container.querySelector("img")?.className).toContain(
      "tw-object-cover"
    );
  });
});
