import {
  ExpandedMediaToolbar,
  InlineMediaActions,
} from "@/components/drops/view/item/content/media/MediaActionToolbar";
import { fireEvent, render, screen } from "@testing-library/react";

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

  it("offers Download media and Share media where downloads save to the phone", () => {
    mockIsCapacitor = true;
    const onDownload = jest.fn();
    const onShare = jest.fn();
    render(
      <>
        <InlineMediaActions
          variant="image"
          onDownload={onDownload}
          onShare={onShare}
          isDownloading={false}
        />
        <ExpandedMediaToolbar
          onDownload={onDownload}
          onShare={onShare}
          onClose={jest.fn()}
          isDownloading={false}
        />
      </>
    );

    expect(
      screen.queryByRole("button", { name: "Save or share media" })
    ).not.toBeInTheDocument();
    const downloads = screen.getAllByRole("button", { name: "Download media" });
    const shares = screen.getAllByRole("button", { name: "Share media" });
    expect(downloads).toHaveLength(2);
    expect(shares).toHaveLength(2);
    fireEvent.click(downloads[0]!);
    fireEvent.click(shares[1]!);
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it("disables Share while a download is in progress", () => {
    mockIsCapacitor = true;
    render(
      <ExpandedMediaToolbar
        onDownload={jest.fn()}
        onShare={jest.fn()}
        onClose={jest.fn()}
        isDownloading
      />
    );

    expect(screen.getByRole("button", { name: "Share media" })).toBeDisabled();
  });
});
