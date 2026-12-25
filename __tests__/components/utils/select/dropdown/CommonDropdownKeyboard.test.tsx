import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import CommonDropdown from "@/components/utils/select/dropdown/CommonDropdown";

let mockBreakpoint = "LG";

jest.mock("react-use", () => ({
  ...jest.requireActual("react-use"),
  createBreakpoint: () => () => mockBreakpoint,
}));

jest.mock(
  "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper",
  () =>
    function MobileSheet({
      children,
      isOpen,
    }: {
      readonly children: ReactNode;
      readonly isOpen: boolean;
    }) {
      return isOpen ? <div role="dialog">{children}</div> : null;
    }
);

function setup(closeOnSelect = true) {
  const user = userEvent.setup();
  const setSelected = jest.fn();
  render(
    <>
      <button type="button">Before</button>
      <CommonDropdown
        filterLabel="Status"
        activeItem="all"
        items={[
          { key: "all", label: "All", value: "all" },
          { key: "live", label: "Live", value: "live" },
          { key: "past", label: "Past", value: "past" },
        ]}
        setSelected={setSelected}
        closeOnSelect={closeOnSelect}
      />
      <button type="button">After</button>
    </>
  );
  const trigger = screen.getByRole("button", { name: "Status: All" });
  trigger.focus();
  return { user, trigger, setSelected };
}

afterEach(() => {
  jest.restoreAllMocks();
  mockBreakpoint = "LG";
});

it("names the desktop menu, wraps focus and restores it on Escape", async () => {
  const { user, trigger, setSelected } = setup();
  expect(trigger).not.toHaveAttribute("aria-controls");
  await user.keyboard("{Enter}");
  const menu = screen.getByRole("menu", { name: "Status: All" });
  expect(trigger).toHaveAttribute("aria-controls", menu.id);
  const first = screen.getByRole("menuitem", { name: "All" });
  const last = screen.getByRole("menuitem", { name: "Past" });
  expect(first).toHaveFocus();
  expect(first).toHaveAttribute("tabindex", "-1");
  await user.keyboard("{ArrowUp}");
  expect(last).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(first).toHaveFocus();
  await user.keyboard("{End}");
  expect(last).toHaveFocus();
  await user.keyboard("{Home}");
  expect(first).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).not.toHaveAttribute("aria-controls");
  expect(setSelected).not.toHaveBeenCalled();
});

it("opens at the last item with ArrowUp and selects exactly once", async () => {
  const { user, trigger, setSelected } = setup();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByRole("menuitem", { name: "Past" })).toHaveFocus();
  await user.keyboard(" ");
  expect(setSelected).toHaveBeenCalledTimes(1);
  expect(setSelected).toHaveBeenCalledWith("past");
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it("keeps focus on the selected item when the menu stays open", async () => {
  const { user, trigger, setSelected } = setup(false);
  await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
  expect(setSelected).toHaveBeenCalledWith("live");
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("menuitem", { name: "Live" })).toHaveFocus();
});

it.each([
  { shift: false, name: "After" },
  { shift: true, name: "Before" },
])("returns Tab navigation to $name the trigger", async ({ shift, name }) => {
  // jsdom has no layout, so give the visible controls a rendered box.
  jest
    .spyOn(HTMLElement.prototype, "getClientRects")
    .mockReturnValue([new DOMRect(0, 0, 20, 20)] as unknown as DOMRectList);
  const { user, trigger } = setup();
  await user.keyboard(" ");
  expect(screen.getByRole("menuitem", { name: "All" })).toHaveFocus();
  await user.tab({ shift });
  expect(screen.getByRole("button", { name })).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it.each([
  { shift: false, name: "After" },
  { shift: true, name: "Before" },
])("tabs to $name from a pointer-opened trigger", async ({ shift, name }) => {
  const { user, trigger, setSelected } = setup();
  await user.click(trigger);
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  await user.tab({ shift });
  expect(screen.getByRole("button", { name })).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(setSelected).not.toHaveBeenCalled();
});

it("does not move focus on pointer open or reclaim it on click away", async () => {
  const { user, trigger } = setup();
  await user.click(trigger);
  expect(trigger).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("menuitem", { name: "All" })).toHaveFocus();
  const outside = screen.getByRole("button", { name: "After" });
  await user.click(outside);
  expect(outside).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it("leaves the mobile sheet in charge of keyboard focus", async () => {
  mockBreakpoint = "S";
  const { user, trigger } = setup();
  await user.keyboard("{ArrowDown}");
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "All" })).not.toHaveAttribute(
    "tabindex"
  );
  expect(trigger).not.toHaveAttribute("aria-controls");
  expect(trigger).toHaveFocus();
});
