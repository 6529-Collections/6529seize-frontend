import { createRef } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import AllowlistToolSelectMenuMultipleList from "@/components/allowlist-tool/common/select-menu-multiple/AllowlistToolSelectMenuMultipleList";

describe("AllowlistToolSelectMenuMultipleList", () => {
  const options = [
    { title: "One", subTitle: null, value: "1" },
    { title: "Two", subTitle: null, value: "2" },
  ];

  it("renders list items and handles selection", () => {
    const toggle = jest.fn();
    render(
      <AllowlistToolSelectMenuMultipleList
        id="options"
        aria-labelledby="label"
        ref={createRef<HTMLUListElement>()}
        options={options}
        selectedOptions={[]}
        toggleSelectedOption={toggle}
      />
    );

    const items = screen.getAllByRole("option");
    expect(items).toHaveLength(2);
    expect(screen.queryByText("No options found")).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: "One" }));
    expect(toggle).toHaveBeenCalledWith(options[0]);
  });

  it("shows message when there are no options", () => {
    const toggle = jest.fn();
    render(
      <AllowlistToolSelectMenuMultipleList
        id="options"
        aria-labelledby="label"
        ref={createRef<HTMLUListElement>()}
        options={[]}
        selectedOptions={[]}
        toggleSelectedOption={toggle}
      />
    );
    expect(screen.getByText("No options found")).toBeInTheDocument();
  });
});
