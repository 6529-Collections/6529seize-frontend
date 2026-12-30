import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BlockPickerResultTableRow from "@/components/block-picker/result/BlockPickerResultTableRow";

jest.mock("@/hooks/useAndroidBackLayer", () => ({
  useAndroidBackLayer: jest.fn(),
}));

jest.mock(
  "@/components/block-picker/result/BlockPickerResultTableRowModal",
  () => ({
    __esModule: true,
    default: ({
      predictedBlock,
    }: {
      predictedBlock: { blockNumberIncludes: number };
    }) => (
      <div>{`Blocks that include ${predictedBlock.blockNumberIncludes}`}</div>
    ),
  })
);

describe("BlockPickerResultTableRow", () => {
  const predictedBlock = {
    blockNumberIncludes: 111,
    count: 3,
    blockNumbers: [100, 101, 102],
  };

  function renderRow() {
    return render(
      <table>
        <tbody>
          <BlockPickerResultTableRow predictedBlock={predictedBlock} />
        </tbody>
      </table>
    );
  }
  it("renders row data and toggles modal on click", async () => {
    const user = userEvent.setup();
    const { container } = renderRow();
    expect(screen.getByText("111")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("row"));
    expect(
      screen.getByRole("dialog", { name: "View blocks containing 111" })
    ).toBeInTheDocument();
    expect(screen.getByText("Blocks that include 111")).toBeInTheDocument();
    expect(container.querySelector("tbody > :not(tr)")).toBeNull();

    await user.click(screen.getByRole("button", { name: /close/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("opens via Enter, closes on Escape, and returns focus", async () => {
    const user = userEvent.setup();
    renderRow();

    const trigger = screen.getByRole("button", { name: /111/ });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("View blocks containing 111");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Close" })).toHaveFocus()
    );

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });
});
