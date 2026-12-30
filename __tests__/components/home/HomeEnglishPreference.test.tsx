import HeroHeader from "@/components/home/hero/HeroHeader";
import HomePageTextSection from "@/components/home/HomePageTextSection";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { getLanguagePreference } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";

const us = {
  title: "A peer-to-peer protocol for network organizations",
  description:
    "Decentralized, permissionless, and global. Anyone can fund, build, and coordinate network-scaled organizations or public goods.",
  statement:
    "We're extending what Bitcoin and Ethereum proved for money and code to human coordination itself, so any activity can be organized permissionlessly.",
};
const uk = {
  title: "A peer-to-peer protocol for network organisations",
  description:
    "Decentralised, permissionless, and global. Anyone can fund, build, and coordinate network-scaled organisations or public goods.",
  statement:
    "We're extending what Bitcoin and Ethereum proved for money and code to human coordination itself, so any activity can be organised permissionlessly.",
};

it("switches the existing homepage from US to UK English and back", () => {
  const previous = getLanguagePreference();
  try {
    setLanguagePreference("en-US");
    render(
      <>
        <HeroHeader />
        <HomePageTextSection />
      </>
    );
    const heading = screen.getByRole("heading", { level: 1 });
    const statement = screen
      .getByText("human coordination itself,")
      .closest("p");
    const checkCopy = (copy: typeof us) => {
      expect(heading).toHaveAccessibleName(copy.title);
      expect(screen.getByText(copy.description, { exact: true })).toBeVisible();
      expect(statement?.textContent).toBe(copy.statement);
    };
    checkCopy(us);
    act(() => setLanguagePreference("en-GB"));
    checkCopy(uk);
    act(() => setLanguagePreference("en-US"));
    checkCopy(us);
  } finally {
    act(() => setLanguagePreference(previous));
  }
});

it("keeps the matching homepage description in each English dictionary", () => {
  expect(t("en-US", "home.meta.description")).toBe(
    us.title + ". " + us.description
  );
  expect(t("en-GB", "home.meta.description")).toBe(
    uk.title + ". " + uk.description
  );
});
