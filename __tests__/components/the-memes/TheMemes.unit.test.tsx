import VolumeTypeDropdown from "@/components/the-memes/VolumeTypeDropdown";
import { VolumeType } from "@/entities/INFT";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("TheMemes helpers", () => {
  it("VolumeTypeDropdown triggers callbacks", async () => {
    const user = userEvent.setup();
    const setVol = jest.fn();
    const setSort = jest.fn();
    render(
      <VolumeTypeDropdown
        isVolumeSort={false}
        selectedVolumeSort={VolumeType.ALL_TIME}
        setVolumeType={setVol}
        setVolumeSort={setSort}
      />
    );
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText(VolumeType.DAYS_7));
    expect(setVol).toHaveBeenCalledWith(VolumeType.DAYS_7);
    expect(setSort).toHaveBeenCalled();
  });

  it("lets both parts of the responsive Volume control wrap within the strip", () => {
    render(
      <VolumeTypeDropdown
        isVolumeSort={true}
        selectedVolumeSort={VolumeType.ALL_TIME}
        setVolumeType={jest.fn()}
        setVolumeSort={jest.fn()}
        locale="ar"
      />
    );
    const button = screen.getByRole("button", { name: /^حجم التداول:/ });
    expect(screen.getByTestId("dropdown")).toHaveClass(
      "tw-min-w-0",
      "tw-max-w-full"
    );
    expect(button).toHaveClass("tw-max-w-full");
    for (const part of ["حجم التداول:", "كل الأوقات"]) {
      expect(screen.getByText(part)).toHaveClass(
        "tw-min-w-0",
        "tw-whitespace-normal",
        "[overflow-wrap:anywhere]"
      );
    }
  });

  it("VolumeTypeDropdown uses collection filter trigger styling", () => {
    render(
      <VolumeTypeDropdown
        isVolumeSort={true}
        selectedVolumeSort={VolumeType.ALL_TIME}
        setVolumeType={jest.fn()}
        setVolumeSort={jest.fn()}
      />
    );
    const button = screen.getByRole("button", {
      name: `Volume: ${VolumeType.ALL_TIME}`,
    });
    expect(screen.getByText("Volume:")).not.toHaveClass("tw-uppercase");
    expect(button).toHaveClass("focus-visible:tw-outline-primary-400");
    expect(button).toHaveClass("focus-visible:tw-outline-offset-2");
  });
});
