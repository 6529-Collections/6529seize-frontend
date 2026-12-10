import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AuthContext } from "@/components/auth/authContext";
import type { AuthContextType } from "@/components/auth/authTypes";
import XtdhRecordDownload from "@/components/xtdh/record/XtdhRecordDownload";
import {
  fetchXtdhRecord,
  type XtdhRecordSource,
} from "@/components/xtdh/record/xtdhRecord";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));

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
  connectedProfile: Partial<ApiIdentity> | null,
  setToast = jest.fn()
) {
  const value = {
    connectedProfile: connectedProfile as ApiIdentity | null,
    setToast,
  } as unknown as AuthContextType;
  render(
    <AuthContext.Provider value={value}>
      <XtdhRecordDownload />
    </AuthContext.Provider>
  );
  return { setToast };
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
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
  });

  it("shows nothing without a signed-in identity", () => {
    renderAs(null);
    expect(
      screen.queryByText("Download your xTDH record before then.")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Download my xTDH record" })
    ).not.toBeInTheDocument();
  });

  it("downloads the signed-in identity's record as a CSV", async () => {
    mockedFetchXtdhRecord.mockResolvedValue(source);
    const user = userEvent.setup();
    renderAs({ handle: "alice", primary_wallet: "0xabc" });

    expect(
      screen.getByText("Download your xTDH record before then.")
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(mockedFetchXtdhRecord).toHaveBeenCalledWith("alice");
    expect(downloads[0]).toMatch(/^xtdh-record-alice-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(blobs[0]?.type).toBe("text/csv;charset=utf-8");
    const csv = await readBlob(blobs[0]!);
    expect(csv).toMatch(
      /^xTDH record,alice,0xabc,made \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z UTC\r\n/
    );
    expect(csv).toContain("\r\ntotal,balance,,,,,,,1,10,,,\r\n");
  });

  it("uses the primary address when the identity has no handle", async () => {
    mockedFetchXtdhRecord.mockResolvedValue(source);
    const user = userEvent.setup();
    renderAs({ handle: null, primary_wallet: "0xabc" });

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
    const { setToast } = renderAs({ handle: "alice", primary_wallet: "0xabc" });

    await user.click(
      screen.getByRole("button", { name: "Download my xTDH record" })
    );

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        message: "Couldn't make your xTDH record. Try again.",
      })
    );
    expect(downloads).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Download my xTDH record" })
    ).toBeEnabled();
  });
});
