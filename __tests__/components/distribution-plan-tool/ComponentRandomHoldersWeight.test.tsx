import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ComponentRandomHoldersWeight, {
  ComponentRandomHoldersWeightType,
} from "@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/utils/ComponentRandomHoldersWeight";

describe("ComponentRandomHoldersWeight", () => {
  it("renders items and triggers onChange", async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    render(
      <ComponentRandomHoldersWeight
        selected={ComponentRandomHoldersWeightType.OFF}
        onChange={onChange}
      />
    );
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAccessibleName("Off");
    expect(radios[1]).toHaveAccessibleName("Total cards");
    expect(radios[2]).toHaveAccessibleName("Unique cards");
    await user.click(screen.getByText("Unique cards"));
    expect(onChange).toHaveBeenCalledWith(
      ComponentRandomHoldersWeightType.UNIQUE_CARDS
    );
  });
  it("uses one tab stop and supports radio arrow keys", async () => {
    const Wrapper = () => {
      const [selected, setSelected] =
        React.useState<ComponentRandomHoldersWeightType>(
          ComponentRandomHoldersWeightType.OFF
        );
      return (
        <ComponentRandomHoldersWeight
          selected={selected}
          onChange={setSelected}
        />
      );
    };

    const user = userEvent.setup();
    render(<Wrapper />);

    const offRadio = screen.getByRole("radio", { name: "Off" });
    const totalRadio = screen.getByRole("radio", { name: "Total cards" });
    const uniqueRadio = screen.getByRole("radio", { name: "Unique cards" });

    expect(offRadio).toBeChecked();
    await user.tab();
    expect(offRadio).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(totalRadio).toBeChecked();
    expect(offRadio).not.toBeChecked();

    await user.keyboard("{ArrowLeft}");
    expect(offRadio).toBeChecked();
    expect(totalRadio).not.toBeChecked();

    await user.click(uniqueRadio);
    expect(uniqueRadio).toBeChecked();
  });
});
