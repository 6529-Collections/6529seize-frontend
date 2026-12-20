import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MemeParticipationDrop from "@/components/memes/drops/MemeParticipationDrop";
import { DropLocation } from "@/components/waves/drops/Drop";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import useDropActionInteractionMode from "@/hooks/useDropActionInteractionMode";
import useIsMobileScreen from "@/hooks/isMobileScreen";

jest.mock("@/hooks/drops/useDropInteractionRules");
jest.mock("@/hooks/useDropActionInteractionMode");
jest.mock("@/hooks/isMobileScreen");

const mockMemeDropActions = jest.fn((props: any) =>
  props.canUseDesktopHoverActions && props.showReplyAndQuote ? (
    <div data-testid="actions" />
  ) : null
);

jest.mock(
  "@/components/memes/drops/meme-participation-drop/MemeDropHeader",
  () => (props: any) => <div data-testid="header">{props.title}</div>
);
jest.mock(
  "@/components/memes/drops/meme-participation-drop/MemeDropDescription",
  () => (props: any) => <div>{props.description}</div>
);
jest.mock(
  "@/components/memes/drops/meme-participation-drop/MemeDropVoteStats",
  () => () => <div data-testid="stats" />
);
jest.mock(
  "@/components/memes/drops/meme-participation-drop/MemeDropArtistInfo",
  () => () => <div data-testid="artist" />
);
jest.mock(
  "@/components/memes/drops/meme-participation-drop/MemeDropActions",
  () => (props: any) => mockMemeDropActions(props)
);
jest.mock("@/components/memes/drops/MemeDropTraits", () => () => (
  <div data-testid="traits" />
));
jest.mock("@/components/waves/drops/WaveDropReactions", () => () => (
  <div data-testid="reactions" />
));
jest.mock(
  "@/components/waves/drops/DropMobileMenuHandler",
  () => (props: any) => <div data-testid="handler">{props.children}</div>
);
jest.mock("@/components/voting", () => ({
  VotingModal: () => <div data-testid="modal" />,
  MobileVotingModal: () => <div data-testid="mobile" />,
}));
jest.mock("@/components/voting/VotingModalButton", () => (props: any) => (
  <button data-testid="vote" onClick={props.onClick} />
));

const rules = useDropInteractionRules as jest.Mock;
const useInteractionMode = useDropActionInteractionMode as jest.Mock;
const useMobileScreen = useIsMobileScreen as jest.Mock;

describe("MemeParticipationDrop", () => {
  const drop: any = {
    id: "1",
    rank: 1,
    parts: [{ part_id: "p", media: [{ mime_type: "img", url: "u" }] }],
    metadata: [],
    rating: 1,
    rating_prediction: 2,
    raters_count: 0,
    reactions: [],
    wave: { voting_credit_type: "A" },
  };

  beforeEach(() => {
    mockMemeDropActions.mockClear();
    useInteractionMode.mockReturnValue({
      canUseDesktopHoverActions: true,
      canUseTouchActionSheet: false,
    });
    useMobileScreen.mockReturnValue(false);
  });

  it("preserves the reaction view while the last chip disappears and returns", () => {
    rules.mockReturnValue({ canShowVote: false });
    const withReaction = {
      ...drop,
      reactions: [{ reaction: ":wave:", profiles: [] }],
    };
    const props = {
      activeDrop: null,
      showReplyAndQuote: true,
      location: DropLocation.MY_STREAM,
      onReply: jest.fn(),
    };
    const { rerender } = render(
      <MemeParticipationDrop {...props} drop={withReaction} />
    );
    const view = screen.getByTestId("reactions");
    expect(view).toBeVisible();
    rerender(<MemeParticipationDrop {...props} drop={drop} />);
    expect(screen.getByTestId("reactions")).toBe(view);
    expect(view).not.toBeVisible();
    rerender(<MemeParticipationDrop {...props} drop={withReaction} />);
    expect(screen.getByTestId("reactions")).toBe(view);
    expect(view).toBeVisible();
  });

  it("renders voting modal variant based on screen size", () => {
    rules.mockReturnValue({ canShowVote: true });
    const { rerender } = render(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onQuote={jest.fn()}
      />
    );
    expect(screen.getByTestId("modal")).toBeInTheDocument();
    useMobileScreen.mockReturnValue(true);
    rerender(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onQuote={jest.fn()}
      />
    );
    expect(screen.getByTestId("mobile")).toBeInTheDocument();
  });

  it("adds active border class when active", () => {
    rules.mockReturnValue({ canShowVote: false });
    const { container } = render(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={{ drop }}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onQuote={jest.fn()}
      />
    );
    expect(
      container.querySelector('[class*="tw-bg-[#3CCB7F]/5"]')
    ).toBeTruthy();
  });

  it("localizes the fallback title and description without replacing artist metadata", () => {
    rules.mockReturnValue({ canShowVote: false });
    const props = {
      activeDrop: null,
      showReplyAndQuote: true,
      location: DropLocation.MY_STREAM,
      onReply: jest.fn(),
      onDropContentClick: jest.fn(),
    };
    const { rerender } = render(
      <RouteLanguageContext.Provider value="fr-FR">
        <MemeParticipationDrop {...props} drop={drop} />
      </RouteLanguageContext.Provider>
    );
    expect(
      screen.getByRole("button", { name: /Titre de l’œuvre/ })
    ).toHaveAccessibleName(
      "Titre de l’œuvre Cette œuvre a été soumise pour la collection The Memes."
    );
    rerender(
      <RouteLanguageContext.Provider value="fr-FR">
        <MemeParticipationDrop
          {...props}
          drop={{
            ...drop,
            metadata: [
              { data_key: "title", data_value: "A language of my own" },
              { data_key: "description", data_value: "私の作品" },
            ],
          }}
        />
      </RouteLanguageContext.Provider>
    );
    expect(
      screen.getByRole("button", { name: "A language of my own 私の作品" })
    ).toBeInTheDocument();
  });

  it("prefers drop title and part content over defaults", () => {
    rules.mockReturnValue({ canShowVote: false });
    render(
      <MemeParticipationDrop
        drop={{
          ...drop,
          title: "Real title",
          parts: [{ part_id: "p", content: "Real description", media: [] }],
        }}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
      />
    );

    expect(screen.getByTestId("header")).toHaveTextContent("Real title");
    expect(screen.getByText("Real description")).toBeInTheDocument();
  });

  it("opens the drop from the content area", async () => {
    rules.mockReturnValue({ canShowVote: false });
    const user = userEvent.setup();
    const onDropContentClick = jest.fn();
    render(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onDropContentClick={onDropContentClick}
      />
    );

    fireEvent.click(screen.getByTestId("header"));

    expect(onDropContentClick).toHaveBeenCalledWith(drop);

    const contentButton = screen.getByRole("button", {
      name: /artwork title/i,
    });

    contentButton.focus();
    await user.keyboard("{Enter}");
    expect(onDropContentClick).toHaveBeenCalledTimes(2);
    expect(onDropContentClick).toHaveBeenLastCalledWith(drop);

    await user.keyboard(" ");
    expect(onDropContentClick).toHaveBeenCalledTimes(3);
    expect(onDropContentClick).toHaveBeenLastCalledWith(drop);
  });

  it("renders actions when desktop hover actions are active", () => {
    rules.mockReturnValue({ canShowVote: false });
    useInteractionMode.mockReturnValue({
      canUseDesktopHoverActions: true,
      canUseTouchActionSheet: false,
    });

    render(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onQuote={jest.fn()}
      />
    );

    expect(screen.getByTestId("actions")).toBeInTheDocument();
    expect(mockMemeDropActions).toHaveBeenLastCalledWith(
      expect.objectContaining({ canUseDesktopHoverActions: true })
    );
  });

  it("hides desktop actions when touch sheet mode is active", () => {
    rules.mockReturnValue({ canShowVote: false });
    useInteractionMode.mockReturnValue({
      canUseDesktopHoverActions: false,
      canUseTouchActionSheet: true,
    });

    render(
      <MemeParticipationDrop
        drop={drop}
        activeDrop={null}
        showReplyAndQuote
        location={DropLocation.FEED}
        onReply={jest.fn()}
        onQuote={jest.fn()}
      />
    );

    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(mockMemeDropActions).toHaveBeenLastCalledWith(
      expect.objectContaining({ canUseDesktopHoverActions: false })
    );
  });
});
