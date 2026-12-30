import { render, screen } from "@testing-library/react";
import { Listbox, ListboxOptions } from "@headlessui/react";
import userEvent from "@testing-library/user-event";
import SelectSnapshotDropdownListItem from "@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/select-snapshot/SelectSnapshotDropdownListItem";
import { Pool } from "@/components/allowlist-tool/allowlist-tool.types";

describe("SelectSnapshotDropdownListItem", () => {
  const snapshot = {
    id: "s1",
    name: "Snap",
    poolType: Pool.TOKEN_POOL,
    walletsCount: 3,
  };
  it("renders subtitle based on pool type and toggles selection", async () => {
    const setSelected = jest.fn();
    render(
      <Listbox value={null} onChange={setSelected}>
        <ListboxOptions static as="ul">
          <SelectSnapshotDropdownListItem snapshot={snapshot} />
        </ListboxOptions>
      </Listbox>
    );
    expect(screen.getByText("Snapshot")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { selected: false }));
    expect(setSelected).toHaveBeenCalledWith(snapshot);
  });

  it("shows a checkmark for the selected ID", () => {
    render(
      <Listbox value={snapshot} by="id" onChange={jest.fn()}>
        <ListboxOptions static as="ul">
          <SelectSnapshotDropdownListItem
            snapshot={{ ...snapshot, poolType: Pool.CUSTOM_TOKEN_POOL }}
          />
        </ListboxOptions>
      </Listbox>
    );
    expect(screen.getByText("Custom Snapshot")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { selected: true }).querySelector("svg")
    ).toBeInTheDocument();
  });
});
