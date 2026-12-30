import { useTimeSelection } from "@/components/utils/time/useTimeSelection";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import CommonTimeSelect from "@/components/utils/time/CommonTimeSelect";

jest.mock("@/components/utils/input/CommonInput", () => ({
  __esModule: true,
  default: ({ value, onChange }: any) => (
    <input
      data-testid="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

jest.mock("@/components/utils/select/dropdown/CommonDropdown", () => ({
  __esModule: true,
  default: ({ items, activeItem, setSelected }: any) => (
    <select
      data-testid="dropdown"
      value={activeItem}
      onChange={(e) => setSelected(e.target.value)}
    >
      {items.map((i: any) => (
        <option key={i.key} value={i.value}>
          {i.label}
        </option>
      ))}
    </select>
  ),
}));

function Harness({
  currentTime,
  inline = false,
  mode,
}: Readonly<{
  currentTime: number | null;
  inline?: boolean;
  mode?: TimeMode;
}>) {
  const { input } = useTimeSelection(currentTime, mode);
  return (
    <>
      <CommonTimeSelect {...input} inline={inline} />
      <output data-testid="expiry">{input.expiryMillis}</output>
    </>
  );
}
const expiry = () => Number(screen.getByTestId("expiry").textContent);

describe("CommonTimeSelect", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2024-01-01T00:00:00Z"));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("initializes value from currentTime", () => {
    const currentTime = Date.now() + 3 * 3600 * 1000;
    render(<Harness currentTime={currentTime} />);
    expect((screen.getByTestId("input") as HTMLInputElement).value).toBe("3");
    expect(expiry()).toBe(currentTime);
  });

  it("updates millis when value and mode change", () => {
    render(<Harness currentTime={null} />);

    fireEvent.change(screen.getByTestId("input"), { target: { value: "2" } });
    expect(expiry()).toBe(Date.now() + 2 * 3600 * 1000);

    fireEvent.change(screen.getByTestId("dropdown"), {
      target: { value: "DAYS" },
    });
    fireEvent.change(screen.getByTestId("input"), { target: { value: "1" } });
    expect(expiry()).toBe(Date.now() + 24 * 3600 * 1000);
  });

  it("uses the unit selected in the sheet without changing the numeric input", () => {
    const { rerender } = render(
      <Harness currentTime={null} mode={TimeMode.HOURS} />
    );
    fireEvent.change(screen.getByTestId("input"), { target: { value: "2" } });
    rerender(<Harness currentTime={null} mode={TimeMode.MINUTES} />);
    expect(expiry()).toBe(Date.now() + 120000);
    expect(screen.getByTestId("input")).toHaveValue("2");
  });
  it("shows inline expiration", () => {
    render(<Harness currentTime={null} inline />);
    expect(screen.getByText("Expires At:")).toBeInTheDocument();
  });
});
