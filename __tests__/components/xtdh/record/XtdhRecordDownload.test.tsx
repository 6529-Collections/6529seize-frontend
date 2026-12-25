import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AuthContext } from "@/components/auth/authContext";
import type { AuthContextType } from "@/components/auth/authTypes";
import XtdhRecordDownload from "@/components/xtdh/record/XtdhRecordDownload";
import {
  fetchXtdhRecord,
  UTF8_BOM,
  type XtdhRecordSource,
} from "@/components/xtdh/record/xtdhRecord";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import { shareTextFileInNativeApp } from "@/helpers/capacitorBlobDownload.helpers";

const mockCapacitor = { isCapacitor: false };

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => mockCapacitor,
}));

jest.mock("@/helpers/capacitorBlobDownload.helpers", () => ({
  shareTextFileInNativeApp: jest.fn(),
}));

const mockedShare = shareTextFileInNativeApp as jest.MockedFunction<
  typeof shareTextFileInNativeApp
>;

jest.mock("@/components/xtdh/record/xtdhRecord", () => ({
  ...jest.requireActual("@/components/xtdh/record/xtdhRecord"),
  fetchXtdhRecord: jest.fn(),
}));

const mockedFetchXtdhRecord = fetchXtdhRecord as jest.MockedFunction<
  typeof fetchXtdhRecord
>;

const source: XtdhRecordSource = {
  stats: {
    xtdh: 10,
    xtdh_rate: 1,
    generated_total: 10,
    generation_rate: 1,
    outgoing_total: 0,
    outgoing_rate: 0,
    incoming_total: 0,
    incoming_rate: 0,
  } as ApiXTdhStats,
  grants: [],
  collections: [],
  tokens: [],
  gaps: [],
};

function renderAs(
  identity: string,
  primaryAddress: string,
  setToast = jest.fn()
) {
  const value = { setToast } as unknown as AuthContextType;
  render(
    <AuthContext.Provider value={value}>
      <XtdhRecordDownload identity={identity} primaryAddress={primaryAddress} />
    </AuthContext.Provider>
  );
  return { setToast };
}

/** The blob's bytes; a text read would drop the UTF-8 mark. */
function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
}

describe("XtdhRecordDownload", () => {
  const blobs: Blob[] = [];
  const downloads: string[] = [];

  beforeEach(() => {
    blobs.length = 0;
    downloads.length = 0;
    Object.defineProperty(globalThis.URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: jest.fn((blob: Blob) => {
        blobs.push(blob);
        return "blob:record";
      }),
    });
    Object.defineProperty(globalThis.URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: jest.fn(),
    });
    jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mockedFetchXtdhRecord.mockReset();
    mockedShare.mockReset();
    mockCapacitor.isCapacitor = false;
  });

  it("downloads the identity's record as a CSV", async () => {
    mockedFetchXtdhRecord.mockResolvedValue(source);
    const user = userEvent.setup();
    renderAs("alice", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(mockedFetchXtdhRecord).toHaveBeenCalledWith("alice");
    expect(downloads[0]).toMatch(/^xtdh-record-alice-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(blobs[0]?.type).toBe("text/csv;charset=utf-8");
    const bytes = await readBlobBytes(blobs[0]!);
    // One UTF-8 mark, so Excel on Windows reads the names right, then "x".
    expect([...bytes.slice(0, 4)]).toEqual([0xef, 0xbb, 0xbf, 0x78]);
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
      bytes.slice(3)
    );
    expect(csv).toMatch(
      /^xTDH record,alice,0xabc,made \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\r\n/
    );
    expect(csv).toContain("\r\ntotal,balance,,,,,,,1,10,,,\r\n");
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith("blob:record");
    expect(mockedShare).not.toHaveBeenCalled();
  });

  it("keeps focus on the button and says so while the record is made", async () => {
    let finish: (value: XtdhRecordSource) => void = () => undefined;
    mockedFetchXtdhRecord.mockReturnValue(
      new Promise<XtdhRecordSource>((resolve) => {
        finish = resolve;
      })
    );
    const user = userEvent.setup();
    renderAs("alice", "0xabc");

    await user.tab();
    await user.keyboard("{Enter}");

    const busy = await screen.findByRole("button", {
      name: "Preparing your record…",
    });
    expect(busy).toHaveFocus();
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing your record…"
    );
    await user.click(busy);
    expect(mockedFetchXtdhRecord).toHaveBeenCalledTimes(1);

    finish(source);
    const done = await screen.findByRole("button", {
      name: "Download my xTDH record",
    });
    expect(done).toHaveFocus();
    expect(done).toHaveAttribute("aria-disabled", "false");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("opens the share sheet with the CSV in the app", async () => {
    mockCapacitor.isCapacitor = true;
    mockedFetchXtdhRecord.mockResolvedValue(source);
    mockedShare.mockResolvedValue();
    const user = userEvent.setup();
    const { setToast } = renderAs("alice", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() => expect(mockedShare).toHaveBeenCalledTimes(1));
    const [content, fileName, options] = mockedShare.mock.calls[0]!;
    expect(content.startsWith(`${UTF8_BOM}xTDH record,alice,0xabc,made `)).toBe(
      true
    );
    expect(fileName).toMatch(/^xtdh-record-alice-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(options).toEqual({
      title: fileName,
      text: "Download my xTDH record",
      dialogTitle: "Download my xTDH record",
    });
    expect(downloads).toHaveLength(0);
    expect(setToast).not.toHaveBeenCalled();
  });

  it("says nothing when the share sheet is closed", async () => {
    mockCapacitor.isCapacitor = true;
    mockedFetchXtdhRecord.mockResolvedValue(source);
    mockedShare.mockRejectedValue(new Error("Share canceled"));
    const user = userEvent.setup();
    const { setToast } = renderAs("alice", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() => expect(mockedShare).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Download my xTDH record" })
      ).toHaveAttribute("aria-disabled", "false")
    );
    expect(setToast).not.toHaveBeenCalled();
  });

  it("says so when the share sheet fails", async () => {
    mockCapacitor.isCapacitor = true;
    mockedFetchXtdhRecord.mockResolvedValue(source);
    mockedShare.mockRejectedValue(new Error("No space left"));
    const user = userEvent.setup();
    const { setToast } = renderAs("alice", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        message: "Your xTDH record couldn't be made. Try again.",
      })
    );
  });

  it("names the file after a wallet identity", async () => {
    mockedFetchXtdhRecord.mockResolvedValue(source);
    const user = userEvent.setup();
    renderAs("0xabc", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(mockedFetchXtdhRecord).toHaveBeenCalledWith("0xabc");
    expect(downloads[0]).toMatch(/^xtdh-record-0xabc-/);
  });

  it("says so when the record can't be made, and downloads nothing", async () => {
    mockedFetchXtdhRecord.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    const { setToast } = renderAs("alice", "0xabc");

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        message: "Your xTDH record couldn't be made. Try again.",
      })
    );
    expect(downloads).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Download my xTDH record" })
    ).toHaveAttribute("aria-disabled", "false");
  });
});
