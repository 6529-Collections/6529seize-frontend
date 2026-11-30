import { MemesDropSourceAddress } from "@/components/waves/drop/MemesDropSourceAddress";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

interface MockCopyState {
  value?: string;
  error?: Error;
  noUserInteraction: boolean;
}

type CopyResult = "copied" | "prompt" | "error";

const mockCopy = jest.fn();
let mockCopyResult: CopyResult = "copied";

// Mirrors react-use: the hook's state changes inside the copy call. A copy
// that needed the copy library's native prompt reports
// noUserInteraction: false; a thrown copy reports an error.
jest.mock("react-use", () => ({
  useCopyToClipboard: () => {
    const { useState } = jest.requireActual<typeof import("react")>("react");
    const [state, setState] = useState<MockCopyState>({
      noUserInteraction: true,
    });
    const copy = (value: string) => {
      mockCopy(value);
      if (mockCopyResult === "error") {
        setState({
          value,
          error: new Error("denied"),
          noUserInteraction: true,
        });
      } else {
        setState({ value, noUserInteraction: mockCopyResult === "copied" });
      }
    };
    return [state, copy];
  },
}));

const ARWEAVE_TX = "ZYg7tDQqAbCdEfGhIjKlMnOpQrStUvWxYz0123456_-";
const IPFS_CID = "QmRdcambRUgvxntmXciWMvLgWYaugFwadUFK88RULvig3Z";
const AR_URL = `ar://${ARWEAVE_TX}`;
const COPY_BUTTON = { name: "Copy source address" };

function renderAddress(url = AR_URL) {
  return render(
    <MemesDropSourceAddress media={{ mime_type: "text/html", url }} />
  );
}

describe("MemesDropSourceAddress", () => {
  beforeEach(() => {
    mockCopy.mockReset();
    mockCopyResult = "copied";
  });

  it.each([
    AR_URL,
    `ipfs://${IPFS_CID}/index.html`,
    `ipfs://${IPFS_CID}`,
    `https://arweave.net/${ARWEAVE_TX}`,
    `https://ipfs.io/ipfs/${IPFS_CID}/index.html`,
    `https://media.6529.io/arweave/${ARWEAVE_TX}`,
  ])("shows %s as plain text with a copy button", (url) => {
    const { container } = renderAddress(url);

    const section = screen.getByRole("region", { name: "Source address" });
    expect(section).toHaveAccessibleDescription(
      "Where the artwork file is stored. Copy it to open the file with an Arweave or IPFS tool."
    );
    expect(screen.getByText(url)).toBeInTheDocument();
    expect(screen.getByRole("button", COPY_BUTTON)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("[href]")).toBeNull();
  });

  it("keeps every utility class separate, including the touch target", () => {
    const { container } = renderAddress();

    const button = screen.getByRole("button", COPY_BUTTON);
    expect(button).toHaveClass("tw-items-center", "touch-only:tw-min-h-11");
    for (const element of container.querySelectorAll("[class]")) {
      for (const token of element.getAttribute("class")?.split(/\s+/) ?? []) {
        // Two utilities glued together contain "tw-" more than once.
        expect(token.split("tw-").length - 1).toBeLessThanOrEqual(1);
      }
    }
  });

  it("copies an https gateway address exactly as stored", () => {
    const url = `https://ipfs.io/ipfs/${IPFS_CID}/index.html`;
    renderAddress(url);

    fireEvent.click(screen.getByRole("button", COPY_BUTTON));

    expect(mockCopy).toHaveBeenCalledWith(url);
  });

  it("shows interactive XHTML artwork too", () => {
    render(
      <MemesDropSourceAddress
        media={{ mime_type: "application/xhtml+xml", url: AR_URL }}
      />
    );

    expect(screen.getByText(AR_URL)).toBeInTheDocument();
  });

  it.each([
    ["image media", "image/png", AR_URL],
    ["video media", "video/mp4", `ipfs://${IPFS_CID}`],
    ["a script scheme", "text/html", "javascript:alert(1)"],
    ["a data URL", "text/html", "data:text/html,<p>hi</p>"],
    ["plain http", "text/html", `http://arweave.net/${ARWEAVE_TX}`],
    ["an unknown host", "text/html", "https://example.com/index.html"],
    [
      "a path on a non-gateway host",
      "text/html",
      `https://dweb.link/ipfs/${IPFS_CID}`,
    ],
    ["a bare CID", "text/html", IPFS_CID],
    ["an IPNS name", "text/html", "ipns://example.eth"],
  ])("shows nothing for %s", (_name, mime_type, url) => {
    const { container } = render(
      <MemesDropSourceAddress media={{ mime_type, url }} />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing without media", () => {
    const { container } = render(<MemesDropSourceAddress media={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("copies the full address from the keyboard and confirms it", async () => {
    const user = userEvent.setup();
    const { container } = renderAddress();

    expect(screen.getByRole("status")).toHaveTextContent("");
    await user.tab();
    const button = screen.getByRole("button", COPY_BUTTON);
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(mockCopy).toHaveBeenCalledWith(AR_URL);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Source address copied"
    );
    expect(container.querySelector("svg.tw-text-success")).not.toBeNull();
  });

  it("does not confirm a copy that fell back to the native prompt", () => {
    mockCopyResult = "prompt";
    const { container } = renderAddress();

    fireEvent.click(screen.getByRole("button", COPY_BUTTON));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn’t confirm the copy. Select the address to copy it."
    );
    expect(screen.getByRole("status")).not.toHaveTextContent(
      "Source address copied"
    );
    expect(container.querySelector("svg.tw-text-success")).toBeNull();
  });

  it("announces a failed copy", () => {
    mockCopyResult = "error";
    const { container } = renderAddress();

    fireEvent.click(screen.getByRole("button", COPY_BUTTON));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn’t copy the source address"
    );
    expect(container.querySelector("svg.tw-text-success")).toBeNull();
  });

  describe("message timing", () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("clears the copy message after a short delay", () => {
      renderAddress();

      fireEvent.click(screen.getByRole("button", COPY_BUTTON));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Source address copied"
      );

      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(screen.getByRole("status")).toHaveTextContent("");
    });

    it("keeps the message for the full delay after the last copy", () => {
      renderAddress();
      const button = screen.getByRole("button", COPY_BUTTON);

      fireEvent.click(button);
      act(() => {
        jest.advanceTimersByTime(1500);
      });
      fireEvent.click(button);
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(screen.getByRole("status")).toHaveTextContent(
        "Source address copied"
      );

      act(() => {
        jest.advanceTimersByTime(1500);
      });
      expect(screen.getByRole("status")).toHaveTextContent("");
    });
  });
});
