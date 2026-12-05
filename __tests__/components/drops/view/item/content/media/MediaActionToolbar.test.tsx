import {
  ExpandedMediaToolbar,
  InlineMediaActions,
} from "@/components/drops/view/item/content/media/MediaActionToolbar";
import { render, screen } from "@testing-library/react";

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

describe("media download labels", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
  });

  it("keeps the download labels on the web", () => {
    render(
      <>
        <InlineMediaActions
          variant="image"
          onDownload={jest.fn()}
          isDownloading={false}
        />
        <InlineMediaActions
          variant="image"
          onDownload={jest.fn()}
          isDownloading={false}
          labels={{ download: "Download artwork" }}
        />
      </>
    );

    expect(
      screen.getByRole("button", { name: "Download media" })
    ).toHaveAttribute("title", "Download media");
    expect(
      screen.getByRole("button", { name: "Download artwork" })
    ).toHaveAttribute("title", "Download artwork");
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    render(
      <>
        <InlineMediaActions
          variant="image"
          onDownload={jest.fn()}
          isDownloading={false}
          labels={{ download: "Download artwork" }}
        />
        <ExpandedMediaToolbar
          onDownload={jest.fn()}
          onClose={jest.fn()}
          isDownloading={false}
        />
      </>
    );

    const buttons = screen.getAllByRole("button", {
      name: "Save or share media",
    });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toHaveAttribute("title", "Save or share media");
    }
    expect(
      screen.queryByRole("button", { name: /download/i })
    ).not.toBeInTheDocument();
  });

  it("keeps the in-progress label while the file is prepared", () => {
    mockIsCapacitor = true;
    render(
      <ExpandedMediaToolbar
        onDownload={jest.fn()}
        onClose={jest.fn()}
        isDownloading
      />
    );

    expect(
      screen.getByRole("button", { name: "Downloading media" })
    ).toBeDisabled();
  });
});
