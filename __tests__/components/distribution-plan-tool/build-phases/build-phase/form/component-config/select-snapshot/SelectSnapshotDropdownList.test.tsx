import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pool } from "@/components/allowlist-tool/allowlist-tool.types";
import SelectSnapshotDropdown from "@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/select-snapshot/SelectSnapshotDropdown";

describe("SelectSnapshotDropdown", () => {
  const snapshots = [
    { id: "1", name: "First", poolType: Pool.TOKEN_POOL, walletsCount: 1 },
    { id: "2", name: "Second", poolType: Pool.TOKEN_POOL, walletsCount: 2 },
  ];

  it("lists all snapshots and identifies an empty list", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SelectSnapshotDropdown
        snapshots={snapshots}
        selectedSnapshot={null}
        setSelectedSnapshot={jest.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: /Snapshot/ }));
    expect(screen.getByRole("option", { name: /First/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Second/ })).toBeInTheDocument();
    expect(screen.getByRole("listbox")).not.toHaveClass(
      "focus-visible:tw-ring-2"
    );
    rerender(
      <SelectSnapshotDropdown
        snapshots={[]}
        selectedSnapshot={null}
        setSelectedSnapshot={jest.fn()}
      />
    );
    expect(screen.getByRole("listbox")).toHaveClass(
      "focus-visible:tw-ring-2",
      "focus-visible:tw-ring-iron-400"
    );
    expect(
      screen.getByRole("option", { name: "No snapshots found" })
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("selects the second option with the keyboard and closes on Escape without selecting", async () => {
    const user = userEvent.setup();
    const setSelectedSnapshot = jest.fn();

    render(
      <SelectSnapshotDropdown
        snapshots={snapshots}
        selectedSnapshot={snapshots[0] ?? null}
        setSelectedSnapshot={setSelectedSnapshot}
      />
    );

    const trigger = screen.getByRole("button", { name: /Snapshot/ });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    expect(
      screen.getByRole("option", { name: /First/, selected: true })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /Second/, selected: false })
    ).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(setSelectedSnapshot).toHaveBeenCalledWith(snapshots[1]);

    setSelectedSnapshot.mockClear();

    await user.keyboard(" ");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(setSelectedSnapshot).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });
});
