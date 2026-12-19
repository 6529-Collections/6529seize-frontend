import { fireEvent, render, screen } from "@testing-library/react";
import CreateDropMetadataItem from "@/components/drops/create/utils/metadata/CreateDropMetadataItem";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

it.each(["en-US", "es-ES"] as const)(
  "names each remove control with the original metadata key in %s",
  (locale) => {
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    const onMetadataRemove = jest.fn();
    render(
      <>
        <CreateDropMetadataItem
          item={{ data_key: "Medium", data_value: "Ink" }}
          onMetadataRemove={onMetadataRemove}
        />
        <CreateDropMetadataItem
          item={{ data_key: "Year", data_value: "2026" }}
          onMetadataRemove={onMetadataRemove}
          disabled
        />
      </>
    );

    const remove = t(locale, "common.remove");
    const disabled = screen.getByRole("button", { name: `${remove} Year` });
    expect(disabled).toBeDisabled();
    fireEvent.click(disabled);
    expect(onMetadataRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: `${remove} Medium` }));
    expect(onMetadataRemove).toHaveBeenCalledTimes(1);
    expect(onMetadataRemove).toHaveBeenCalledWith("Medium");
  }
);
