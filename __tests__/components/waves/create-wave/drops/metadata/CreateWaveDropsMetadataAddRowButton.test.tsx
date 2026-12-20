import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateWaveDropsMetadataAddRowButton from "@/components/waves/create-wave/drops/metadata/CreateWaveDropsMetadataAddRowButton";

describe("CreateWaveDropsMetadataAddRowButton", () => {
  it('renders "Add" when no items and calls handler', async () => {
    const cb = jest.fn();
    render(
      <CreateWaveDropsMetadataAddRowButton itemsCount={0} onAddNewRow={cb} />
    );
    expect(screen.getByText("Add")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button"));
    expect(cb).toHaveBeenCalled();
  });

  it('renders "Add more" when items exist', () => {
    const cb = jest.fn();
    render(
      <CreateWaveDropsMetadataAddRowButton itemsCount={2} onAddNewRow={cb} />
    );
    expect(screen.getByText("Add more")).toBeInTheDocument();
  });

  it("keeps focus on the translated button as metadata rows are added", async () => {
    const user = userEvent.setup();
    const add = jest.fn();
    const view = render(
      <CreateWaveDropsMetadataAddRowButton itemsCount={0} onAddNewRow={add} />
    );
    try {
      act(() => saveLanguagePreference("de-DE"));
      const button = screen.getByRole("button", {
        name: t("de-DE", "common.add"),
      });
      await user.tab();
      expect(button).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(add).toHaveBeenCalledTimes(1);
      view.rerender(
        <CreateWaveDropsMetadataAddRowButton itemsCount={1} onAddNewRow={add} />
      );
      expect(button).toHaveFocus();
      expect(button).toHaveAccessibleName(
        t("de-DE", "waveCreationSettings.metadata.addMore")
      );
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });
});
