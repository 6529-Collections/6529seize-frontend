import { memo } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  LocalizedRoute,
  usePageLanguage,
  usePageLinkOptions,
} from "@/components/i18n/LocalizedRoute";
import { getRememesBrowseQuery } from "@/components/rememes/rememesRouteParams";
import { getTheMemesDetailHref } from "@/components/the-memes/theMemesRouteParams";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

function DetailLink() {
  const locale = usePageLanguage(DEFAULT_LOCALE);
  const linkOptions = usePageLinkOptions(locale);
  return (
    <a
      href={getTheMemesDetailHref({ id: 42, ...linkOptions })}
      data-explicit-default={linkOptions.keepDefaultLocale}
    >
      {t(locale, "common.cancel")}
    </a>
  );
}

afterEach(() => {
  jest.restoreAllMocks();
  act(() => setLanguagePreference(null));
});

it("keeps SSR independent of local choices and reacts without pinning links", () => {
  jest.spyOn(navigator, "languages", "get").mockReturnValue(["ja-JP"]);
  setLanguagePreference("fr-FR");
  const route = (
    <LocalizedRoute>
      <DetailLink />
    </LocalizedRoute>
  );
  expect(renderToString(route)).toContain('lang="en-US"');
  expect(renderToString(route)).toContain('dir="ltr"');
  const { container } = render(route);
  expect(screen.queryByRole("main")).not.toBeInTheDocument();
  expect(container.firstElementChild).toHaveAttribute("lang", "fr-FR");
  expect(
    screen.getByRole("link", { name: t("fr-FR", "common.cancel") })
  ).toHaveAttribute("href", "/the-memes/42");

  act(() => setLanguagePreference(null));
  expect(container.firstElementChild).toHaveAttribute("lang", "ja-JP");
  expect(
    screen.getByRole("link", { name: t("ja-JP", "common.cancel") })
  ).toHaveAttribute("href", "/the-memes/42");
});

it("preserves explicit routes through preference changes and query updates", () => {
  setLanguagePreference("ko-KR");
  const { container, rerender } = render(
    <LocalizedRoute requestedLocale={["DE-de", "es-ES"]}>
      <DetailLink />
    </LocalizedRoute>
  );
  act(() => setLanguagePreference("fr-FR"));
  expect(container.firstElementChild).toHaveAttribute("lang", "de-DE");
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/the-memes/42?locale=de-DE"
  );

  rerender(
    <LocalizedRoute requestedLocale="en-US">
      <DetailLink />
    </LocalizedRoute>
  );
  expect(container.firstElementChild).toHaveAttribute("lang", "en-US");
  expect(screen.getByRole("link")).toHaveAttribute(
    "data-explicit-default",
    "true"
  );
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/the-memes/42?locale=en-US"
  );
  expect(
    getRememesBrowseQuery({
      locale: "en-US",
      searchParams: { locale: "EN-us" },
      memeId: 42,
    })
  ).toBe("meme_id=42&locale=en-US");

  rerender(
    <LocalizedRoute requestedLocale="ja-JP">
      <DetailLink />
    </LocalizedRoute>
  );
  expect(container.firstElementChild).toHaveAttribute("lang", "fr-FR");
  expect(screen.getByRole("link")).toHaveAttribute("href", "/the-memes/42");
});

const NestedLabel = memo(function NestedLabel() {
  const locale = useBrowserLocale();
  return <button type="button">{t(locale, "common.cancel")}</button>;
});

it("updates memoized descendants while respecting explicit route languages", () => {
  setLanguagePreference("fr-FR");
  const nested = <NestedLabel />;
  const view = render(
    <LocalizedRoute requestedLocale="de-DE">{nested}</LocalizedRoute>
  );
  const button = screen.getByRole("button");
  expect(button).toHaveAccessibleName(t("de-DE", "common.cancel"));
  act(() => setLanguagePreference("ja-JP"));
  expect(button).toHaveAccessibleName(t("de-DE", "common.cancel"));

  view.rerender(<LocalizedRoute>{nested}</LocalizedRoute>);
  expect(button).toHaveAccessibleName(t("ja-JP", "common.cancel"));
  act(() => setLanguagePreference("fr-FR"));
  expect(button).toHaveAccessibleName(t("fr-FR", "common.cancel"));

  view.rerender(
    <LocalizedRoute requestedLocale="en-US">{nested}</LocalizedRoute>
  );
  expect(button).toHaveAccessibleName(t("en-US", "common.cancel"));
});
