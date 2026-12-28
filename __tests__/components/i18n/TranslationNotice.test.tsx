import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TranslationNotice from "@/components/i18n/TranslationNotice";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";
jest.mock("@/hooks/useLanguagePreference", () => ({
  setLanguagePreference: jest.fn(),
}));

it.each(["en-US", "en-GB"] as const)(
  "omits the translation trigger in %s",
  (locale) => {
    const { container } = render(<TranslationNotice locale={locale} />);
    expect(container).toBeEmptyDOMElement();
  }
);
it.each([false, true])(
  "keeps the translated warning closed until requested (compact %s)",
  async (compact) => {
    jest.mocked(setLanguagePreference).mockClear();
    const user = userEvent.setup();
    const locale = "fr-FR";
    const title = t(locale, "languageNotice.title");
    render(
      <header>
        <a href="/">6529</a>
        <TranslationNotice locale={locale} compact={compact} />
      </header>
    );
    const trigger = screen.getByRole("button", { name: title });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    trigger.focus();
    await user.keyboard("{Enter}");
    const panel = await screen.findByRole("dialog", { name: title });
    expect(panel).toHaveAccessibleDescription(
      t(locale, "languageNotice.warning")
    );
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(setLanguagePreference).not.toHaveBeenCalled();
    await user.click(trigger);
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: t(locale, "languageNotice.english"),
      })
    );
    expect(setLanguagePreference).toHaveBeenCalledWith("en-US");
    expect(screen.getByRole("link")).toHaveFocus();
  }
);
