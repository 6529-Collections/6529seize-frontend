import { act, cleanup, render, screen } from "@testing-library/react";
import { CheckBadge } from "@/app/provenance/explore/_components/CheckResult";
import {
  integer,
  pluralKey,
} from "@/app/provenance/explore/_components/explorerText";
import { StepCard } from "@/app/provenance/deploy/wizard/_components/parts";
import CallForm from "@/app/provenance/governance/_components/CallForm";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";

afterEach(() => {
  cleanup();
  saveLanguagePreference(null);
});

it("refreshes the explorer, wizard and governance labels without submitting a call", () => {
  const onAdd = jest.fn();
  render(
    <>
      <CheckBadge state={{ phase: "checking" }} />
      <StepCard id="step" heading="Test" number={1} state="waiting">
        <span />
      </StepCard>
      <CallForm onAdd={onAdd} />
    </>
  );
  expect(
    screen.getByText(t("en-US", "provenance.explorer.check.checking"))
  ).toBeVisible();
  act(() => {
    saveLanguagePreference("fr-FR");
  });
  expect(
    screen.getByText(t("fr-FR", "provenance.explorer.check.checking"))
  ).toBeVisible();
  expect(
    screen.getByText(t("fr-FR", "provenance.wizard.state.waiting"))
  ).toBeVisible();
  expect(
    screen.getByRole("button", {
      name: t("fr-FR", "provenance.governance.form.add"),
    })
  ).toBeVisible();
  expect(onAdd).not.toHaveBeenCalled();
});

it("formats counts and plural choices using the explorer language", () => {
  expect(integer("de-DE", 123456)).toEqual(
    new Intl.NumberFormat("de-DE").format(123456)
  );
  const keys = {
    one: "provenance.explorer.check.status.matches",
    other: "provenance.explorer.check.status.mismatch",
  } as const;
  expect(pluralKey("fr-FR", 0, keys)).toEqual(keys.one);
  expect(pluralKey("en-US", 0, keys)).toEqual(keys.other);
});
