import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  setLanguagePreference,
  useLanguagePreference,
} from "@/hooks/useLanguagePreference";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { loadLocaleMessages, t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));
jest.mock("@/hooks/useLanguagePreference", () => ({
  useLanguagePreference: jest.fn(),
  setLanguagePreference: jest.fn(),
}));

const automatic = "Automatic (browser language)";

beforeEach(() => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  jest.mocked(useLanguagePreference).mockReturnValue(null);
  jest.mocked(setLanguagePreference).mockClear();
});

it("offers automatic and every supported language with its own name and script", async () => {
  const user = userEvent.setup();
  render(<LanguageSelector />);
  const button = screen.getByRole("button", {
    name: "Language English (US)",
  });
  expect(button).toHaveAccessibleDescription(automatic);
  await user.click(button);
  const list = within(await screen.findByRole("listbox"));
  expect(list.getAllByRole("option")).toHaveLength(MESSAGE_LOCALES.length + 1);
  expect(list.getByRole("option", { selected: true })).toHaveAccessibleName(
    automatic
  );
  for (const locale of MESSAGE_LOCALES) {
    const option = list
      .getAllByRole("option")
      .find((item) => item.dataset.languageOption === locale);
    expect(option).toHaveAttribute("lang", locale);
    expect(option).toHaveAccessibleName();
  }
  for (const name of [
    "English (UK)",
    "Português (Brasil)",
    "简体中文",
    "繁體中文",
  ]) {
    expect(list.getByRole("option", { name })).toBeVisible();
  }
  await user.click(list.getByRole("option", { name: "繁體中文" }));
  expect(setLanguagePreference).toHaveBeenCalledWith("zh-Hant");
  await waitFor(() => expect(button).toHaveFocus());
});

it("opens from the keyboard and returns to automatic without choosing a fixed language", async () => {
  jest.mocked(useLanguagePreference).mockReturnValue("en-US");
  const user = userEvent.setup();
  render(<LanguageSelector compact />);
  const button = screen.getByRole("button", { name: "Language English (US)" });
  expect(button).not.toHaveAccessibleDescription(automatic);
  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard("{Enter}");
  const list = within(await screen.findByRole("listbox"));
  expect(list.getByRole("option", { selected: true })).toHaveAccessibleName(
    "English (US)"
  );
  await user.keyboard("{Home}{Enter}");
  expect(setLanguagePreference).toHaveBeenCalledTimes(1);
  expect(setLanguagePreference).toHaveBeenCalledWith(null);
  await waitFor(() => expect(button).toHaveFocus());
});

it("dismisses the list on Escape without closing the drawer or applying a change", async () => {
  const user = userEvent.setup();
  const onEscape = jest.fn();
  render(
    <div
      onKeyDown={(event) => {
        if (event.key === "Escape") onEscape();
      }}
    >
      <LanguageSelector />
    </div>
  );
  const button = screen.getByRole("button");
  await user.click(button);
  await screen.findByRole("listbox");
  await user.keyboard("{ArrowDown}{Escape}");
  await waitFor(() => expect(button).toHaveFocus());
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(onEscape).not.toHaveBeenCalled();
  expect(setLanguagePreference).not.toHaveBeenCalled();
});

it("reflects a changed preference and translated labels without losing focus", async () => {
  await loadLocaleMessages("fr-FR");
  const user = userEvent.setup();
  const { rerender } = render(<LanguageSelector />);
  const button = screen.getByRole("button");
  await user.click(button);
  await user.click(await screen.findByRole("option", { name: "Français" }));
  expect(setLanguagePreference).toHaveBeenCalledWith("fr-FR");
  await waitFor(() => expect(button).toHaveFocus());
  jest.mocked(useLanguagePreference).mockReturnValue("fr-FR");
  jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
  rerender(<LanguageSelector />);
  expect(button).toHaveAccessibleName(
    `${t("fr-FR", "languageSelector.label")} Français`
  );
  expect(button).toHaveAttribute("lang", "fr-FR");
  expect(button).toHaveFocus();
  await user.click(button);
  expect(
    await screen.findByRole("option", { selected: true })
  ).toHaveAccessibleName("Français");
  expect(
    screen.getByRole("option", {
      name: t("fr-FR", "languageSelector.automatic"),
    })
  ).toBeInTheDocument();
});

it("keeps an inactive startup control disabled", async () => {
  const user = userEvent.setup();
  render(<LanguageSelector disabled />);
  const button = screen.getByRole("button");
  expect(button).toBeDisabled();
  await user.click(button);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(setLanguagePreference).not.toHaveBeenCalled();
});
