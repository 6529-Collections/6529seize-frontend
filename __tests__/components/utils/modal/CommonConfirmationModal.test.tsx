import { useState } from "react";
import { screen, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CommonConfirmationModal from "@/components/utils/modal/CommonConfirmationModal";
jest.mock("@/hooks/useAndroidBackLayer", () => ({
  useAndroidBackLayer: jest.fn(),
}));
it("opens an accessible confirmation dialog, manages focus, closes on Escape, and restores focus", async () => {
  const user = userEvent.setup();
  const Wrapper = () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open confirmation
        </button>
        <CommonConfirmationModal
          isOpen={open}
          title="Remove"
          message="Are you sure?"
          onClose={() => setOpen(false)}
          onConfirm={jest.fn()}
        />
      </>
    );
  };
  render(<Wrapper />);
  const trigger = screen.getByRole("button", { name: "Open confirmation" });
  trigger.focus();
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Remove" });
  expect(dialog).toBeInTheDocument();
  expect(dialog).toHaveAccessibleDescription("Are you sure?");
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  });
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(
      screen.queryByRole("dialog", { name: "Remove" })
    ).not.toBeInTheDocument();
  });
  await waitFor(() => {
    expect(trigger).toHaveFocus();
  });
});
