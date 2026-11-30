import { MemesDropSourceAddress } from "@/components/waves/drop/MemesDropSourceAddress";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockCopy = jest.fn();
let mockCopyState: { value?: string; error?: Error } = {};

jest.mock("react-use", () => ({
  useCopyToClipboard: () => [mockCopyState, mockCopy],
}));

const ARWEAVE_TX = "ZYg7tDQqAbCdEfGhIjKlMnOpQrStUvWxYz0123456_-";
const IPFS_CID = "QmRdcambRUgvxntmXciWMvLgWYaugFwadUFK88RULvig3Z";

describe("MemesDropSourceAddress", () => {
  beforeEach(() => {
    mockCopy.mockReset();
    mockCopyState = {};
  });

  it.each([
    `ar://${ARWEAVE_TX}`,
    `ipfs://${IPFS_CID}/index.html`,
    `ipfs://${IPFS_CID}`,
    `https://arweave.net/${ARWEAVE_TX}`,
  ])("shows %s as plain text with a copy button", (url) => {
    const { container } = render(
      <MemesDropSourceAddress media={{ mime_type: "text/html", url }} />
    );

    expect(
      screen.getByRole("region", { name: "Source address" })
    ).toBeInTheDocument();
    expect(screen.getByText(url)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy source address" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("[href]")).toBeNull();
  });

  it("shows interactive XHTML artwork too", () => {
    render(
      <MemesDropSourceAddress
        media={{
          mime_type: "application/xhtml+xml",
          url: `ar://${ARWEAVE_TX}`,
        }}
      />
    );

    expect(screen.getByText(`ar://${ARWEAVE_TX}`)).toBeInTheDocument();
  });

  it.each([
    ["image media", "image/png", `ar://${ARWEAVE_TX}`],
    ["video media", "video/mp4", `ipfs://${IPFS_CID}`],
    ["a script scheme", "text/html", "javascript:alert(1)"],
    ["a data URL", "text/html", "data:text/html,<p>hi</p>"],
    ["plain http", "text/html", `http://arweave.net/${ARWEAVE_TX}`],
    ["an unknown host", "text/html", "https://example.com/index.html"],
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

  it("copies the full address from the keyboard and announces it", async () => {
    const user = userEvent.setup();
    const url = `ar://${ARWEAVE_TX}`;
    render(<MemesDropSourceAddress media={{ mime_type: "text/html", url }} />);

    expect(screen.getByRole("status")).toHaveTextContent("");
    await user.tab();
    const button = screen.getByRole("button", { name: "Copy source address" });
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(mockCopy).toHaveBeenCalledWith(url);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Source address copied"
    );
  });

  it("announces a failed copy", () => {
    mockCopyState = { error: new Error("denied") };
    render(
      <MemesDropSourceAddress
        media={{ mime_type: "text/html", url: `ar://${ARWEAVE_TX}` }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Copy source address" })
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn’t copy the source address"
    );
  });

  it("clears the copy message after a short delay", () => {
    jest.useFakeTimers();
    try {
      render(
        <MemesDropSourceAddress
          media={{ mime_type: "text/html", url: `ar://${ARWEAVE_TX}` }}
        />
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Copy source address" })
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Source address copied"
      );

      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(screen.getByRole("status")).toHaveTextContent("");
    } finally {
      jest.useRealTimers();
    }
  });
});
