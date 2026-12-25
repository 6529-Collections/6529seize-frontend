import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { t } from "@/i18n/messages";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NextGenTokenDownload, {
  NextGenTokenDownloadDropdownItem,
  Resolution,
} from "@/components/nextGen/collections/nextgenToken/NextGenTokenDownload";

// Mock external components
jest.mock("@/components/dotLoader/DotLoader", () => ({
  __esModule: true,
  default: () => <div data-testid="loader" />,
  Spinner: () => <div data-testid="spinner" />,
}));

const mockDownload = jest.fn();
const mockUseDownloader = jest.fn(() => ({
  download: mockDownload,
  isInProgress: false,
}));

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: () => mockUseDownloader(),
}));

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

// Android app versions with the MediaSave plugin save to the phone.
let mockCanSaveToDevice = false;
jest.mock("@/hooks/useNativeSaveToDevice", () => ({
  __esModule: true,
  default: () => ({
    canSaveToDevice: mockCanSaveToDevice,
    saveWithFeedback: jest.fn(),
  }),
}));

const token = {
  id: 7,
  image_url: "https://img.com/png/file.png",
  collection_id: 1,
} as any;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsCapacitor = false;
  mockCanSaveToDevice = false;
});

it("downloads image when dropdown item clicked and image exists", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, headers: { get: () => "1500000" } });
  render(
    <NextGenTokenDownloadDropdownItem
      token={token}
      resolution={Resolution["1K"]}
      download={mockDownload}
    />
  );

  const button = await screen.findByRole("button");
  await waitFor(() => expect(button).not.toBeDisabled());
  expect(button).toHaveTextContent("1K (1.5 MB)");

  await userEvent.click(button);
  expect(mockDownload).toHaveBeenCalledWith(
    "https://img.com/png1k/file.png",
    "7_1K.png"
  );
});

it("formats image sizes and names the thumbnail without translating the file path", async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    headers: { get: () => "1500000" },
  });
  render(
    <RouteLanguageContext.Provider value="fr-FR">
      <NextGenTokenDownload token={token} resolution={Resolution.Thumbnail} />
    </RouteLanguageContext.Provider>
  );
  const label = t("fr-FR", "nextgenGallery.displayOptions.thumbnail");
  const download = await screen.findByRole("button", {
    name: t("fr-FR", "nextgen.token.downloadResolution", { resolution: label }),
  });
  expect(screen.getByText(/1,5\s*Mo/)).toHaveTextContent(label);
  await userEvent.click(download);
  expect(mockDownload).toHaveBeenCalledWith(
    "https://img.com/thumbnail/file.png",
    "7_THUMBNAIL.png"
  );
});

it("shows coming soon and disables when image missing", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
  render(
    <NextGenTokenDownloadDropdownItem
      token={token}
      resolution={Resolution["1K"]}
      download={mockDownload}
    />
  );

  const button = await screen.findByRole("button");
  expect(button).toHaveTextContent("1K Loading…");
  expect(button).toBeDisabled();
  await waitFor(() => expect(button).toHaveTextContent("1K Coming Soon"));
  await userEvent.click(button);
  expect(mockDownload).not.toHaveBeenCalled();
});

it("opens link and downloads via button in main component", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, headers: { get: () => "2000000" } });
  const open = jest.fn();
  const origOpen = window.open;
  // @ts-ignore
  window.open = open;

  const { container } = render(
    <NextGenTokenDownload token={token} resolution={Resolution["4K"]} />
  );

  await waitFor(() =>
    expect(screen.queryByTestId("loader")).not.toBeInTheDocument()
  );

  const icon = container.querySelector(
    `[data-tooltip-id="external-link-${token.id}-${Resolution["4K"]}"]`
  );

  await userEvent.click(icon!);
  expect(open).toHaveBeenCalledWith(
    "https://img.com/png4k/file.png",
    "_blank",
    "noopener,noreferrer"
  );

  const download = container.querySelector(
    `[data-tooltip-id="download-${token.id}-${Resolution["4K"]}"]`
  );
  await userEvent.click(download!);
  expect(mockDownload).toHaveBeenCalledWith(
    "https://img.com/png4k/file.png",
    "7_4K.png"
  );

  window.open = origOpen;
});

it.each([
  { isCapacitor: false, name: "Download 4K image" },
  // The phone apps hand the image to the share panel.
  { isCapacitor: true, name: "Save or share 4K image" },
])(
  "names the resolution button for its platform (native=$isCapacitor)",
  async ({ isCapacitor, name }) => {
    mockIsCapacitor = isCapacitor;
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, headers: { get: () => "2000000" } });

    render(
      <NextGenTokenDownload token={token} resolution={Resolution["4K"]} />
    );

    expect(await screen.findByRole("button", { name })).toBeInTheDocument();
  }
);

it("offers Download and Share for a resolution in apps that save to the phone", async () => {
  mockIsCapacitor = true;
  mockCanSaveToDevice = true;
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, headers: { get: () => "2000000" } });

  render(<NextGenTokenDownload token={token} resolution={Resolution["4K"]} />);

  expect(
    await screen.findByRole("button", { name: "Download 4K image" })
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Share 4K image" })
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save or share 4K image" })
  ).not.toBeInTheDocument();
});
