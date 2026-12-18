import { useState, type ReactNode } from "react";
import { dismissAndroidBackLayer } from "@/services/capacitor/android-back-layers";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AllowlistToolSelectMenuMultipleOption } from "@/components/allowlist-tool/common/select-menu-multiple/AllowlistToolSelectMenuMultiple";
import AllowlistToolSelectMenuMultiple from "@/components/allowlist-tool/common/select-menu-multiple/AllowlistToolSelectMenuMultiple";
jest.unmock("react-use");

jest.mock("@capacitor/core", () => ({
  ...jest.requireActual("@capacitor/core"),
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => "android",
  },
}));

jest.mock(
  "@/components/allowlist-tool/common/animation/AllowlistToolAnimationWrapper",
  () => (props: { children: ReactNode }) => (
    <div data-testid="wrapper">{props.children}</div>
  )
);

// Mock framer-motion to avoid animations and capture useAnimate
const animateMock = jest.fn();
const iconScope = { current: {} };
jest.mock("framer-motion", () => ({
  motion: {
    div: jest.fn(({ children, ...props }) => <div {...props}>{children}</div>),
  },
  useAnimate: () => [iconScope, animateMock],
}));

const options: AllowlistToolSelectMenuMultipleOption[] = [
  { title: "First", subTitle: null, value: "1" },
  { title: "Second", subTitle: null, value: "2" },
  { title: "Third", subTitle: null, value: "3" },
];

function renderComponent(
  selected: AllowlistToolSelectMenuMultipleOption[] = [],
  toggle = jest.fn()
) {
  return render(
    <AllowlistToolSelectMenuMultiple
      label="Label"
      placeholder="Choose"
      selectedOptions={selected}
      toggleSelectedOption={toggle}
      options={options}
      allSelectedTitle="All"
      formatSelectedTitle={(count) => `${count} selected`}
    />
  );
}

describe("AllowlistToolSelectMenuMultiple", () => {
  beforeEach(() => {
    animateMock.mockClear();
  });

  it("shows label and placeholder initially", () => {
    renderComponent();
    expect(screen.getByText("Label")).toBeInTheDocument();
    expect(screen.getByText("Choose")).toBeInTheDocument();
    expect(animateMock).toHaveBeenCalled();
    expect(animateMock.mock.calls[0][1]).toEqual({ rotate: 0 });
  });

  it("opens and closes dropdown via click and clickAway", async () => {
    const user = userEvent.setup();
    renderComponent();
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(animateMock).toHaveBeenLastCalledWith(iconScope.current, {
      rotate: 180,
    });

    await user.click(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("focuses the selected option and returns to the trigger on Android Back", async () => {
    const user = userEvent.setup();
    renderComponent(options.slice(1, 2));
    const trigger = screen.getByRole("button", { name: "Label Second" });
    await user.click(trigger);
    expect(screen.getByRole("option", { selected: true })).toHaveFocus();
    act(() => {
      expect(dismissAndroidBackLayer()).toBe(true);
    });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes dropdown on escape key", async () => {
    const user = userEvent.setup();
    renderComponent();
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button")).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("keeps the focused option, spoken selection and checkmarks in sync", async () => {
    const user = userEvent.setup();
    function Picker() {
      const [selected, setSelected] = useState<
        AllowlistToolSelectMenuMultipleOption[]
      >([]);
      return (
        <AllowlistToolSelectMenuMultiple
          label="Groups"
          placeholder="Choose"
          selectedOptions={selected}
          toggleSelectedOption={(option) =>
            setSelected((current) =>
              current.includes(option)
                ? current.filter((item) => item !== option)
                : [...current, option]
            )
          }
          options={options}
          allSelectedTitle="All"
          formatSelectedTitle={(count) => `${count} selected`}
        />
      );
    }
    render(<Picker />);
    const trigger = screen.getByRole("button", { name: "Groups Choose" });
    await user.tab();
    await user.keyboard("{ArrowDown}");
    const list = screen.getByRole("listbox", { name: "Groups" });
    expect(trigger).toHaveAttribute("aria-controls", list.id);
    expect(list).toHaveAttribute("aria-multiselectable", "true");
    expect(screen.getByRole("option", { name: "First" })).toHaveFocus();
    expect(screen.getAllByRole("option", { selected: false })).toHaveLength(3);
    await user.keyboard("{ArrowDown} ");
    const second = screen.getByRole("option", {
      name: "Second",
      selected: true,
    });
    expect(second).toHaveFocus();
    expect(second.querySelector("svg")).toBeInTheDocument();
    expect(trigger).toHaveAccessibleName("Groups Second");

    await user.keyboard("{End}");
    expect(screen.getByRole("option", { name: "Third" })).toHaveFocus();
    await user.keyboard("{ArrowUp}{Enter}");
    expect(second).toHaveAttribute("aria-selected", "false");
    expect(second.querySelector("svg")).toBeNull();
    await user.keyboard("{Home}");
    expect(screen.getByRole("option", { name: "First" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("updates title based on selections", () => {
    const first = renderComponent(options.slice(0, 1));
    expect(screen.getByText("First")).toBeInTheDocument();
    first.unmount();

    const all = renderComponent(options);
    expect(screen.getByText("All")).toBeInTheDocument();
    all.unmount();

    renderComponent(options.slice(0, 2));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
  });

  it("calls toggleSelectedOption when option clicked", async () => {
    const user = userEvent.setup();
    const toggle = jest.fn();
    renderComponent([], toggle);
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("First"));
    expect(toggle).toHaveBeenCalledWith(options[0]);
  });
});
