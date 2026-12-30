import { Listbox, ListboxButton } from "@headlessui/react";
import { BlockPickerTimeWindow } from "@/app/tools/block-finder/page.client";
import BlockPickerTimeWindowSelectList from "@/components/block-picker/BlockPickerTimeWindowSelectList";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";

describe("BlockPickerTimeWindowSelectList", () => {
  const options = [
    { title: "One", value: BlockPickerTimeWindow.ONE_MINUTE },
    { title: "Two", value: BlockPickerTimeWindow.FIVE_MINUTES },
  ];
  const setup = async (
    timeWindow: BlockPickerTimeWindow,
    setTimeWindow = jest.fn()
  ) => {
    render(
      <Listbox value={timeWindow} onChange={setTimeWindow}>
        <ListboxButton>Window</ListboxButton>
        <BlockPickerTimeWindowSelectList options={options} />
      </Listbox>
    );
    await userEvent.click(screen.getByRole("button"));
  };

  it("renders all options", async () => {
    await setup(BlockPickerTimeWindow.ONE_MINUTE);
    const items = screen.getAllByRole("option");
    expect(items).toHaveLength(options.length);
    expect(items[0]).toHaveTextContent("One");
    expect(items[1]).toHaveTextContent("Two");
  });

  it("calls setTimeWindow when option clicked", async () => {
    const onSelect = jest.fn();
    await setup(BlockPickerTimeWindow.ONE_MINUTE, onSelect);
    await userEvent.click(screen.getByRole("option", { name: "Two" }));
    expect(onSelect).toHaveBeenCalledWith(BlockPickerTimeWindow.FIVE_MINUTES);
  });

  it("shows selected icon for active option", async () => {
    await setup(BlockPickerTimeWindow.FIVE_MINUTES);
    const selected = screen.getByRole("option", {
      name: "Two",
      selected: true,
    });
    expect(selected.querySelector("svg")).toBeInTheDocument();
  });
});
