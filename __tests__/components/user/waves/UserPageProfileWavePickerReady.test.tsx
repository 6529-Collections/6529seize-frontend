import UserPageProfileWavePickerReady from "@/components/user/waves/UserPageProfileWavePickerReady";
import type { ApiWave } from "@/generated/models/ApiWave";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

function pickerProps(): ComponentProps<typeof UserPageProfileWavePickerReady> {
  const waves = ["Garden", "Gallery"].map(
    (name) =>
      ({
        id: name.toLowerCase(),
        name,
        metrics: { drops_count: 2, subscribers_count: 1 },
      }) as ApiWave
  );
  return {
    state: { kind: "ready", waves },
    title: "Profile Wave",
    variant: "panel",
    selectedWaveId: "garden",
    submittingWaveId: null,
    onCreateProfileCuration: jest.fn(),
    onSelectWave: jest.fn(),
  };
}

it.each(["dropdown", "mobile-sheet"] as const)(
  "keeps the current %s Wave focusable without allowing another selection of it",
  async (variant) => {
    const user = userEvent.setup();
    const props = { ...pickerProps(), variant };
    const { rerender } = render(<UserPageProfileWavePickerReady {...props} />);
    const current = screen.getByRole("button", { name: /Garden/ });
    const other = screen.getByRole("button", { name: /Gallery/ });
    if (variant === "mobile-sheet") {
      await user.tab();
      expect(
        screen.getByRole("button", { name: "Create Curation" })
      ).toHaveFocus();
    }
    await user.tab();
    expect(current).toHaveFocus();
    expect(current).toHaveAttribute("aria-current", "true");
    expect(current).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter} ");
    await user.click(current);
    expect(props.onSelectWave).not.toHaveBeenCalled();

    await user.tab();
    expect(other).toHaveFocus();
    expect(other).not.toHaveAttribute("aria-current");
    await user.keyboard("{Enter}");
    expect(props.onSelectWave).toHaveBeenCalledWith("gallery");
    rerender(
      <UserPageProfileWavePickerReady {...props} selectedWaveId="gallery" />
    );
    expect(other).toHaveFocus();
    expect(other).toHaveAttribute("aria-current", "true");
    expect(current).not.toHaveAttribute("aria-current");
    await user.keyboard("{Enter}");
    expect(props.onSelectWave).toHaveBeenCalledTimes(1);

    rerender(
      <UserPageProfileWavePickerReady {...props} submittingWaveId="gallery" />
    );
    expect(other).toBeDisabled();
    expect(other).toHaveAttribute("aria-busy", "true");
    await user.click(other);
    expect(props.onSelectWave).toHaveBeenCalledTimes(1);
  }
);

it("groups panel actions by Wave name and only references the open panel", async () => {
  const user = userEvent.setup();
  const props = pickerProps();
  render(<UserPageProfileWavePickerReady {...props} />);
  const toggle = screen.getByRole("button", {
    name: "Use an existing Wave instead",
  });
  expect(toggle).not.toHaveAttribute("aria-controls");
  await user.click(toggle);
  const current = screen.getByRole("group", { name: "Garden" });
  const other = screen.getByRole("group", { name: "Gallery" });
  const panelId = toggle.getAttribute("aria-controls");
  expect(document.getElementById(panelId ?? "")).toContainElement(current);
  expect(current).toHaveAttribute("aria-current", "true");
  expect(within(current).getByText("Active")).toBeVisible();
  expect(within(current).getByRole("link", { name: "View" })).toBeVisible();
  expect(within(current).queryByRole("button")).not.toBeInTheDocument();
  expect(other).not.toHaveAttribute("aria-current");
  await user.click(within(other).getByRole("button", { name: "Set active" }));
  expect(props.onSelectWave).toHaveBeenCalledWith("gallery");
  await user.click(toggle);
  expect(toggle).not.toHaveAttribute("aria-controls");
});
