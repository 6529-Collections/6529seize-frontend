import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import DecisionsFirst from "@/components/waves/create-wave/dates/DecisionsFirst";

jest.mock("@/components/utils/calendar/CommonCalendar", () => () => null);

function Schedule({ onChange }: { readonly onChange: (time: number) => void }) {
  const [time, setTime] = useState(() =>
    new Date(2026, 0, 15, 23, 59).getTime()
  );
  return (
    <DecisionsFirst
      firstDecisionTime={time}
      setFirstDecisionTime={(next) => {
        onChange(next);
        setTime(next);
      }}
      minTimestamp={null}
    />
  );
}

it("keeps the first announcement on the selected day while retyping the hour", async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(<Schedule onChange={onChange} />);
  const hours = screen.getByLabelText("Hours");
  const minutes = screen.getByLabelText("Minutes");
  await user.click(hours);
  await user.keyboard("{End}{Backspace}{Backspace}");
  expect(hours).toHaveValue(null);
  expect(hours).toHaveAttribute("aria-invalid", "false");
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();
  await user.keyboard("8");
  expect(hours).toHaveValue(8);
  expect(onChange).toHaveBeenLastCalledWith(
    new Date(2026, 0, 15, 20, 59).getTime()
  );
  expect(
    screen.getByRole("button", { name: "Toggle AM/PM" })
  ).toHaveAccessibleDescription("PM");

  onChange.mockClear();
  await user.click(minutes);
  await user.keyboard("{End}30");
  expect(minutes).toHaveAttribute("aria-invalid", "true");
  expect(minutes).toHaveAccessibleDescription(
    "Minutes Enter a whole number between 0 and 59."
  );
  await user.tab();
  expect(screen.getByRole("button", { name: "Toggle AM/PM" })).toHaveFocus();
  expect(minutes).toHaveValue(59);
  expect(status).toHaveTextContent("Current value: 8:59 PM");
  expect(onChange).not.toHaveBeenCalled();
});
