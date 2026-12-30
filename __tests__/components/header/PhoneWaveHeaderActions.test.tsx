import { act, render, screen } from "@testing-library/react";
import { HeaderDropActionButton } from "@/components/header/PhoneWaveHeaderActions";

jest.mock(
  "@/components/brain/my-stream/tabs/MyStreamWaveCreateActionsMenu",
  () => ({
    useWaveCreateMenuActions: jest.fn(),
  })
);
jest.mock(
  "@/components/header/header-search/HeaderSearchButton",
  () => () => null
);
jest.mock("@/contexts/WaveInformationContext", () => ({
  useWaveInformation: jest.fn(),
}));

describe("Phone Main Stage deadline", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("changes the tooltip and accessible description while the action stays mounted", () => {
    jest.useFakeTimers();
    const minute = 60_000;
    const action = {
      waveId: "main-stage",
      canOpen: true,
      label: "Submit your work",
      compactLabel: "Submit",
      restrictionMessage: null,
      submissionEndTime: Date.now() + 65 * minute,
      onOpen: jest.fn(),
    };
    render(<HeaderDropActionButton action={action} compactSubmit />);
    const button = screen.getByRole("button", { name: "Submit" });
    expect(button).toHaveAccessibleDescription(/in a few hours/);
    expect(button).toHaveAttribute(
      "title",
      expect.stringContaining("in a few hours")
    );

    act(() => {
      jest.advanceTimersByTime(6 * minute);
    });
    expect(button).toHaveAccessibleDescription(/less than an hour/);
    expect(button).toHaveAttribute(
      "title",
      expect.stringContaining("less than an hour")
    );

    act(() => {
      jest.advanceTimersByTime(59 * minute);
    });
    expect(button).not.toHaveAttribute("aria-describedby");
    expect(button).toHaveAttribute("title", action.label);
    expect(action.onOpen).not.toHaveBeenCalled();
  });
});
