import userEvent from "@testing-library/user-event";
import { render, screen, fireEvent, act } from "@testing-library/react";
import BlockPickerAdvancedItemBlock from "@/components/block-picker/advanced/BlockPickerAdvancedItemBlock";

jest.useFakeTimers();

const mockCopy = jest.fn();

jest.mock("react-use", () => ({
  useCopyToClipboard: () => [{ noUserInteraction: true }, mockCopy],
}));

describe("BlockPickerAdvancedItemBlock", () => {
  beforeEach(() => {
    mockCopy.mockClear();
  });

  it("renders link with highlighted parts", () => {
    render(<BlockPickerAdvancedItemBlock block={12345} blockParts={34} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute(
      "href",
      "https://etherscan.io/block/countdown/12345"
    );
    expect(link).toHaveTextContent("12345");
    const highlight = screen.getByText("34");
    expect(highlight).toHaveClass("tw-text-error");
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });

  it("copies block number to clipboard on click", () => {
    const { container } = render(
      <BlockPickerAdvancedItemBlock block={222} blockParts={2} />
    );
    const svg = container.querySelector("svg") as SVGElement;
    fireEvent.click(svg);
    expect(mockCopy).toHaveBeenCalledWith("222");
    expect(screen.getByText("Copied")).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });

  it("keeps the named button focused and announces a keyboard copy", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BlockPickerAdvancedItemBlock block={1234} blockParts={34} />);
    const button = screen.getByRole("button", {
      name: "Copy block number 1234",
    });
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
    expect(status).toBeEmptyDOMElement();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(mockCopy).toHaveBeenCalledWith("1234");
    expect(button).toHaveFocus();
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("Copied");
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByRole("link")).toHaveTextContent("1234");
  });
});
