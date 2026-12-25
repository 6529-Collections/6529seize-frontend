import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaveSmallLeaderboardItemContent } from "@/components/waves/small-leaderboard/WaveSmallLeaderboardItemContent";
import { DefaultWaveSmallLeaderboardDrop } from "@/components/waves/small-leaderboard/DefaultWaveSmallLeaderboardDrop";
import { MemesSubmissionAdditionalInfoKey } from "@/components/waves/memes/submission/types/OperationalData";
import ProposalCardContextLabel from "@/components/waves/drops/proposal/ProposalCardContextLabel";

jest.mock(
  "@/components/waves/small-leaderboard/WaveSmallLeaderboardDefaultDrop",
  () => ({
    WaveSmallLeaderboardDefaultDrop: (
      props: React.ComponentProps<typeof WaveSmallLeaderboardItemContent>
    ) => <WaveSmallLeaderboardItemContent {...props} />,
  })
);
jest.mock(
  "@/components/waves/small-leaderboard/WaveSmallLeaderboardTopThreeDrop",
  () => ({
    WaveSmallLeaderboardTopThreeDrop: () => null,
  })
);

jest.mock("@/components/waves/drops/WaveDropPartContentMedias", () => () => (
  <div data-testid="medias" />
));
jest.mock(
  "@/components/waves/drops/proposal/ProposalCardContent",
  () => (props: any) => <div data-testid="proposal-card">{props.drop.id}</div>
);
const waveDropPartContentMarkdownMock = jest.fn(() => (
  <>
    <ProposalCardContextLabel />
    <div data-testid="markdown">
      <a href="#artwork">Linked artwork</a>
    </div>
  </>
));
jest.mock("@/components/waves/drops/WaveDropPartContentMarkdown", () => ({
  __esModule: true,
  default: (props: any) => waveDropPartContentMarkdownMock(props),
}));

describe("WaveSmallLeaderboardItemContent", () => {
  const baseDrop = {
    parts: [{ media: [], id: 1 }],
    metadata: [],
    mentioned_users: [],
    referenced_nfts: [],
    wave: {},
    rank: 1,
  } as any;

  beforeEach(() => {
    waveDropPartContentMarkdownMock.mockClear();
  });

  it("keeps rich content links independent of the single card action", async () => {
    const onDropClick = jest.fn();
    const user = userEvent.setup();
    render(
      <DefaultWaveSmallLeaderboardDrop
        drop={{ ...baseDrop, rank: 4, serial_no: 12 }}
        onDropClick={onDropClick}
      />
    );
    const open = screen.getByRole("button", { name: "Open Drop #12" });
    const link = screen.getByRole("link", { name: "Linked artwork" });
    expect(open).not.toContainElement(link);
    await user.click(link);
    expect(onDropClick).not.toHaveBeenCalled();
    await user.click(open);
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });

  it("keeps a single open action for proposals", async () => {
    const onDropClick = jest.fn();
    const user = userEvent.setup();
    render(
      <DefaultWaveSmallLeaderboardDrop
        contentPresentation="proposalCard"
        drop={{ ...baseDrop, rank: 4, id: "proposal" }}
        onDropClick={onDropClick}
      />
    );
    await user.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });

  it("shows preview image when available instead of media", () => {
    const dropWithPreview = {
      ...baseDrop,
      parts: [{ media: [{ url: "original.jpg" }], id: 1 }],
      metadata: [
        {
          data_key: MemesSubmissionAdditionalInfoKey.ADDITIONAL_MEDIA,
          data_value: JSON.stringify({
            preview_image: "https://example.com/preview.jpg",
          }),
        },
      ],
    };
    render(
      <WaveSmallLeaderboardItemContent
        drop={dropWithPreview}
        onDropClick={jest.fn()}
      />
    );
    expect(
      screen.getByRole("img", { name: "Preview image" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("medias")).not.toBeInTheDocument();
  });

  it("shows original media when no preview image", () => {
    const dropWithMedia = {
      ...baseDrop,
      parts: [{ media: [{ url: "original.jpg" }], id: 1 }],
    };
    render(
      <WaveSmallLeaderboardItemContent
        drop={dropWithMedia}
        onDropClick={jest.fn()}
      />
    );
    expect(screen.getByTestId("medias")).toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: "Preview image" })
    ).not.toBeInTheDocument();
  });

  it("forwards custom content presentation to markdown rendering", () => {
    render(
      <WaveSmallLeaderboardItemContent
        drop={baseDrop}
        onDropClick={jest.fn()}
        contentPresentation="quorumCompact"
      />
    );

    expect(waveDropPartContentMarkdownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "quorumCompact",
      })
    );
    expect(screen.queryByTestId("proposal-card-context-label")).toBeNull();
  });

  it("uses the shared proposal card and retains the existing open action", async () => {
    const onDropClick = jest.fn();
    const user = userEvent.setup();
    render(
      <WaveSmallLeaderboardItemContent
        drop={{ ...baseDrop, id: "proposal-1" }}
        onDropClick={onDropClick}
        contentPresentation="proposalCard"
      />
    );

    await user.click(screen.getByTestId("proposal-card"));

    expect(onDropClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("markdown")).not.toBeInTheDocument();
    expect(screen.queryByTestId("medias")).not.toBeInTheDocument();
  });

  it("opens a proposal card from the keyboard", async () => {
    const onDropClick = jest.fn();
    const user = userEvent.setup();
    render(
      <WaveSmallLeaderboardItemContent
        drop={{ ...baseDrop, id: "proposal-1" }}
        onDropClick={onDropClick}
        contentPresentation="proposalCard"
      />
    );

    await user.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    await user.keyboard(" ");

    expect(onDropClick).toHaveBeenCalledTimes(1);
  });
});
