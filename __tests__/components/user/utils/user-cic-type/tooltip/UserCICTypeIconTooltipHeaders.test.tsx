import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import UserCICTypeIconTooltipHeaders from "@/components/user/utils/user-cic-type/tooltip/UserCICTypeIconTooltipHeaders";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

describe("UserCICTypeIconTooltipHeaders", () => {
  it.each(SUPPORTED_LOCALES)(
    "displays localized header text for %s",
    (locale) => {
      render(<UserCICTypeIconTooltipHeaders locale={locale} />);
      expect(
        screen.getByText(t(locale, "user.cicType.title"))
      ).toBeInTheDocument();
      expect(
        screen.getByText(t(locale, "user.cicType.description"))
      ).toBeInTheDocument();
    }
  );
});
