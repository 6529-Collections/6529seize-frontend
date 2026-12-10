import { Capacitor } from "@capacitor/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { LazyImageMediaModal } from "@/components/drops/view/item/content/media/LazyImageMediaModal";
import { dismissAndroidBackLayer } from "@/services/capacitor/android-back-layers";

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

afterEach(() => {
  jest.restoreAllMocks();
});

it("keeps the original preview usable after dismissal and an import failure", async () => {
  jest.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  jest.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  render(<MediaPreview />);
  const trigger = screen.getByRole("button", { name: "Open image preview" });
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
  await act(async () => {
    await import("@/components/drops/view/item/content/media/ImageMediaModal");
  });
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(dismissAndroidBackLayer()).toBe(false);

  fireEvent.click(trigger);
  expect(
    await screen.findByRole("dialog", { name: "Expanded image preview" })
  ).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
});
