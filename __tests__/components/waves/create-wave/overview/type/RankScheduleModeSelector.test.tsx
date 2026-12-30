import { loadLocaleMessages, t } from "@/i18n/messages";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RankScheduleModeSelector from "@/components/waves/create-wave/overview/type/RankScheduleModeSelector";

describe("RankScheduleModeSelector", () => {
  it.each(MESSAGE_LOCALES)(
    "keeps localized schedule labels and mode values aligned in %s",
    async (locale) => {
      await loadLocaleMessages(locale);
      const languages = jest
        .spyOn(navigator, "languages", "get")
        .mockReturnValue([locale]);
      try {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<RankScheduleModeSelector ongoingRanking onChange={onChange} />);
        const perpetual = t(
          locale,
          "waves.create.rank.mode.perpetualRanking.title"
        );
        const announce = t(
          locale,
          "waves.create.rank.mode.announceWinners.title"
        );
        expect(screen.getByRole("radio", { name: perpetual })).toBeChecked();
        expect(screen.getByRole("radio", { name: announce })).not.toBeChecked();
        await user.click(screen.getByText(announce));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(false);
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("renders both modes with announce winners selected by default", () => {
    render(
      <RankScheduleModeSelector ongoingRanking={false} onChange={jest.fn()} />
    );

    expect(
      screen.getByRole("radio", { name: "Announce Winners" })
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Perpetual Ranking" })
    ).not.toBeChecked();
    expect(
      screen.getByText(/winners are announced on a schedule/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/rankings update continuously/i)
    ).toBeInTheDocument();
  });

  it("reflects the perpetual selection", () => {
    render(<RankScheduleModeSelector ongoingRanking onChange={jest.fn()} />);

    expect(
      screen.getByRole("radio", { name: "Perpetual Ranking" })
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Announce Winners" })
    ).not.toBeChecked();
  });

  it("emits the mode change", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <RankScheduleModeSelector ongoingRanking={false} onChange={onChange} />
    );

    await user.click(screen.getByText("Perpetual Ranking"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("does not emit when re-selecting the active mode", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <RankScheduleModeSelector ongoingRanking={false} onChange={onChange} />
    );

    await user.click(screen.getByText("Announce Winners"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
