import { BlockPickerTimeWindow } from "@/app/tools/block-finder/page.client";
import BlockPickerTimeWindowSelect from "@/components/block-picker/BlockPickerTimeWindowSelect";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

test("opens and selects option", async () => {
  const setTimeWindow = jest.fn();
  render(
    <BlockPickerTimeWindowSelect
      timeWindow={BlockPickerTimeWindow.NONE}
      setTimeWindow={setTimeWindow}
    />
  );
  await userEvent.click(screen.getByRole("button"));
  await userEvent.click(screen.getByRole("option", { name: "1 minute" }));
  expect(setTimeWindow).toHaveBeenCalledWith(BlockPickerTimeWindow.ONE_MINUTE);
});

test("supports keyboard choice and Escape without changing the selection", async () => {
  const user = userEvent.setup();
  const setTimeWindow = jest.fn();
  const { rerender } = render(
    <BlockPickerTimeWindowSelect
      timeWindow={BlockPickerTimeWindow.NONE}
      setTimeWindow={setTimeWindow}
    />
  );
  const trigger = screen.getByRole("button", { name: /Select window length/ });
  await user.tab();
  expect(trigger).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option")).toHaveLength(12);
  expect(
    screen.getByRole("option", { name: "None", selected: true })
  ).toBeInTheDocument();
  await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
  expect(setTimeWindow).toHaveBeenCalledWith(
    BlockPickerTimeWindow.FIVE_MINUTES
  );
  rerender(
    <BlockPickerTimeWindowSelect
      timeWindow={BlockPickerTimeWindow.FIVE_MINUTES}
      setTimeWindow={setTimeWindow}
    />
  );
  expect(trigger).toHaveTextContent("5 minutes");
  await user.keyboard(" ");
  expect(
    screen.getByRole("option", { name: "5 minutes", selected: true })
  ).toBeInTheDocument();
  await user.keyboard("{ArrowDown}{Escape}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(setTimeWindow).toHaveBeenCalledTimes(1);
});
