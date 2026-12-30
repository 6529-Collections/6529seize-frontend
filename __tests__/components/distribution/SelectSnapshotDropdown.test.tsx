import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SelectSnapshotDropdown from "@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/select-snapshot/SelectSnapshotDropdown";
import { Pool } from "@/components/allowlist-tool/allowlist-tool.types";

const snapshots = [
  {
    id: "1",
    name: "Snap",
    poolType: Pool.TOKEN_POOL as const,
    walletsCount: 1,
  },
];

test("opens dropdown and selects snapshot", async () => {
  const setSelected = jest.fn();
  render(
    <SelectSnapshotDropdown
      snapshots={snapshots}
      selectedSnapshot={null}
      setSelectedSnapshot={setSelected}
    />
  );

  await userEvent.click(screen.getByRole("button"));
  await userEvent.click(screen.getByRole("option", { name: /Snap/ }));
  expect(setSelected).toHaveBeenCalledWith(snapshots[0]);
});
