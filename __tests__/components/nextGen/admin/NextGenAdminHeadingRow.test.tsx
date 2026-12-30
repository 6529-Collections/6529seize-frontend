import { NextGenAdminHeadingRow } from "@/components/nextGen/admin/NextGenAdminShared";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

it("closes the admin panel by keyboard or click without submitting the form", async () => {
  const user = userEvent.setup();
  const onClose = jest.fn();
  const onSubmit = jest.fn();

  render(
    <form onSubmit={onSubmit}>
      <NextGenAdminHeadingRow title="Collection" close={onClose} />
    </form>
  );

  const close = screen.getByRole("button", { name: "Fermer" });
  expect(close).toHaveAttribute("type", "button");
  await user.tab();
  expect(close).toHaveFocus();

  await user.keyboard("{Enter}");
  expect(onClose).toHaveBeenCalledTimes(1);
  await user.keyboard(" ");
  expect(onClose).toHaveBeenCalledTimes(2);
  await user.click(close);
  expect(onClose).toHaveBeenCalledTimes(3);
  expect(onSubmit).not.toHaveBeenCalled();
});
