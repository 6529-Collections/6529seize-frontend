import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import {
  useBrowserLocale,
  useBrowserLocaleLoad,
} from "@/hooks/useBrowserLocale";
import {
  setLanguagePreference,
  useLanguagePreference,
} from "@/hooks/useLanguagePreference";
import { LANGUAGE_FLAGS_URL } from "@/i18n/languageFlags";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { loadLocaleMessages, t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
  useBrowserLocaleLoad: jest.fn(),
}));
jest.mock("@/hooks/useLanguagePreference", () => ({
  useLanguagePreference: jest.fn(),
  setLanguagePreference: jest.fn(),
}));

const automatic = "Automatic (browser language)";

function optionOrder() {
  return screen
    .getAllByRole("option")
    .map((row) => row.getAttribute("data-language-option"));
}

beforeEach(() => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  jest.mocked(useBrowserLocaleLoad).mockReturnValue(null);
  jest.mocked(useLanguagePreference).mockReturnValue(null);
  jest.mocked(setLanguagePreference).mockClear();
});

it("lets a long language name wrap in the expanded control", async () => {
  await loadLocaleMessages("pt-BR");
  jest.mocked(useBrowserLocale).mockReturnValue("pt-BR");
  jest.mocked(useLanguagePreference).mockReturnValue("pt-BR");
  render(<LanguageSelector />);
  const button = screen.getByRole("button", {
    name: `${t("pt-BR", "languageSelector.label")} Português (Brasil) ${t("pt-BR", "languageSelector.betaBadge")}`,
  });
  const language = within(button).getByText("Português (Brasil)");
  expect(language).toHaveClass("tw-break-words");
  expect(language).not.toHaveClass("tw-truncate");
});

it("offers automatic and every supported language with its own name and script", async () => {
  const user = userEvent.setup();
  render(<LanguageSelector />);
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
  expect(button).toHaveAccessibleDescription(automatic);
  await user.click(button);
  const list = within(await screen.findByRole("listbox"));
  const options = list.getAllByRole("option");
  expect(options).toHaveLength(MESSAGE_LOCALES.length + 1);
  expect(
    options
      .filter((option) => option.querySelector("[data-language-divider]"))
      .map((option) => option.getAttribute("data-language-option"))
  ).toEqual([
    "el-GR",
    "bg-BG",
    "ka-GE",
    "hy-AM",
    "he-IL",
    "ur-PK",
    "ne-NP",
    "as-IN",
    "pa-Guru-IN",
    "gu-IN",
    "or-IN",
    "ta-IN",
    "te-IN",
    "kn-IN",
    "ml-IN",
    "si-LK",
    "th-TH",
    "lo-LA",
    "my-MM",
    "ko-KR",
    "ja-JP",
    "zh-Hans",
  ]);
  // The displayed names put Bahasa Melayu under B and Čeština under C.
  expect(optionOrder()).toEqual([
    "auto",
    "af-ZA",
    "az-Latn-AZ",
    "id-ID",
    "ms-MY",
    "jv-ID",
    "bs-Latn-BA",
    "ca-ES",
    "cs-CZ",
    "cy-GB",
    "da-DK",
    "de-DE",
    "et-EE",
    "en-GB",
    "en-US",
    "es-ES",
    "eu-ES",
    "fil-PH",
    "fr-FR",
    "gl-ES",
    "hr-HR",
    "zu-ZA",
    "is-IS",
    "it-IT",
    "sw-KE",
    "lv-LV",
    "lt-LT",
    "hu-HU",
    "mt-MT",
    "nl-NL",
    "nb-NO",
    "uz-Latn-UZ",
    "pl-PL",
    "pt-BR",
    "ro-RO",
    "sq-AL",
    "sk-SK",
    "sl-SI",
    "fi-FI",
    "sv-SE",
    "vi-VN",
    "tr-TR",
    "el-GR",
    "bg-BG",
    "ky-KG",
    "kk-Cyrl-KZ",
    "mk-MK",
    "mn-Cyrl-MN",
    "ru-RU",
    "sr-Cyrl-RS",
    "uk-UA",
    "ka-GE",
    "hy-AM",
    "he-IL",
    "ur-PK",
    "ar",
    "fa-IR",
    "ne-NP",
    "mr-IN",
    "hi-IN",
    "as-IN",
    "bn-BD",
    "pa-Guru-IN",
    "gu-IN",
    "or-IN",
    "ta-IN",
    "te-IN",
    "kn-IN",
    "ml-IN",
    "si-LK",
    "th-TH",
    "lo-LA",
    "my-MM",
    "ko-KR",
    "ja-JP",
    "zh-Hans",
    "zh-Hant",
  ]);
  expect(list.getByRole("option", { selected: true })).toHaveAccessibleName(
    automatic
  );
  for (const locale of MESSAGE_LOCALES) {
    const option = options.find(
      (item) => item.getAttribute("data-language-option") === locale
    );
    expect(option).toHaveAttribute("lang", locale);
    expect(option?.querySelector("bdi")).toHaveAttribute(
      "dir",
      ["ar", "fa-IR", "he-IL", "ur-PK"].includes(locale) ? "rtl" : "ltr"
    );
    expect(option?.querySelector("svg use")).toHaveAttribute(
      "href",
      `${LANGUAGE_FLAGS_URL}#${locale}`
    );
    expect(option).toHaveAccessibleName();
    expect(
      option?.querySelector("svg[aria-hidden=true]")?.childElementCount
    ).toBeGreaterThan(0);
  }
  for (const name of [
    "English (UK)",
    "Português (Brasil)",
    "简体中文",
    "繁體中文",
    "हिन्दी",
    "ਪੰਜਾਬੀ",
    "Oʻzbekcha",
    "Cymraeg",
    "Euskara",
    "Lietuvių",
    "Norsk bokmål",
    "Монгол",
    "தமிழ்",
    "فارسی",
    "العربية",
    "עברית",
    "اردو",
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
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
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

it("reopens with Enter after a mouse click and Escape", async () => {
  jest.mocked(useLanguagePreference).mockReturnValue("en-US");
  const user = userEvent.setup();
  const onArrowDown = jest.fn();
  render(
    <div
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") onArrowDown();
      }}
    >
      <LanguageSelector compact />
    </div>
  );
  const button = screen.getByRole("button");
  await user.click(button);
  await screen.findByRole("listbox");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(button).toHaveFocus());
  expect(screen.queryByRole("listbox")).toBeNull();

  await user.keyboard("{Enter}");
  const list = await screen.findByRole("listbox");
  const selected = within(list).getByRole("option", { selected: true });
  expect(selected).toHaveAccessibleName("English (US)");
  await waitFor(() =>
    expect(list).toHaveAttribute("aria-activedescendant", selected.id)
  );
  expect(onArrowDown).not.toHaveBeenCalled();
  expect(setLanguagePreference).not.toHaveBeenCalled();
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

it.each([
  ["fr-FR", "Français", "ltr"],
  ["ar", "العربية", "rtl"],
  ["he-IL", "עברית", "rtl"],
  ["ur-PK", "اردو", "rtl"],
] as const)(
  "reflects the %s preference and translated labels without losing focus",
  async (locale, name, direction) => {
    await loadLocaleMessages(locale);
    const user = userEvent.setup();
    const { rerender } = render(<LanguageSelector />);
    const button = screen.getByRole("button");
    await user.click(button);
    const option = await screen.findByRole("option", { name });
    const originalOrder = optionOrder();
    await user.click(option);
    expect(setLanguagePreference).toHaveBeenCalledWith(locale);
    await waitFor(() => expect(button).toHaveFocus());
    jest.mocked(useLanguagePreference).mockReturnValue(locale);
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    rerender(<LanguageSelector />);
    expect(button).toHaveAccessibleName(
      `${t(locale, "languageSelector.label")} ${name} ${t(locale, "languageSelector.betaBadge")}`
    );
    expect(button).toHaveAttribute("lang", locale);
    expect(button).toHaveAttribute("dir", direction);
    expect(button).toHaveFocus();
    await user.click(button);
    expect(
      await screen.findByRole("option", { selected: true })
    ).toHaveAccessibleName(name);
    const list = screen.getByRole("listbox");
    expect(list).toHaveAttribute("lang", locale);
    expect(list).toHaveAttribute("dir", direction);
    expect(optionOrder()).toEqual(originalOrder);
    expect(
      screen.getByRole("option", {
        name: t(locale, "languageSelector.automatic"),
      })
    ).toBeInTheDocument();
  }
);

it("keeps an inactive startup control disabled", async () => {
  const user = userEvent.setup();
  render(<LanguageSelector disabled />);
  const button = screen.getByRole("button");
  expect(button).toBeDisabled();
  await user.click(button);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(setLanguagePreference).not.toHaveBeenCalled();
});

it("keeps the active language checked and announces a delayed choice and its retry", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<LanguageSelector />);
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("aria-live", "polite");

  await user.click(button);
  await user.click(await screen.findByRole("option", { name: "Français" }));
  await waitFor(() => expect(button).toHaveFocus());
  jest.mocked(useLanguagePreference).mockReturnValue("fr-FR");
  jest.mocked(useBrowserLocaleLoad).mockReturnValue({
    target: "fr-FR",
    status: "pending",
  });
  rerender(<LanguageSelector />);
  expect(button).toHaveAccessibleName("Language English (US) Beta");
  expect(status).toHaveTextContent("Français · Loading…");
  expect(button).toHaveAccessibleDescription("Français · Loading…");
  expect(within(status).getByText("Français")).toHaveAttribute("lang", "fr-FR");

  jest.mocked(useBrowserLocaleLoad).mockReturnValue({
    target: "fr-FR",
    status: "failed",
  });
  rerender(<LanguageSelector />);
  expect(status).toHaveTextContent("Français · Unavailable");
  expect(button).toHaveAccessibleDescription("Français · Unavailable");
  expect(button).toHaveAccessibleName("Language English (US) Beta");
  expect(button).toHaveFocus();
  await user.click(button);
  const list = within(await screen.findByRole("listbox"));
  expect(list.getByRole("option", { selected: true })).toHaveAccessibleName(
    "English (US)"
  );
  await user.click(list.getByRole("option", { name: /Français.*Retry/ }));
  expect(setLanguagePreference).toHaveBeenCalledTimes(2);
  expect(setLanguagePreference).toHaveBeenLastCalledWith("fr-FR");
  await waitFor(() => expect(button).toHaveFocus());

  jest.mocked(useBrowserLocaleLoad).mockReturnValue(null);
  jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
  rerender(<LanguageSelector />);
  expect(button).toHaveAccessibleName(/Français/);
  expect(status).toBeEmptyDOMElement();
  expect(button).toHaveFocus();
});

it("keeps Automatic selected while the browser language loads", async () => {
  const user = userEvent.setup();
  jest.mocked(useBrowserLocaleLoad).mockReturnValue({
    status: "pending",
    target: "fr-FR",
  });
  render(<LanguageSelector />);
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
  expect(button).toHaveAccessibleDescription("Français · Loading…");
  await user.click(button);
  expect(
    await screen.findByRole("option", { selected: true })
  ).toHaveAccessibleName(/Automatic.*Loading/);
  expect(setLanguagePreference).not.toHaveBeenCalled();
});

it("retries Automatic in the compact menu without saving a fixed locale", async () => {
  const user = userEvent.setup();
  jest.mocked(useBrowserLocaleLoad).mockReturnValue({
    status: "failed",
    target: "de-DE",
  });
  render(<LanguageSelector compact />);
  const button = screen.getByRole("button", {
    name: "Language English (US) Beta",
  });
  expect(button).toHaveAccessibleDescription("Deutsch · Unavailable");
  await user.click(button);
  const retry = await screen.findByRole("option", {
    name: /Automatic.*Retry/,
  });
  expect(screen.getByRole("option", { selected: true })).toBe(retry);
  await user.click(retry);
  expect(setLanguagePreference).toHaveBeenCalledTimes(1);
  expect(setLanguagePreference).toHaveBeenCalledWith(null);
  await waitFor(() => expect(button).toHaveFocus());
});

it("leaves focus on a different control when the picker mounts", () => {
  render(<button type="button">Next</button>);
  const next = screen.getByRole("button", { name: "Next" });
  next.focus();

  render(<LanguageSelector openOnMount />);

  expect(next).toHaveFocus();
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("provides a flag drawing for each language in the shared image", () => {
  const svg = readFileSync(
    resolve(process.cwd(), "public/language-flags.svg"),
    "utf8"
  );
  const revision = createHash("sha256")
    .update(svg.replace(/\r\n/g, "\n"))
    .digest("hex")
    .slice(0, 12);
  expect(LANGUAGE_FLAGS_URL).toBe(`/language-flags.svg?v=${revision}`);
  const flags = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(flags.querySelectorAll("symbol")).toHaveLength(MESSAGE_LOCALES.length);
  for (const locale of MESSAGE_LOCALES) {
    const symbol = flags.getElementById(locale);
    expect(symbol?.getAttribute("viewBox")).toBe("0 0 24 16");
    expect(symbol?.querySelector("path, circle")).not.toBeNull();
  }
});
