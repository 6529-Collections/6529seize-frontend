import { act, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import React from "react";
import TimePicker from "@/components/common/TimePicker";

describe("TimePicker", () => {
  it("labels hour and minute inputs for accessibility", () => {
    const onChange = jest.fn();
    render(<TimePicker hours={9} minutes={15} onTimeChange={onChange} />);

    const hoursInput = screen.getByLabelText("Hours");
    const minutesInput = screen.getByLabelText("Minutes");

    fireEvent.change(hoursInput, { target: { value: "10" } });
    expect(onChange).toHaveBeenCalledWith(10, 15);

    fireEvent.change(minutesInput, { target: { value: "45" } });
    expect(onChange).toHaveBeenCalledWith(9, 45);
  });

  it.each([
    ["Hours", "0"],
    ["Hours", "13"],
    ["Hours", "68"],
    ["Hours", "1e1"],
    ["Minutes", "-1"],
    ["Minutes", "60"],
    ["Minutes", "5.5"],
    ["Minutes", "5930"],
  ])("rejects invalid %s value %s and restores on blur", (name, value) => {
    const onChange = jest.fn();
    render(<TimePicker hours={18} minutes={59} onTimeChange={onChange} />);
    const field = screen.getByLabelText(name);
    fireEvent.change(field, { target: { value } });
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveAttribute("aria-invalid", "true");
    const hint =
      name === "Hours"
        ? "Hours Enter a whole number between 1 and 12."
        : "Minutes Enter a whole number between 0 and 59.";
    expect(field).toHaveAccessibleDescription(hint);
    const status = screen.getByRole("status");
    expect(status).toBeVisible();
    expect(status).toHaveTextContent(hint);
    fireEvent.blur(field);
    expect(field).toHaveValue(name === "Hours" ? 6 : 59);
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(status).toHaveTextContent("Current value: 6:59 PM");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("accepts a two-digit hour even when the first digit is before minTime", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <TimePicker
        hours={23}
        minutes={59}
        minTime={{ hours: 21, minutes: 0 }}
        onTimeChange={onChange}
      />
    );
    const input = screen.getByLabelText("Hours");
    await user.clear(input);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    await user.keyboard("1");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(status).toBeEmptyDOMElement();
    await user.keyboard("0");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(22, 59);
  });

  it("explains an early minute and clears the message when corrected", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <TimePicker
        hours={9}
        minutes={45}
        minTime={{ hours: 9, minutes: 30 }}
        onTimeChange={onChange}
      />
    );
    const minutes = screen.getByLabelText("Minutes");
    const hours = screen.getByLabelText("Hours");
    const status = screen.getByRole("status");
    await user.clear(minutes);
    await user.keyboard("29");
    expect(minutes).toHaveFocus();
    expect(minutes).toHaveAttribute("aria-invalid", "true");
    const earliest = "Earliest selectable time is 9:30 AM.";
    expect(status).toHaveTextContent(`Minutes ${earliest}`);
    expect(minutes).toHaveAccessibleDescription(`Minutes ${earliest}`);
    expect(hours).toHaveAccessibleDescription(earliest);
    expect(onChange).not.toHaveBeenCalled();
    await user.clear(minutes);
    await user.keyboard("3");
    expect(status).toBeEmptyDOMElement();
    expect(minutes).toHaveAttribute("aria-invalid", "false");
    await user.keyboard("0");
    expect(onChange).toHaveBeenCalledWith(9, 30);
    expect(minutes).toHaveAccessibleDescription(earliest);
    expect(status).toBeEmptyDOMElement();
  });

  it.each([
    [9, 0],
    [21, 12],
  ])("converts 12 in the selected period at hour %i", (hours, expected) => {
    const onChange = jest.fn();
    render(<TimePicker hours={hours} minutes={0} onTimeChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Hours"), {
      target: { value: "12" },
    });
    expect(onChange).toHaveBeenCalledWith(expected, 0);
  });

  it("localizes periods and presets without shifting the selected wall time", async () => {
    await loadLocaleMessages("ja-JP");
    const onChange = jest.fn();
    render(
      <TimePicker
        hours={9}
        minutes={30}
        onTimeChange={onChange}
        minTime={{ hours: 9, minutes: 30 }}
      />
    );
    try {
      act(() => saveLanguagePreference("ja-JP"));
      expect(screen.getByText("午前")).toBeInTheDocument();
      const period = screen.getByRole("button", { name: /^午前 · / });
      expect(period).toHaveAccessibleDescription("午前");
      expect(period).toHaveAttribute("type", "button");
      expect(screen.getByText("午前9時")).toBeDisabled();
      const description = t("ja-JP", "interface.timePickerEarliest", {
        time: "午前9:30",
      });
      expect(screen.getByText(description)).toBeInTheDocument();
      const hours = screen.getByLabelText(
        t("ja-JP", "dateControls.timePicker.hoursLabel")
      );
      fireEvent.change(hours, { target: { value: "13" } });
      const hint = t("ja-JP", "competitions.voteRange", {
        min: "1",
        max: "12",
      });
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(hint);
      expect(hours).toHaveAccessibleDescription(
        `${t("ja-JP", "dateControls.timePicker.hoursLabel")} ${hint} ${description}`
      );
      fireEvent.blur(hours);
      expect(status).toHaveTextContent(
        t("ja-JP", "waves.create.dropdown.currentValue", { value: "午前9:30" })
      );
      fireEvent.click(screen.getByText("午後11:59"));
      expect(status).toBeEmptyDOMElement();
      expect(onChange).toHaveBeenCalledWith(23, 59);
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("toggles am/pm respecting minTime", () => {
    const onChange = jest.fn();
    render(
      <TimePicker
        hours={9}
        minutes={0}
        onTimeChange={onChange}
        minTime={{ hours: 8, minutes: 0 }}
      />
    );
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent(
      "9 AM"
    );
    fireEvent.click(screen.getByRole("button", { name: "Toggle AM/PM" }));
    expect(onChange).toHaveBeenCalledWith(21, 0);
  });

  it("describes minimum time and disables earlier quick options", () => {
    const onChange = jest.fn();
    render(
      <TimePicker
        hours={9}
        minutes={0}
        onTimeChange={onChange}
        minTime={{ hours: 9, minutes: 30 }}
      />
    );

    const hoursInput = screen.getByLabelText("Hours");
    const minutesInput = screen.getByLabelText("Minutes");

    const describedBy = hoursInput.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();

    const description = document.getElementById(describedBy ?? "");
    expect(description).not.toBeNull();
    expect(description).toHaveTextContent(
      "Earliest selectable time is 9:30 AM."
    );

    expect(minutesInput.getAttribute("aria-describedby")).toBe(describedBy);

    const early = screen.getByText("9 AM") as HTMLButtonElement;
    const later = screen.getByText("12 PM");
    expect(early).toBeDisabled();
    fireEvent.click(later);
    expect(onChange).toHaveBeenCalledWith(12, 0);
  });
});
