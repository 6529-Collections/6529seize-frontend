import { Capacitor } from "@capacitor/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { LazyImageMediaModal } from "@/components/drops/view/item/content/media/LazyImageMediaModal";
import { dismissAndroidBackLayer } from "@/services/capacitor/android-back-layers";

let mockRejectViewerLoad = true;

jest.mock("@/components/drops/view/item/content/media/ImageMediaModal", () => {
  if (mockRejectViewerLoad) throw new Error("Viewer chunk unavailable");
  return {
    ImageMediaModal: ({ src }: { src: string }) => (
      <div role="dialog" aria-label="Expanded image preview">
        {src}
      </div>
    ),
  };
});

function MediaPreview({ src, label }: { src: string; label: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <section aria-label="Drop media">
      <button type="button" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <LazyImageMediaModal
          src={src}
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

afterEach(() => {
  jest.restoreAllMocks();
});

it("keeps the original preview usable after dismissal and an import failure", async () => {
  jest.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  jest.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  render(
    <>
      <MediaPreview src="/drop-a.png" label="Open image A" />
      <MediaPreview src="/drop-b.png" label="Open image B" />
      <button type="button">Continue browsing</button>
    </>
  );
  const trigger = screen.getByRole("button", { name: "Open image A" });
  const secondTrigger = screen.getByRole("button", { name: "Open image B" });
  const browseButton = screen.getByRole("button", {
    name: "Continue browsing",
  });
  fireEvent.click(trigger);

  expect(screen.getByRole("status")).toHaveTextContent("Loading image");
  act(() => {
    expect(dismissAndroidBackLayer()).toBe(true);
  });
  expect(screen.queryByRole("status")).toBeNull();

  fireEvent.click(trigger);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Preview unavailable"
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(trigger).toBeVisible();

  act(() => {
    expect(dismissAndroidBackLayer()).toBe(true);
  });
  expect(screen.queryByRole("alert")).toBeNull();

  mockRejectViewerLoad = false;
  fireEvent.click(trigger);
  expect(screen.getByRole("status")).toBeVisible();
  fireEvent.keyDown(globalThis.window, { key: "Escape" });
  expect(screen.queryByRole("status")).toBeNull();

  fireEvent.click(trigger);
  act(() => browseButton.focus());
  expect(screen.queryByRole("status")).toBeNull();
  expect(browseButton).toHaveFocus();
  expect(dismissAndroidBackLayer()).toBe(false);

  fireEvent.click(trigger);
  fireEvent.click(browseButton);
  expect(screen.queryByRole("status")).toBeNull();

  fireEvent.click(trigger);
  fireEvent.pointerDown(secondTrigger);
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.click(secondTrigger);
  expect(screen.getByRole("status")).toBeVisible();
  const dialog = await screen.findByRole("dialog", {
    name: "Expanded image preview",
  });
  expect(dialog).toHaveTextContent("/drop-b.png");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(screen.queryByRole("status")).toBeNull();
});
