import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import ValidatorAllFiles from "@/components/validator-page/ValidatorAllFiles";
import ValidatorDownloadPage from "@/components/validator-page/ValidatorDownloadPage";
import { InstallFold } from "@/components/validator-page/ValidatorInstallText";
import ValidatorPageFrame from "@/components/validator-page/ValidatorPageFrame";
import ValidatorReleaseHistory from "@/components/validator-page/ValidatorReleaseHistory";
import { useSetTitle } from "@/contexts/TitleContext";
import { formatDate } from "@/i18n/format";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import {
  getOfferedRelease,
  type ReleaseFeedSnapshot,
  type ValidatorRelease,
} from "@/lib/validator-page/releaseFeed";

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));

// Keep the server's signed-feed loader out of this browser rendering test.
jest.mock("@/lib/validator-page/releaseFeed", () => ({
  getOfferedRelease: jest.fn(),
}));

const file = {
  name: "6529-Validator-0.1.0.dmg",
  sha256: "a".repeat(64),
  size: 55_073_145,
};
const release: ValidatorRelease = {
  version: "0.1.0",
  channel: "test",
  publishedAt: "2026-11-02T00:00:00Z",
  commit: "b".repeat(40),
  softwareId: "validator-test",
  notes: "Original release notes.",
  files: [file],
  urgent: false,
  reason: null,
  unsafeReason: null,
};

describe("Validator release languages", () => {
  beforeEach(() => saveLanguagePreference("fr-FR"));
  afterEach(() => {
    cleanup();
    saveLanguagePreference(null);
  });

  it("switches navigation and history without changing release data or targets", () => {
    const { container } = render(
      <ValidatorReleaseHistory
        releases={[
          release,
          { ...release, version: "0.0.9", unsafeReason: "Do not run this." },
        ]}
        offeredIndex={0}
        failed={false}
      />
    );
    const nav = screen.getByRole("navigation", { name: "Pages du validateur" });
    expect(within(nav).getByRole("link", { name: "Versions" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(container.firstElementChild).toHaveAttribute("lang", "fr-FR");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Toutes les versions et sommes de contrôle"
    );
    expect(screen.getByRole("link", { name: "releases.json" })).toHaveAttribute(
      "href",
      "/validator/releases.json"
    );
    expect(
      screen.getByRole("link", { name: "releases.json.sig" })
    ).toHaveAttribute("href", "/validator/releases.json.sig");
    const latest = screen.getByRole("article", { name: release.version });
    expect(within(latest).getByText(file.sha256)).toBeInTheDocument();
    expect(within(latest).getByRole("button")).toHaveAccessibleName(
      `Copier SHA-256 de ${file.name} dans la version ${release.version}`
    );
    expect(within(latest).getByText("Original release notes.")).toHaveAttribute(
      "lang",
      "en-US"
    );
    const download = screen.getByRole("link", {
      name: `Télécharger ${file.name}`,
    });
    expect(download).toHaveAttribute(
      "href",
      `/validator/download/${release.version}/${file.name}`
    );
    const older = screen.getByRole("article", { name: "0.0.9" });
    expect(within(older).queryByRole("link")).toBeNull();
    expect(older).toHaveTextContent("Do not run this.");
    expect(screen.getByText("shasum -a 256 <file>")).toBeInTheDocument();
    act(() => saveLanguagePreference("en-US"));
    expect(download).toHaveAccessibleName(`Download ${file.name}`);
    expect(nav).toHaveAccessibleName("Validator pages");
    expect(older).toHaveTextContent("Unsafe to run: Do not run this.");
  });

  it("translates the table and copy status but copies the complete hash", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <InstallFold id="all-files">
        <ValidatorAllFiles release={release} />
      </InstallFold>
    );
    await user.click(
      screen.getByText("Tous les fichiers et sommes de contrôle")
    );
    expect(screen.getByRole("columnheader", { name: "Fichier" })).toBeVisible();
    expect(screen.getByText("Application (.dmg)")).toBeInTheDocument();
    expect(screen.getByText("55,1 MB")).toBeInTheDocument();
    expect(screen.getByText(`shasum -a 256 ${file.name}`)).toBeInTheDocument();
    expect(container).toHaveTextContent(formatDate("fr-FR", "2026-11-02"));
    const copy = screen.getByRole("button", {
      name: `Copier SHA-256 de ${file.name}`,
    });
    await user.click(copy);
    expect(await navigator.clipboard.readText()).toBe(file.sha256);
    expect(copy).toHaveAccessibleName(`Copié SHA-256 de ${file.name}`);
    expect(within(copy).getByText("Copié")).toHaveAttribute(
      "aria-live",
      "polite"
    );
  });

  it("keeps the guide in English and marks the navigation language", () => {
    const { container } = render(
      <ValidatorPageFrame current="guide">Guide body</ValidatorPageFrame>
    );
    expect(container.firstElementChild).toHaveAttribute("lang", "en-US");
    expect(screen.getByRole("navigation")).toHaveAttribute("lang", "fr-FR");
  });

  it("shows translated release states and preserves the UTC deadline and reasons", () => {
    const deadline = "2026-11-08T00:00:00Z";
    const urgent = { ...release, urgent: true, reason: "Urgent reason." };
    const view = (
      state: ReleaseFeedSnapshot["state"],
      releases: readonly ValidatorRelease[]
    ) => (
      <ValidatorDownloadPage
        platform={{ system: "mac", cpu: null }}
        snapshot={{
          state,
          feed: null,
          signature: null,
          releases,
          support: {
            minSupported: release.version,
            deadline,
            deadlineReason: "Deadline reason.",
          },
        }}
      />
    );

    jest.mocked(getOfferedRelease).mockReturnValue(urgent);
    const { rerender } = render(view("ok", [urgent]));
    expect(useSetTitle).toHaveBeenCalledWith(
      t("fr-FR", "apps.validator.title")
    );
    const notice = screen.getByRole("region", {
      name: t("fr-FR", "validator.guide.urgent", {
        version: release.version,
      }),
    });
    expect(notice).toHaveTextContent(
      t("fr-FR", "validator.guide.deadline", {
        version: release.version,
        deadline: "2026-11-08 00:00 UTC",
      })
    );
    expect(notice).toHaveTextContent("Urgent reason.");
    expect(notice).toHaveTextContent("Deadline reason.");
    jest.mocked(getOfferedRelease).mockReturnValue(undefined);
    rerender(view("error", []));
    expect(
      screen.getByText(t("fr-FR", "validator.guide.error"))
    ).toBeInTheDocument();
    rerender(view("ok", [{ ...release, unsafeReason: "Do not run this." }]));
    expect(
      screen.getByText(
        t("fr-FR", "validator.guide.unsafe", { version: release.version })
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Do not run this.")).toHaveAttribute(
      "lang",
      "en-US"
    );
  });
});
