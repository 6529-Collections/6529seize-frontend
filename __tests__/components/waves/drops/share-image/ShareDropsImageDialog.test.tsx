import { dismissAndroidBackLayer } from "@/services/capacitor/android-back-layers";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ShareDropsImageDialog from "@/components/waves/drops/share-image/ShareDropsImageDialog";
import {
  saveFetchedBlobToDeviceInNativeApp,
  shareFetchedBlobInNativeApp,
} from "@/helpers/capacitorBlobDownload.helpers";
import { DropSize, type ExtendedDrop } from "@/helpers/waves/drop.helpers";

const mockRenderedPng = new Blob(["png"], { type: "image/png" });

jest.mock("@/contexts/EmojiContext", () => ({
  useEmoji: () => ({
    emojiMap: [],
    findNativeEmoji: (id: string) =>
      id === "fire" ? { skins: [{ native: "🔥" }] } : null,
    loadEmojiData: () => Promise.resolve(),
  }),
}));
let mockIsCapacitor = false;
jest.mock("@capacitor/core", () => ({
  ...jest.requireActual("@capacitor/core"),
  Capacitor: {
    isNativePlatform: () => mockIsCapacitor,
    getPlatform: () => (mockIsCapacitor ? "android" : "web"),
  },
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));
jest.mock("@/helpers/capacitorBlobDownload.helpers", () => ({
  shareFetchedBlobInNativeApp: jest.fn(() => Promise.resolve()),
  saveFetchedBlobToDeviceInNativeApp: jest.fn(() =>
    Promise.resolve({
      uri: "content://media/external/images/media/1",
      collection: "images",
    })
  ),
}));
// Android app versions with the MediaSave plugin save to the phone.
let mockCanSaveToDevice = false;
jest.mock("@/helpers/native-media-save.helpers", () => ({
  canSaveToDeviceInNativeApp: () => mockCanSaveToDevice,
  isSaveToDeviceDenied: () => false,
}));
jest.mock("html-to-image", () => ({
  toBlob: jest.fn(() => Promise.resolve(mockRenderedPng)),
}));
jest.mock("@/hooks/useBodyScrollLock", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("@/lib/display-time-zone/displayTimeZone", () => ({
  ...jest.requireActual("@/lib/display-time-zone/displayTimeZone"),
  getDeviceTimeZone: () => "America/New_York",
}));

const FIRST = Date.parse("2026-11-09T17:04:00Z");
const makeDrop = (serialNo: number, minutes: number, text: string) =>
  ({
    id: `drop-${serialNo}`,
    serial_no: serialNo,
    type: DropSize.FULL,
    stableKey: `drop-${serialNo}`,
    stableHash: `drop-${serialNo}`,
    created_at: FIRST + minutes * 60_000,
    author: { handle: `author${serialNo}`, level: 27, pfp: null },
    parts: [{ content: text, media: [], quoted_drop: null }],
    reactions:
      serialNo === 1 ? [{ reaction: ":fire:", profiles: [{}, {}, {}] }] : [],
    mentioned_users: [],
    mentioned_groups: [],
    mentioned_waves: [],
    referenced_nfts: [],
    nft_links: [],
  }) as unknown as ExtendedDrop;

const DROPS = [
  makeDrop(1, 0, "Works for me."),
  makeDrop(2, 11, "Recording is fine."),
];
const PUBLIC_WAVE = {
  id: "wave-1",
  name: "Generative Art Salon",
  picture: null,
  visibility: { scope: { group: null } },
  chat: { scope: { group: null } },
} as never;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(
    this: HTMLDialogElement
  ) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function close(
    this: HTMLDialogElement
  ) {
    this.removeAttribute("open");
  };
});

function renderDialog(wave = PUBLIC_WAVE) {
  return render(
    <ShareDropsImageDialog
      wave={wave}
      drops={DROPS}
      onBack={jest.fn()}
      onClose={jest.fn()}
    />
  );
}

describe("ShareDropsImageDialog", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
    mockCanSaveToDevice = false;
  });

  it("uses Android Back to return to selection and Close to abandon it", async () => {
    const user = userEvent.setup();
    mockIsCapacitor = true;
    const onBack = jest.fn();
    const onClose = jest.fn();
    const { unmount } = render(
      <ShareDropsImageDialog
        wave={PUBLIC_WAVE}
        drops={DROPS}
        onBack={onBack}
        onClose={onClose}
      />
    );

    expect(dismissAndroidBackLayer()).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent(
      screen.getByRole("dialog"),
      new Event("cancel", { cancelable: true })
    );
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onBack).toHaveBeenCalledTimes(1);

    unmount();
    expect(dismissAndroidBackLayer()).toBe(false);
  });

  it("defaults to UTC times and names the zone in the image", () => {
    renderDialog();

    expect(screen.getByRole("radio", { name: /^UTC/ })).toBeChecked();
    expect(screen.getByText("Nov 9, 2026 · UTC")).toBeInTheDocument();
    expect(screen.getByText("· 05:04 PM UTC")).toBeInTheDocument();
    expect(screen.getByText("· 05:15 PM UTC")).toBeInTheDocument();
    expect(screen.getByText("🔥")).toBeInTheDocument();
    expect(
      screen.getByText("Made on your device. Nothing is uploaded.")
    ).toBeInTheDocument();
  });

  it("switches to time since the first post or hides times", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(
      screen.getByRole("radio", { name: /Time since first post/ })
    );
    expect(screen.getByText("· +0 min")).toBeInTheDocument();
    expect(screen.getByText("· +11 min")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Hide times/ }));
    expect(screen.queryByText(/· \+/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Nov 9, 2026 · UTC · times hidden")
    ).toBeInTheDocument();
  });

  it("warns when the image would show the device's own zone", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("radio", { name: /Another time zone/ }));
    expect(screen.getByLabelText("Time zone")).toHaveValue("America/New_York");
    expect(screen.getByText(/This is your local time/)).toBeInTheDocument();
    expect(screen.getByText("· 12:04 PM EST")).toBeInTheDocument();
  });

  it("copies text with the same times as the image", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Copy text" }));

    expect(writeText).toHaveBeenCalledWith(
      [
        "Generative Art Salon · Nov 9, 2026 · UTC",
        "",
        "author1 · 05:04 PM UTC",
        "Works for me.",
        "",
        "author2 · 05:15 PM UTC",
        "Recording is fine.",
      ].join("\n")
    );
    expect(screen.getByRole("status")).toHaveTextContent("Text copied");
  });

  it("reminds about private conversations", () => {
    renderDialog({
      ...(PUBLIC_WAVE as object),
      visibility: { scope: { group: { id: "group-1" } } },
    } as never);
    expect(
      screen.getByText(/These posts are from a private conversation/)
    ).toBeInTheDocument();
  });

  it("keeps both image actions on the web", () => {
    const shareDescriptor = Object.getOwnPropertyDescriptor(navigator, "share");
    const canShareDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "canShare"
    );
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: jest.fn(),
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    try {
      renderDialog();

      expect(
        screen.getByRole("button", { name: "Download image" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Share…" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Save or share" })
      ).not.toBeInTheDocument();
    } finally {
      for (const [key, descriptor] of [
        ["share", shareDescriptor],
        ["canShare", canShareDescriptor],
      ] as const) {
        if (descriptor) {
          Object.defineProperty(navigator, key, descriptor);
        } else {
          Reflect.deleteProperty(navigator, key);
        }
      }
    }
  });

  it("offers one Save or share action in the phone apps, which runs the share", async () => {
    mockIsCapacitor = true;
    const user = userEvent.setup();
    renderDialog();

    const footer = screen.getByRole("button", { name: "Copy text" })
      .parentElement as HTMLElement;
    const imageActions = within(footer)
      .getAllByRole("button")
      .filter((button) => button.textContent !== "Copy text");
    expect(imageActions).toHaveLength(1);
    expect(imageActions[0]).toHaveAccessibleName("Save or share");
    expect(
      screen.queryByRole("button", { name: "Download image" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Share…" })
    ).not.toBeInTheDocument();

    await user.click(imageActions[0]!);

    await waitFor(() =>
      expect(shareFetchedBlobInNativeApp).toHaveBeenCalledWith(
        mockRenderedPng,
        expect.stringMatching(/\.png$/),
        { dialogTitle: "Share…" }
      )
    );
    expect(screen.getByRole("status")).toHaveTextContent("Image shared");
  });

  it("offers Download image and Share in apps that save to the phone", async () => {
    mockIsCapacitor = true;
    mockCanSaveToDevice = true;
    jest.mocked(shareFetchedBlobInNativeApp).mockClear();
    jest.mocked(saveFetchedBlobToDeviceInNativeApp).mockClear();
    const user = userEvent.setup();
    renderDialog();

    expect(
      screen.queryByRole("button", { name: "Save or share" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share…" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download image" }));

    await waitFor(() =>
      expect(saveFetchedBlobToDeviceInNativeApp).toHaveBeenCalledWith(
        mockRenderedPng,
        expect.stringMatching(/\.png$/)
      )
    );
    expect(shareFetchedBlobInNativeApp).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Saved to your gallery."
      )
    );
  });

  it("shows a failed save to the phone in the error colour", async () => {
    mockIsCapacitor = true;
    mockCanSaveToDevice = true;
    jest
      .mocked(saveFetchedBlobToDeviceInNativeApp)
      .mockRejectedValueOnce(new Error("IO"));
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Download image" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Couldn’t save to your phone. Try again, or use Share."
      )
    );
    expect(screen.getByRole("status")).toHaveClass("tw-text-error");
  });
});
