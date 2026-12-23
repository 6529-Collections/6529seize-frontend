import { render } from "@testing-library/react";
import {
  SquiggleEther,
  SquiggleTime,
} from "@/app/museum/network/series/_squiggle/SquiggleValues";
import {
  ether,
  monthYear,
  shortDay,
} from "@/app/museum/network/series/_squiggle/numbers/numbersText";
import { TypesRoom } from "@/app/museum/network/series/_squiggle/types/TypesRoom";
import { MuseumTime } from "@/components/museum/catalogue/MuseumLanguage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { etherFromWei, unixTime } from "@/lib/museum/squiggle/format";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));

const iso = "2021-01-01T00:04:05Z";
const unix = Date.parse(iso) / 1000;
const wei = "1234000000000000000001";

describe("Squiggle display values", () => {
  it("keeps the Museum's English order, exact prices and UTC midnight", () => {
    expect(shortDay(unix)).toBe("1 Jan");
    expect(shortDay(unix, true)).toBe("1 Jan 2021");
    expect(monthYear(unix)).toBe("January 2021");
    expect(ether(wei)).toBe("1234.000000000000000001 ETH");
    expect(unixTime(unix)).toBe("00:04:05 UTC");
  });

  it.each(MESSAGE_LOCALES.filter((locale) => locale !== "en-US"))(
    "formats each chart caption as one UTC date in %s",
    (locale) => {
      const date = (options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat(locale, {
          ...options,
          timeZone: "UTC",
        }).format(unix * 1000);
      expect(shortDay(unix, false, locale)).toBe(
        date({ day: "numeric", month: "short" })
      );
      expect(shortDay(unix, true, locale)).toBe(
        date({ day: "numeric", month: "short", year: "numeric" })
      );
      expect(monthYear(unix, locale)).toBe(
        date({ month: "long", year: "numeric" })
      );
    }
  );

  it("spells the trait count only in English", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    const { container, rerender } = render(<TypesRoom facts={[]} />);
    const intro = () => container.querySelector("#names + p")?.textContent;
    expect(intro()).toContain("thirty-seven");
    jest.mocked(useBrowserLocale).mockReturnValue("bn-BD");
    rerender(<TypesRoom facts={[]} />);
    expect(intro()).toContain("৩৭");
    expect(intro()).not.toContain("thirty-seven");
  });

  it("keeps the last wei in the price and decimal components", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    const { container } = render(<SquiggleEther amount={etherFromWei(wei)} />);
    expect(container.textContent).toBe("1.234,000000000000000001");
    expect(etherFromWei(wei, "de-DE")).toBe(container.textContent);
    expect(etherFromWei("1", "fr-FR")).toBe("0,000000000000000001");
    expect(etherFromWei(wei, "bn-BD")).toBe("১,২৩৪.০০০০০০০০০০০০০০০০০১");
  });

  it("keeps minute and second precision separate in a localized UTC clock", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("bn-BD");
    const { container } = render(
      <>
        <SquiggleTime unix={unix} />|<SquiggleTime unix={unix} inUtcColumn />|
        <MuseumTime iso={iso} />
      </>
    );
    expect(container.textContent).toBe("০০:০৪:০৫ UTC|০০:০৪:০৫|০০:০৪");
  });
});
