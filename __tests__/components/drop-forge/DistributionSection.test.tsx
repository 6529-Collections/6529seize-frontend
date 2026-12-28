import DistributionSection from "@/components/drop-forge/craft/sections/DistributionSection";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import { fetchAllPages } from "@/services/6529api";
import {
  getMemesMintingAirdrops,
  getMemesMintingAllowlists,
} from "@/services/api/memes-minting-claims-api";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/services/6529api", () => ({ fetchAllPages: jest.fn() }));
jest.mock("@/services/api/memes-minting-claims-api", () => ({
  getMemesMintingAirdrops: jest.fn(),
  getMemesMintingAllowlists: jest.fn(),
}));
jest.mock("@/components/ipfs/IPFSContext", () => ({
  resolveIpfsUrlSync: jest.fn(),
}));

describe("Drop Forge distribution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    jest.mocked(getMemesMintingAirdrops).mockResolvedValue([]);
    jest.mocked(getMemesMintingAllowlists).mockResolvedValue([]);
  });

  it("localizes the summary placeholders and translates failures without fetching again", async () => {
    jest.mocked(fetchAllPages).mockRejectedValue({});
    const view = render(
      <DistributionSection claimId={7} summariesRefreshNonce={0} />
    );
    expect(
      screen.getAllByText(t("de-DE", "dropForge.loadingPlaceholder"))
    ).toHaveLength(13);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("de-DE", "dropForge.feedback.loadPhotos")
    );
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    view.rerender(
      <DistributionSection claimId={7} summariesRefreshNonce={0} />
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to load distribution photos"
    );
    expect(fetchAllPages).toHaveBeenCalledTimes(1);
    expect(getMemesMintingAirdrops).toHaveBeenCalledTimes(1);
    expect(getMemesMintingAllowlists).toHaveBeenCalledTimes(1);
  });

  it("opens a named preview and restores focus after Escape", async () => {
    const user = userEvent.setup();
    const link = "https://example.org/sample%20photo.png?raw=1";
    jest.mocked(fetchAllPages).mockResolvedValue([{ id: 1, link }]);
    render(<DistributionSection claimId={7} summariesRefreshNonce={0} />);
    const key = "dropForge.feedback.previewPhoto";
    const name = t("de-DE", key, { name: "sample photo.png" });
    const trigger = await screen.findByRole("button", { name });
    expect(trigger).toHaveAttribute("lang", getMessageLocale("de-DE", key));
    trigger.focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name });
    expect(dialog).toHaveAttribute("lang", "de-DE");
    expect(within(dialog).getByRole("link")).toHaveAttribute("href", link);
    const close = within(dialog).getByRole("button", {
      name: t("de-DE", "dropForge.closeImagePreviewAction"),
    });
    await waitFor(() => expect(close).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
