import CommonSwitch from "@/components/utils/switch/CommonSwitch";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("CommonSwitch", () => {
  it("renders and toggles", async () => {
    const user = userEvent.setup();
    const setIsOn = jest.fn();
    render(<CommonSwitch label="Test" isOn={false} setIsOn={setIsOn} />);
    const button = screen.getByRole("switch");
    expect(button).toHaveClass("tw-bg-iron-700");
    await user.click(button);
    expect(setIsOn).toHaveBeenCalledWith(true);
  });
});

it("renders an accessible switch with the visible label", () => {
  render(<CommonSwitch label="Drop" isOn={false} setIsOn={jest.fn()} />);

  const switchControl = screen.getByRole("switch", { name: "Drop" });

  expect(switchControl).toHaveAttribute("aria-checked", "false");
  expect(screen.getByText("Drop")).toBeVisible();
});

it("toggles with Space", async () => {
  const user = userEvent.setup();
  const setIsOn = jest.fn();

  render(<CommonSwitch label="Wave" isOn={false} setIsOn={setIsOn} />);

  const switchControl = screen.getByRole("switch", { name: "Wave" });
  switchControl.focus();
  await user.keyboard(" ");

  expect(setIsOn).toHaveBeenCalledTimes(1);
  expect(setIsOn).toHaveBeenCalledWith(true);
});

it("toggles with Enter", async () => {
  const user = userEvent.setup();
  const setIsOn = jest.fn();

  render(<CommonSwitch label="6529" isOn={true} setIsOn={setIsOn} />);

  const switchControl = screen.getByRole("switch", { name: "6529" });
  switchControl.focus();
  await user.keyboard("{Enter}");

  expect(setIsOn).toHaveBeenCalledTimes(1);
  expect(setIsOn).toHaveBeenCalledWith(false);
});
