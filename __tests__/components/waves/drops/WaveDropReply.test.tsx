import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import WaveDropReply from "@/components/waves/drops/WaveDropReply";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";

jest.mock("@/components/waves/drops/DropLoading", () => () => (
  <div data-testid="loading" />
));
jest.mock("@/components/waves/drops/DropNotFound", () => () => (
  <div data-testid="not-found" />
));
const mockContentDisplaySpy = jest.fn();
jest.mock(
  "@/components/waves/drops/ContentDisplay",
  () =>
    (
      props: React.ComponentProps<
        typeof import("@/components/waves/drops/ContentDisplay").default
      >
    ) => {
      const ContentDisplay = jest.requireActual<
        typeof import("@/components/waves/drops/ContentDisplay")
      >("@/components/waves/drops/ContentDisplay").default;
      mockContentDisplaySpy(props);
      return (
        <span data-testid="content">
          <ContentDisplay {...props} />
        </span>
      );
    }
);

const hookData: any = {
  drop: null,
  content: { segments: [], apiMedia: [] },
  isLoading: false,
};

jest.mock("@/components/waves/drops/useDropContent", () => ({
  useDropContent: () => hookData,
}));

describe("WaveDropReply", () => {
  const baseProps = {
    dropId: "d",
    dropPartId: 1,
    maybeDrop: null,
    onReplyClick: jest.fn(),
  };

  beforeEach(() => {
    mockContentDisplaySpy.mockClear();
    baseProps.onReplyClick.mockClear();
    hookData.drop = null;
    hookData.content = { segments: [], apiMedia: [] };
    hookData.isLoading = false;
  });

  const expectFixedContainer = () => {
    const container = screen.getByTestId("wave-drop-reply-fixed-container");
    expect(container).toHaveClass("tw-h-[24px]");
    expect(container).toHaveClass("tw-min-h-[24px]");
    expect(container).toHaveClass("tw-max-h-[24px]");
    expect(container).toHaveClass("tw-overflow-hidden");
    return container;
  };

  it("shows loader when loading", () => {
    hookData.isLoading = true;
    render(<WaveDropReply {...baseProps} />);
    const fixedContainer = expectFixedContainer();
    expect(within(fixedContainer).getByTestId("loading")).toBeInTheDocument();
  });

  it.each(["Anonymous", null, ""])(
    "shows anonymous reply attribution without profile navigation when handle is %s",
    (handle) => {
      hookData.drop = {
        id: "d",
        author: { handle, pfp: CDN_AVATAR_URL, is_anonymous: true },
        serial_no: 1,
        moderation: { status: ApiDropModerationStatus.Visible, can_view: true },
      };
      render(<WaveDropReply {...baseProps} />);
      expect(screen.getByText("Anonymous")).toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(screen.queryByTestId("not-found")).not.toBeInTheDocument();
      expect(screen.getByTestId("content")).toBeInTheDocument();
    }
  );

  it.each([null, ""])(
    "shows not found for a non-anonymous author whose handle is %s",
    (handle) => {
      hookData.isLoading = false;
      hookData.drop = { author: { handle } } as any;
      render(<WaveDropReply {...baseProps} />);
      const fixedContainer = expectFixedContainer();
      expect(
        within(fixedContainer).getByTestId("not-found")
      ).toBeInTheDocument();
    }
  );

  it("shows not found when drop is empty", () => {
    hookData.isLoading = false;
    hookData.drop = null;
    render(<WaveDropReply {...baseProps} />);
    const fixedContainer = expectFixedContainer();
    expect(within(fixedContainer).getByTestId("not-found")).toBeInTheDocument();
  });

  it("renders content when drop valid", () => {
    hookData.drop = {
      id: "d",
      author: { handle: "alice", pfp: null },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.Visible,
        can_view: true,
      },
    } as any;
    render(<WaveDropReply {...baseProps} />);
    const fixedContainer = expectFixedContainer();
    expect(within(fixedContainer).getByTestId("content")).toBeInTheDocument();
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(mockContentDisplaySpy).toHaveBeenCalled();
    const lastCallProps =
      mockContentDisplaySpy.mock.calls[
        mockContentDisplaySpy.mock.calls.length - 1
      ][0];
    expect(lastCallProps.textClassName).not.toContain("tw-block");
    expect(lastCallProps.linkify).toBe(false);
  });

  it.each(["{Enter}", " "])(
    "jumps once to the parent via %s independently of the author link",
    async (key) => {
      const keyboard = userEvent.setup();
      hookData.drop = {
        id: "d",
        author: { handle: "alice" },
        serial_no: 17,
        moderation: { status: ApiDropModerationStatus.Visible, can_view: true },
      };
      hookData.content.segments = [
        { type: "text", content: "Original https://example.org" },
      ];
      render(<WaveDropReply {...baseProps} />);
      const parent = screen.getByRole("button", {
        name: "View drop in chat Original https://example.org",
      });
      expect(within(parent).queryByRole("link")).not.toBeInTheDocument();
      await keyboard.tab();
      expect(screen.getByRole("link", { name: "alice" })).toHaveFocus();
      await keyboard.tab();
      expect(parent).toHaveFocus();
      await keyboard.keyboard(key);
      expect(baseProps.onReplyClick).toHaveBeenCalledTimes(1);
      expect(baseProps.onReplyClick).toHaveBeenCalledWith(17);
    }
  );

  it("leaves a preview without a valid parent serial passive", async () => {
    hookData.drop = {
      id: "d",
      author: { handle: "alice" },
      serial_no: 0,
      moderation: { status: ApiDropModerationStatus.Visible, can_view: true },
    };
    hookData.content.segments = [{ type: "text", content: "Pending reply" }];
    render(<WaveDropReply {...baseProps} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("Pending reply"));
    expect(baseProps.onReplyClick).not.toHaveBeenCalled();
  });

  it("requests the AUTOx50 derivative of the replied author's profile picture", () => {
    hookData.drop = {
      id: "d",
      author: { handle: "alice", pfp: CDN_AVATAR_URL },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.Visible,
        can_view: true,
      },
    } as any;
    render(<WaveDropReply {...baseProps} />);
    expect(
      getRequestedImageSrc(screen.getByAltText("alice's avatar"))
    ).toContain(scaledAvatarPath(ImageScale.W_AUTO_H_50));
  });

  it("does not clip a globally moderated tombstone", () => {
    hookData.drop = {
      id: "d",
      author: { id: "author", handle: "alice", pfp: null },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.ModeratorRemoved,
        can_view: false,
      },
    } as any;

    render(<WaveDropReply {...baseProps} />);

    expect(
      screen.getByText("Content removed by moderators")
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("wave-drop-reply-fixed-container")
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Content removed by moderators. View original post",
      })
    );
    expect(baseProps.onReplyClick).toHaveBeenCalledWith(1);
  });

  it("renders a moderated tombstone when a redacted reply has no author", () => {
    hookData.drop = {
      id: "d",
      author: { id: "", handle: null, pfp: null },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.ModeratorRemoved,
        can_view: false,
      },
    } as any;

    render(<WaveDropReply {...baseProps} />);

    expect(
      screen.getByText("Content removed by moderators")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("not-found")).not.toBeInTheDocument();
    expect(mockContentDisplaySpy).not.toHaveBeenCalled();
  });

  it("redacts a stale author-only removed reply for a non-author", () => {
    hookData.drop = {
      id: "d",
      author: { id: "author", handle: "alice", pfp: null },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.ModeratorRemoved,
        can_view: true,
      },
    } as any;

    render(<WaveDropReply {...baseProps} />);

    expect(
      screen.getByText("Content removed by moderators")
    ).toBeInTheDocument();
    expect(mockContentDisplaySpy).not.toHaveBeenCalled();
  });

  it("keeps a personally hidden preview faded with a compact unhide action", () => {
    hookData.drop = {
      id: "d",
      author: { id: "author", handle: "alice", pfp: null },
      serial_no: 1,
      moderation: {
        status: ApiDropModerationStatus.Visible,
        can_view: true,
      },
      viewer_context: {
        author_blocked: false,
        drop_hidden: true,
      },
    } as any;

    render(<WaveDropReply {...baseProps} />);

    expect(screen.getByRole("button", { name: "Unhide" })).toBeVisible();
    expect(
      screen.getByTestId("content-moderation-hidden-content")
    ).toHaveAttribute("inert");
    expect(
      screen.getByTestId("wave-drop-reply-fixed-container")
    ).toBeInTheDocument();
  });
});
