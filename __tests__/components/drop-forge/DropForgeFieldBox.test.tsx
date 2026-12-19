import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import DropForgeFieldBox from "@/components/drop-forge/DropForgeFieldBox";

describe("DropForgeFieldBox", () => {
  it("associates the native label with the input and focuses it on click", async () => {
    const user = userEvent.setup();

    function Example() {
      const id = React.useId();
      return (
        <DropForgeFieldBox label="Target edition size" htmlFor={id}>
          <input id={id} type="number" />
        </DropForgeFieldBox>
      );
    }

    render(
      <>
        <Example />
        <DropForgeFieldBox label="Remaining Editions">12</DropForgeFieldBox>
      </>
    );
    expect(screen.getByText("Remaining Editions").tagName).toBe("SPAN");

    const input = screen.getByLabelText("Target edition size");
    const label = screen.getByText("Target edition size");

    expect(label.tagName).toBe("LABEL");
    expect(label).toHaveAttribute("for", input.id);
    expect(input).not.toHaveFocus();

    await user.click(label);

    expect(input).toHaveFocus();
  });
});
