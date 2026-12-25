import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaveSettingSwitch from "@/components/waves/specs/WaveSettingSwitch";

it.each(["ltr", "rtl"])(
  "moves the checked thumb toward inline end and handles Space in %s",
  async (dir) => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const view = (checked: boolean, disabled = false) => (
      <div dir={dir}>
        <WaveSettingSwitch
          label="Chat"
          checked={checked}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
    );
    const { rerender } = render(view(false));
    const toggle = screen.getByRole("switch", { name: "Chat" });
    const thumb = () => toggle.querySelector('[aria-hidden="true"] > span');
    expect(toggle).toHaveClass("tw-text-start");
    expect(toggle).not.toBeChecked();
    expect(thumb()).toHaveClass("tw-translate-x-0");

    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(view(true));
    expect(toggle).toBeChecked();
    expect(thumb()).toHaveClass(
      "tw-translate-x-5",
      "rtl:-tw-translate-x-5",
      "motion-reduce:tw-transition-none"
    );

    rerender(view(true, true));
    expect(toggle).toBeDisabled();
    await user.click(toggle);
    expect(onChange).toHaveBeenCalledTimes(1);
  }
);
