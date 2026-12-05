import LazySingleWaveDrop from "@/components/waves/drop/LazySingleWaveDrop";
import { render, screen } from "@testing-library/react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { LEGACY_DM_DELETION_AT } from "@/components/e2ee/legacy/legacyDmRetention";

let mockLegacyDmsClosed = true;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: (enabled = true) => enabled && mockLegacyDmsClosed,
}));
jest.mock("@/components/waves/drop/SingleWaveDrop", () => ({
  SingleWaveDrop: () => <div data-testid="single-drop">view</div>,
}));

const dmDrop = {
  id: "drop-1",
  wave: { id: "dm-wave", is_direct_message: true },
} as ExtendedDrop;
const waveDrop = {
  id: "drop-2",
  wave: { id: "wave-1", is_direct_message: false },
} as ExtendedDrop;

describe("LazySingleWaveDrop once unencrypted DMs are closed", () => {
  beforeEach(() => {
    mockLegacyDmsClosed = true;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("closes a closed DM's drop instead of showing it or its author", () => {
    const onClose = jest.fn();
    const { container } = render(
      <LazySingleWaveDrop drop={dmDrop} onClose={onClose} />
    );

    expect(container).toBeEmptyDOMElement();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close on the first-render default when the device clock is before the date", () => {
    // The hook reports closed until the device clock is read; only the clock
    // itself may close the view.
    jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse(LEGACY_DM_DELETION_AT) - 60_000);
    const onClose = jest.fn();
    const { container } = render(
      <LazySingleWaveDrop drop={dmDrop} onClose={onClose} />
    );

    expect(container).toBeEmptyDOMElement();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("still opens a drop from an ordinary wave", async () => {
    const onClose = jest.fn();
    render(<LazySingleWaveDrop drop={waveDrop} onClose={onClose} />);

    expect(await screen.findByTestId("single-drop")).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens a DM's drop while unencrypted DMs are still open", async () => {
    mockLegacyDmsClosed = false;
    render(<LazySingleWaveDrop drop={dmDrop} onClose={jest.fn()} />);

    expect(await screen.findByTestId("single-drop")).toBeVisible();
  });
});
