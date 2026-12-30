import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AllowlistBatchManager from "@/components/waves/memes/submission/components/AllowlistBatchManager";
import type { MetadataValueLengthStatus } from "@/components/waves/memes/submission/utils/submissionMetadata";

describe("AllowlistBatchManager", () => {
  it("renders with no batches and allows adding one", async () => {
    const user = userEvent.setup();
    const onBatchesChange = jest.fn();
    render(
      <AllowlistBatchManager batches={[]} onBatchesChange={onBatchesChange} />
    );

    expect(screen.getByText(/No allowlist batches added/i)).toBeInTheDocument();

    const addButton = screen.getByText(/Add Batch/i);
    await user.click(addButton);

    expect(onBatchesChange).toHaveBeenCalledWith([
      expect.objectContaining({ contract: "", token_ids_raw: "" }),
    ]);
  });

  it("renders existing batches", () => {
    const batches = [
      { id: "batch-1", contract: "0x1", token_ids_raw: "1-10" },
      { id: "batch-2", contract: "0x2", token_ids_raw: "20,21" },
    ];
    render(
      <AllowlistBatchManager batches={batches} onBatchesChange={jest.fn()} />
    );

    expect(screen.getByDisplayValue("0x1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1-10")).toBeInTheDocument();
    expect(screen.getByDisplayValue("0x2")).toBeInTheDocument();
    expect(screen.getByDisplayValue("20,21")).toBeInTheDocument();
    const contracts = screen.getAllByRole("textbox", {
      name: /Contract Address/,
    });
    expect(contracts).toHaveLength(2);
    expect(contracts[0]).toHaveAttribute("id", "batch-0-contract");
    expect(contracts[1]).toHaveAttribute("id", "batch-1-contract");
    expect(
      screen.getByRole("button", { name: "Remove Batch 2" })
    ).toBeInTheDocument();
  });

  it("calls onBatchesChange when a batch is updated", async () => {
    const user = userEvent.setup();
    const onBatchesChange = jest.fn();
    const batches = [{ id: "batch-1", contract: "0x1", token_ids_raw: "1" }];
    render(
      <AllowlistBatchManager
        batches={batches}
        onBatchesChange={onBatchesChange}
      />
    );

    const contractInput = screen.getByDisplayValue("0x1");
    await user.type(contractInput, "2");
    await user.tab();

    expect(onBatchesChange).toHaveBeenCalledWith([
      { id: "batch-1", contract: "0x12", token_ids_raw: "1" },
    ]);
  });

  it("allows removing a batch", async () => {
    const user = userEvent.setup();
    const onBatchesChange = jest.fn();
    const batches = [
      { id: "batch-1", contract: "0x1", token_ids_raw: "1" },
      { id: "batch-2", contract: "0x2", token_ids_raw: "2" },
    ];
    render(
      <AllowlistBatchManager
        batches={batches}
        onBatchesChange={onBatchesChange}
      />
    );

    const removeButtons = screen.getAllByRole("button", { name: /Remove/i });
    await user.click(removeButtons[0]);

    expect(onBatchesChange).toHaveBeenCalledWith([
      { id: "batch-2", contract: "0x2", token_ids_raw: "2" },
    ]);
  });

  it("keeps keyboard focus in the list after adding and removing batches", async () => {
    const user = userEvent.setup();
    function Editor() {
      const [batches, setBatches] = useState([
        { id: "first", contract: "0x1", token_ids_raw: "1" },
        { id: "middle", contract: "0x2", token_ids_raw: "2" },
        { id: "last", contract: "0x3", token_ids_raw: "3" },
      ]);
      return (
        <AllowlistBatchManager batches={batches} onBatchesChange={setBatches} />
      );
    }
    render(<Editor />);
    const remove = async (index: number) => {
      screen.getByRole("button", { name: `Remove Batch ${index}` }).focus();
      await user.keyboard("{Enter}");
    };

    await remove(2);
    expect(screen.getByDisplayValue("0x3")).toHaveFocus();
    await remove(2);
    expect(screen.getByDisplayValue("0x1")).toHaveFocus();
    await remove(1);
    expect(screen.getByRole("button", { name: /Add Batch/i })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("textbox", { name: /Contract Address/ })
    ).toHaveFocus();
  });

  it("shows allowlist metadata warning when near limit", () => {
    const status: MetadataValueLengthStatus = {
      dataKey: "allowlist_batches",
      length: 4800,
      maxLength: 5000,
      warningThreshold: 4500,
      remaining: 200,
      isWarning: true,
      isError: false,
    };

    render(
      <AllowlistBatchManager
        batches={[]}
        onBatchesChange={jest.fn()}
        allowlistLengthStatus={status}
      />
    );

    expect(screen.getByText("4,800/5,000 characters.")).toBeInTheDocument();
  });
});
