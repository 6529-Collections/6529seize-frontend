import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import ApprovalsPage, {
  generateMetadata as approvalsMetadata,
} from "@/app/network/approvals/page";
import EmmaHelpPage from "@/app/emma/help/page";
import EmmaTitle from "@/components/distribution-plan-tool/EmmaTitle";
import StreamAboutContent from "@/app/stream/about/StreamAboutContent";
import StreamToolsLabel from "@/app/(stream-sepolia)/stream/developers/tools/StreamToolsLabel";
import ProvenanceOverviewPage from "@/app/provenance/page";
import ProvenanceDeployGuidePage from "@/app/provenance/deploy/page";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";

jest.mock("@/components/about/AboutContentsDropdown", () => ({
  AboutContentsDropdown: () => null,
}));

jest.mock("@/contexts/TitleContext", () => ({
  useSetTitle: jest.fn(),
}));

afterEach(() => {
  cleanup();
  saveLanguagePreference(null);
});

function switchToFrench() {
  act(() => {
    saveLanguagePreference("fr-FR");
  });
}

it("keeps the approvals server snapshot and canonical while switching visible text", () => {
  const metadata = approvalsMetadata();
  const server = renderToString(<ApprovalsPage />);
  saveLanguagePreference("fr-FR");
  expect(renderToString(<ApprovalsPage />)).toBe(server);
  render(<ApprovalsPage />);
  expect(screen.getByText(t("fr-FR", "approvals.lead"))).toBeVisible();
  expect(approvalsMetadata().alternates?.canonical).toEqual(
    metadata.alternates?.canonical
  );
});

it("updates EMMA help and its accessible link together", () => {
  render(
    <>
      <EmmaTitle />
      <EmmaHelpPage />
    </>
  );
  switchToFrench();
  expect(
    screen.getByRole("heading", { name: t("fr-FR", "emma.introduction") })
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: t("fr-FR", "emma.about") })
  ).toHaveAttribute("href", "/emma/help");
});

it("updates Stream explanations and the developer tools header", () => {
  render(
    <>
      <StreamAboutContent />
      <StreamToolsLabel label="back" />
    </>
  );
  switchToFrench();
  expect(
    screen.getByRole("heading", { name: t("fr-FR", "stream.about.title") })
  ).toBeVisible();
  expect(screen.getByText(t("fr-FR", "stream.dev.title"))).toBeVisible();
});

it("updates the Provenance overview and its navigation without changing routes", () => {
  render(<ProvenanceOverviewPage />);
  switchToFrench();
  expect(
    screen.getByText(t("fr-FR", "provenance.site.overview.lead"))
  ).toBeVisible();
  expect(
    screen.getByRole("link", {
      name: t("fr-FR", "provenance.site.nav.explore"),
    })
  ).toHaveAttribute("href", "/provenance/explore");
});

it("uses the chosen language for the deployment guide", () => {
  render(<ProvenanceDeployGuidePage />);
  switchToFrench();
  expect(
    screen.getByRole("heading", {
      level: 1,
      name: t("fr-FR", "provenance.site.guide.heading"),
    })
  ).toBeVisible();
});
