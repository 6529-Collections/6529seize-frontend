import { CreateWaveOutcomeType } from "@/types/waves.types";
import { loadLocaleMessages } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateWaveOutcomesRowRepApprove from "@/components/waves/create-wave/outcomes/winners/rows/rep/CreateWaveOutcomesRowRepApprove";

const outcome = {
  type: CreateWaveOutcomeType.REP,
  title: null,
  winnersConfig: null,
  category: "Cat",
  credit: 10,
};

describe("CreateWaveOutcomesRowRepApprove", () => {
  const removeOutcome = jest.fn();

  it("displays outcome data and handles remove", async () => {
    const user = userEvent.setup();
    render(
      <CreateWaveOutcomesRowRepApprove
        outcome={outcome}
        removeOutcome={removeOutcome}
      />
    );

    expect(screen.getByText("Cat")).toBeInTheDocument();
    expect(screen.getByText("10 Rep")).toBeInTheDocument();
    expect(screen.queryByText(/Max winners/i)).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Remove"));
    expect(removeOutcome).toHaveBeenCalled();
  });
});

it("shows the compact REP amount in Japanese", async () => {
  await loadLocaleMessages("ja-JP");
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["ja-JP"]);
  try {
    render(
      <CreateWaveOutcomesRowRepApprove
        outcome={{ ...outcome, credit: 12500 }}
        removeOutcome={jest.fn()}
      />
    );
    expect(screen.getByText("1.3万 Rep")).toBeInTheDocument();
  } finally {
    languages.mockRestore();
  }
});
