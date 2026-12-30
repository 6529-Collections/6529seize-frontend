import useDeviceInfo from "@/hooks/useDeviceInfo";
import DropAttachmentDisplay from "@/components/drops/view/item/content/attachments/DropAttachmentDisplay";
import { ApiAttachmentSafetyScanner } from "@/generated/models/ApiAttachmentSafetyScanner";
import { ApiAttachmentSafetyStatus } from "@/generated/models/ApiAttachmentSafetyStatus";
import { ApiAttachmentSafetyValidation } from "@/generated/models/ApiAttachmentSafetyValidation";
import { getLanguagePreference } from "@/i18n/locales";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("@/components/ipfs/IPFSContext", () => ({
  resolveIpfsUrlSync: (url: string) =>
    url.startsWith("ipfs://")
      ? `https://media.6529.io/ipfs/${url.slice(7)}`
      : url,
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    isAppleMobile: false,
    hasTouchScreen: false,
    isApp: false,
    isMobileDevice: false,
  })),
}));
let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));
// Android app versions with the MediaSave plugin save to the phone.
let mockCanSaveToDevice = false;
const mockSaveWithFeedback = jest.fn(async (save: () => Promise<unknown>) => {
  await save();
  return true;
});
jest.mock("@/hooks/useNativeSaveToDevice", () => ({
  __esModule: true,
  default: () => ({
    canSaveToDevice: mockCanSaveToDevice,
    saveWithFeedback: (save: () => Promise<unknown>) =>
      mockSaveWithFeedback(save),
  }),
}));
const mockShare = jest.fn();
const mockSave = jest.fn();
jest.mock("@/helpers/capacitorBlobDownload.helpers", () => ({
  shareFetchedBlobInNativeApp: (...args: unknown[]) => mockShare(...args),
  saveFetchedBlobToDeviceInNativeApp: (...args: unknown[]) => mockSave(...args),
}));
jest.mock(
  "@/components/drops/view/item/content/attachments/PdfAttachmentPreview",
  () => ({
    __esModule: true,
    default: ({ url }: { url: string }) => (
      <div data-testid="ios-pdf-reader">{url}</div>
    ),
  })
);

const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard"
);
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const hadCreateObjectURL = "createObjectURL" in URL;
const hadRevokeObjectURL = "revokeObjectURL" in URL;

describe("DropAttachmentDisplay", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
    mockCanSaveToDevice = false;
    mockShare.mockReset();
    mockSave.mockReset();
    mockSaveWithFeedback.mockClear();
    jest.mocked(useDeviceInfo).mockReturnValue({
      isAppleMobile: false,
      hasTouchScreen: false,
      isApp: false,
      isMobileDevice: false,
    });
  });

  it("uses a page-aware reader on iOS and unmounts it when interaction is disabled", async () => {
    jest.mocked(useDeviceInfo).mockReturnValue({
      isAppleMobile: true,
      hasTouchScreen: true,
      isApp: false,
      isMobileDevice: false,
    });
    const props = {
      mimeType: "application/pdf",
      attachmentUrl: "https://media.6529.io/ipfs/bafypaper/paper.pdf",
    };
    const { rerender } = render(<DropAttachmentDisplay {...props} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Render attachment preview" })
    );
    expect(screen.getByTestId("ios-pdf-reader")).toHaveTextContent(
      props.attachmentUrl
    );
    expect(screen.queryByTitle("paper.pdf")).not.toBeInTheDocument();
    rerender(<DropAttachmentDisplay {...props} disableMediaInteraction />);
    expect(screen.queryByTestId("ios-pdf-reader")).not.toBeInTheDocument();
  });
  afterEach(() => {
    jest.restoreAllMocks();

    if (originalClipboardDescriptor) {
      Object.defineProperty(
        navigator,
        "clipboard",
        originalClipboardDescriptor
      );
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }

    if (hadCreateObjectURL) {
      URL.createObjectURL = originalCreateObjectURL;
    } else {
      Reflect.deleteProperty(URL, "createObjectURL");
    }

    if (hadRevokeObjectURL) {
      URL.revokeObjectURL = originalRevokeObjectURL;
    } else {
      Reflect.deleteProperty(URL, "revokeObjectURL");
    }
  });

  it("renders labels based on attachment type detection", () => {
    const { rerender } = render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://x/a"
      />
    );

    expect(screen.getByText("PDF")).toBeInTheDocument();

    rerender(
      <DropAttachmentDisplay mimeType="" attachmentUrl="https://x/a.csv" />
    );

    expect(screen.getByText("CSV")).toBeInTheDocument();

    rerender(
      <DropAttachmentDisplay
        mimeType="image/webp"
        attachmentUrl="https://x/a.webp"
      />
    );

    expect(screen.getByText("File")).toBeInTheDocument();
  });

  it("shows a PDF attachment before rendering it on demand", async () => {
    const user = userEvent.setup();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["%PDF-1.7"], { type: "application/pdf" }),
    } as Response);
    if (URL.createObjectURL === undefined) {
      (URL as { createObjectURL: (blob: Blob) => string }).createObjectURL =
        () => "";
    }
    if (URL.revokeObjectURL === undefined) {
      (URL as { revokeObjectURL: (url: string) => void }).revokeObjectURL =
        () => {};
    }
    const createObjectURLSpy = jest
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:test");
    const revokeObjectURLSpy = jest
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const savedNames: string[] = [];
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        savedNames.push(this.download);
      });

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://media.6529.io/ipfs/bafypaper/paper.pdf"
      />
    );

    expect(screen.getByText("PDF")).toBeInTheDocument();
    expect(screen.getByText("paper.pdf")).toBeInTheDocument();
    expect(screen.queryByTitle("paper.pdf")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Render attachment preview" })
    );

    expect(screen.getByTitle("paper.pdf")).toHaveAttribute(
      "src",
      "https://media.6529.io/ipfs/bafypaper/paper.pdf"
    );
    expect(screen.getByTitle("paper.pdf")).toHaveAttribute(
      "referrerpolicy",
      "no-referrer"
    );

    expect(
      screen.queryByRole("link", { name: "Open attachment" })
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await user.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    expect(createObjectURLSpy).toHaveBeenCalled();
    expect(savedNames).toEqual(["paper.pdf"]);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:test");
  });

  it("offers a PDF from another host for download without an inline preview", async () => {
    const user = userEvent.setup();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      blob: async () =>
        new Blob(["<!doctype html><title>x</title>"], { type: "text/html" }),
    } as Response);
    const savedTypes: string[] = [];
    (URL as { createObjectURL: (blob: Blob) => string }).createObjectURL = (
      blob: Blob
    ) => {
      savedTypes.push(blob.type);
      return "blob:other";
    };
    (URL as { revokeObjectURL: (url: string) => void }).revokeObjectURL =
      () => {};
    const savedNames: string[] = [];
    jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        savedNames.push(this.download);
      });

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://files.example.com/paper.pdf"
      />
    );

    expect(
      screen.queryByRole("button", { name: "Render attachment preview" })
    ).not.toBeInTheDocument();
    expect(document.querySelector("iframe")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await user.click(screen.getByRole("button", { name: "Download" }));

    // An HTML document named .pdf is saved as an opaque file.
    await waitFor(() => expect(savedNames).toEqual(["paper.bin"]));
    expect(savedTypes).toEqual(["application/octet-stream"]);
  });

  it("uses the provided attachment file name instead of deriving it from the URL", () => {
    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://example.com/ipfs/QmHash/original.pdf"
        fileName="sample.pdf"
      />
    );

    expect(screen.getByText("sample.pdf")).toBeInTheDocument();
    expect(screen.queryByText("original.pdf")).not.toBeInTheDocument();
  });

  it("shows scanned safety metadata only when provided by the attachment API", async () => {
    const user = userEvent.setup();

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://example.com/files/paper.pdf"
        fileName="paper.pdf"
        safety={{
          status: ApiAttachmentSafetyStatus.ScannedValidated,
          scanner: ApiAttachmentSafetyScanner.Guardduty,
          validation: ApiAttachmentSafetyValidation.PublicIpfsValidated,
          size_bytes: 2048,
          sha256: "abc123def456",
        }}
      />
    );

    expect(screen.getByText("Scanned and validated")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Scanned and validated attachment",
      })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await user.click(
      screen.getByRole("button", { name: "View safety details" })
    );

    expect(screen.getByText("Attachment safety")).toBeInTheDocument();
    expect(screen.getByText("Size 2 KB")).toBeInTheDocument();
    expect(screen.getByText("abc123def456")).toBeInTheDocument();

    const previous = getLanguagePreference();
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(
        screen.getByRole("button", {
          name: t("fr-FR", "attachment.safety.ariaLabel"),
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "attachment.safety.badge"))
      ).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "attachment.safety.heading"))
      ).toBeInTheDocument();
      expect(screen.getByText("Taille 2 Ko")).toBeInTheDocument();
      expect(screen.getByText("abc123def456")).toBeInTheDocument();
      await user.click(
        screen.getByRole("button", {
          name: t("fr-FR", "drop.attachments.options"),
        })
      );
      expect(
        screen.getByRole("button", {
          name: t("fr-FR", "attachment.safety.hideDetails"),
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: t("fr-FR", "media.download") })
      ).toBeInTheDocument();
    } finally {
      act(() => saveLanguagePreference(previous));
    }
  });

  it("renders a CSV preview after the user requests it", async () => {
    const user = userEvent.setup();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      headers: { get: () => null },
      body: null,
      text: async () => "name,value\nalpha,1",
    } as Response);

    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="https://example.com/files/data.csv"
      />
    );

    expect(screen.queryByText("alpha")).not.toBeInTheDocument();
    expect(screen.queryByText("value")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Render attachment preview" })
    );

    await waitFor(() => {
      expect(screen.getByText("alpha")).toBeInTheDocument();
    });
    expect(screen.getByText("value")).toBeInTheDocument();
  });

  it("does not show an open-in-new-tab action for CSV attachments", () => {
    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="https://example.com/files/data.csv"
      />
    );

    expect(
      screen.queryByRole("link", { name: "Open attachment" })
    ).not.toBeInTheDocument();
  });

  it("copies CSV attachment links without showing the open action", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="https://example.com/files/data.csv"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    const copyButton = screen.getByRole("button", { name: "Copy link" });
    await user.click(copyButton);

    expect(writeText).toHaveBeenCalledWith(
      "https://example.com/files/data.csv"
    );
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Open attachment" })
    ).not.toBeInTheDocument();
  });

  it("copies PDF attachment links without showing the open action", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="https://example.com/files/paper.pdf"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    const copyButton = screen.getByRole("button", { name: "Copy link" });
    await user.click(copyButton);

    expect(writeText).toHaveBeenCalledWith(
      "https://example.com/files/paper.pdf"
    );
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Open attachment" })
    ).not.toBeInTheDocument();
  });

  it("resolves ipfs attachment URLs through the configured gateway", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="ipfs://bafybeigateway/sample.csv"
        fileName="sample.csv"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(writeText).toHaveBeenCalledWith(
      "https://media.6529.io/ipfs/bafybeigateway/sample.csv"
    );
  });

  it("opens attachment preview without rendering metadata", async () => {
    const user = userEvent.setup();
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ name: "Sample", edition: 1 }),
    } as Response);

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="ipfs://bafybeigateway/sample.pdf"
        fileName="sample.pdf"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Render attachment preview" })
    );

    expect(screen.getByTitle("sample.pdf")).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalled();
    expect(screen.queryByText(/"name": "Sample"/)).not.toBeInTheDocument();
  });

  it("keeps metadata actions out of the attachment menu", async () => {
    const user = userEvent.setup();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      headers: { get: () => null },
      arrayBuffer: async () =>
        new TextEncoder().encode(JSON.stringify({ name: "Sample", edition: 1 }))
          .buffer,
      text: async () => JSON.stringify({ name: "Sample", edition: 1 }),
    } as Response);

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="ipfs://bafybeigateway/sample.pdf"
        fileName="sample.pdf"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );

    expect(screen.queryByRole("button", { name: "View metadata" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "View safety details" })
    ).toBeNull();
    expect(screen.queryByText(/"name": "Sample"/)).not.toBeInTheDocument();
  });

  it("does not show metadata errors in the attachment menu", async () => {
    const user = userEvent.setup();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      headers: { get: () => null },
      arrayBuffer: async () => new ArrayBuffer(0),
      text: async () => "",
    } as Response);

    render(
      <DropAttachmentDisplay
        mimeType="application/pdf"
        attachmentUrl="ipfs://bafybeigateway/sample.pdf"
        fileName="sample.pdf"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );

    expect(screen.queryByRole("button", { name: "View metadata" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "View safety details" })
    ).toBeNull();
    expect(screen.queryByText("Metadata not found.")).not.toBeInTheDocument();
  });

  it("copies attachment links from the options menu", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="ipfs://bafybeigateway/sample.csv"
        fileName="sample.csv"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(
      "https://media.6529.io/ipfs/bafybeigateway/sample.csv"
    );
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it.each([
    { isCapacitor: false, label: "Download" },
    // The phone apps hand the file to the share panel.
    { isCapacitor: true, label: "Save or share" },
  ])(
    "labels the menu download for its platform (native=$isCapacitor)",
    async ({ isCapacitor, label }) => {
      mockIsCapacitor = isCapacitor;
      const user = userEvent.setup();
      render(
        <DropAttachmentDisplay
          mimeType="text/csv"
          attachmentUrl="ipfs://bafybeigateway/sample.csv"
          fileName="sample.csv"
        />
      );

      await user.click(
        screen.getByRole("button", { name: "Attachment options" })
      );
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  );

  it("saves to the phone from Download and shares from Share where the app saves files", async () => {
    mockIsCapacitor = true;
    mockCanSaveToDevice = true;
    mockSave.mockResolvedValue({
      uri: "content://media/external/downloads/1",
      collection: "downloads",
    });
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["a,b"], { type: "text/csv" }),
    } as Response);
    const user = userEvent.setup();
    render(
      <DropAttachmentDisplay
        mimeType="text/csv"
        attachmentUrl="ipfs://bafybeigateway/sample.csv"
        fileName="sample.csv"
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    expect(
      screen.queryByRole("button", { name: "Save or share" })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith(expect.any(Blob), "sample.csv")
    );
    expect(mockSaveWithFeedback).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Attachment options" })
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Share" })).toBeEnabled()
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() =>
      expect(mockShare).toHaveBeenCalledWith(expect.any(Blob), "sample.csv")
    );
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});
