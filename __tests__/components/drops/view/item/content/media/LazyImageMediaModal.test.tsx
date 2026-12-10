import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { LazyImageMediaModal } from "@/components/drops/view/item/content/media/LazyImageMediaModal";

let mockRejectViewerLoad = true;

jest.mock("@/components/drops/view/item/content/media/ImageMediaModal", () => {
  if (mockRejectViewerLoad) throw new Error("Viewer chunk unavailable");
  return {
    ImageMediaModal: () => (
      <div role="dialog" aria-label="Expanded image preview" />
    ),
  };
});

function MediaPreview() {
  const imageRef = useRef<HTMLImageElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <section aria-label="Drop media">
      <button type="button" onClick={() => setOpen(true)}>
        Open image preview
      </button>
      {open && (
        <LazyImageMediaModal
          src="/drop.png"
          imageRef={imageRef}
          isDownloading={false}
          onClose={() => setOpen(false)}
          onDownload={() => undefined}
          onFullscreen={() => undefined}
        />
      )}
    </section>
  );
}

it("reports loading and leaves the original preview usable if the viewer import fails", async () => {
  render(<MediaPreview />);
  const trigger = screen.getByRole("button", { name: "Open image preview" });
  fireEvent.click(trigger);

  expect(screen.getByRole("status")).toHaveTextContent("Loading image");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Preview unavailable"
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(trigger).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Close media" }));
  expect(screen.queryByRole("alert")).toBeNull();
  mockRejectViewerLoad = false;
  fireEvent.click(trigger);
  expect(
    await screen.findByRole("dialog", { name: "Expanded image preview" })
  ).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
});
