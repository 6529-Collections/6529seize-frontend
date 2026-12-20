import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaveDropActionsMarkUnread from "@/components/waves/drops/WaveDropActionsMarkUnread";
import { AuthContext } from "@/components/auth/Auth";
import type { ApiDrop } from "@/generated/models/ApiDrop";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { AppToastContent } from "@/components/utils/toast/AppToast";
import { commonApiPost as post } from "@/services/api/common-api";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

const mockApplyDmServerState = jest.fn();

jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
}));

jest.mock("@/services/dm-unread/DmUnreadStateProvider", () => ({
  useOptionalDmUnreadActions: () => ({
    applyServerState: mockApplyDmServerState,
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: jest.fn(),
  }),
}));

jest.mock("@/contexts/wave/UnreadDividerContext", () => ({
  useUnreadDividerOptional: () => ({
    setUnreadDividerSerialNo: jest.fn(),
  }),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStream: () => ({
    waves: {
      restoreWaveUnreadCount: jest.fn(),
    },
    directMessages: {
      restoreWaveUnreadCount: jest.fn(),
    },
  }),
}));

jest.mock("react-tooltip", () => ({
  Tooltip: ({ children }: any) => <div>{children}</div>,
}));

const mockAuthContext = {
  isAuthenticated: true,
  isDirectProfileSession: true,
  fetchingProfile: false,
  setToast: jest.fn(),
  connectedProfile: {
    handle: "test-user",
  },
  activeProfileProxy: null,
};

const mockDrop: ApiDrop = {
  id: "drop-123",
  serial_no: 42,
  wave: {
    id: "wave-456",
    name: "Test Wave",
  },
  author: {
    handle: "other-author",
  },
} as any;

describe("WaveDropActionsMarkUnread", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    mockAuthContext.isAuthenticated = true;
    mockAuthContext.isDirectProfileSession = true;
  });

  const renderComponent = () => {
    return render(
      <AuthContext.Provider value={mockAuthContext as any}>
        <WaveDropActionsMarkUnread drop={mockDrop} />
      </AuthContext.Provider>
    );
  };

  it("renders mark unread button", () => {
    renderComponent();
    expect(screen.getByLabelText("Mark as unread")).toBeInTheDocument();
  });

  it.each(["isAuthenticated", "isDirectProfileSession"] as const)(
    "hides Mark as unread when %s is false",
    (flag) => {
      mockAuthContext[flag] = false;
      renderComponent();
      expect(screen.queryByLabelText("Mark as unread")).not.toBeInTheDocument();
    }
  );

  it("calls API when clicked", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    commonApiPost.mockResolvedValue({
      your_unread_drops_count: 5,
      first_unread_drop_serial_no: 42,
    });

    renderComponent();

    await userEvent.click(screen.getByLabelText("Mark as unread"));

    await waitFor(() => {
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "drops/drop-123/mark-unread",
        body: {},
      });
    });
  });

  it("applies the authoritative DM unread state from the response", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    const dmUnreadState = {
      profile_id: "profile-1",
      wave_id: "wave-456",
      unread_count: 5,
      first_unread_drop_serial_no: 42,
      latest_drop_serial_no: 50,
      latest_read_serial_no: 41,
      version: 4,
    };
    commonApiPost.mockResolvedValue({
      your_unread_drops_count: 5,
      first_unread_drop_serial_no: 42,
      dm_unread_state: dmUnreadState,
    });

    renderComponent();
    await userEvent.click(screen.getByLabelText("Mark as unread"));

    await waitFor(() =>
      expect(mockApplyDmServerState).toHaveBeenCalledWith(dmUnreadState)
    );
  });

  it("shows success toast on success", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    commonApiPost.mockResolvedValue({
      your_unread_drops_count: 5,
      first_unread_drop_serial_no: 42,
    });

    renderComponent();

    await userEvent.click(screen.getByLabelText("Mark as unread"));

    await waitFor(() => {
      expect(mockAuthContext.setToast).toHaveBeenCalledWith({
        title: "Marked as unread.",
        type: "success",
      });
    });
  });

  it("preserves localized success punctuation", async () => {
    const locale = "ja-JP";
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    jest.mocked(post).mockResolvedValueOnce({
      your_unread_drops_count: 5,
      first_unread_drop_serial_no: 42,
    });

    renderComponent();
    await userEvent.click(
      screen.getByRole("button", { name: t(locale, "common.markAsUnread") })
    );
    await waitFor(() =>
      expect(mockAuthContext.setToast).toHaveBeenCalledTimes(1)
    );

    const title = t(locale, "waves.dropControls.dropActions.markedUnread");
    const { container } = render(
      <AppToastContent toast={mockAuthContext.setToast.mock.calls[0][0]} />
    );
    expect(container.textContent).toBe(title);
  });

  it("shows error toast on failure", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    commonApiPost.mockRejectedValue("API Error");

    renderComponent();

    await userEvent.click(screen.getByLabelText("Mark as unread"));

    await waitFor(() => {
      expect(mockAuthContext.setToast).toHaveBeenCalledWith({
        type: "error",
        title: "Couldn't mark this drop as unread.",
        description: "Please try again.",
        details: "API Error.",
      });
    });
  });

  it("renders the entire failure toast in the browser language", async () => {
    const locale = "es-ES";
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    jest.mocked(post).mockRejectedValueOnce(new Error("Something went wrong"));

    renderComponent();
    await userEvent.click(
      screen.getByRole("button", { name: t(locale, "common.markAsUnread") })
    );
    await waitFor(() =>
      expect(mockAuthContext.setToast).toHaveBeenCalledTimes(1)
    );
    const title = t(locale, "waves.drop.actions.markUnreadFailedTitle");
    const description = t(locale, "common.pleaseTryAgain");
    expect(title).not.toBe(
      t("en-US", "waves.drop.actions.markUnreadFailedTitle")
    );
    expect(description).not.toBe(t("en-US", "common.pleaseTryAgain"));
    const { container } = render(
      <AppToastContent toast={mockAuthContext.setToast.mock.calls[0][0]} />
    );
    expect(container).toHaveTextContent(title);
    expect(container).toHaveTextContent(description);
    expect(container).toHaveTextContent(
      t(locale, "waves.drop.actions.markUnreadFailedDetails")
    );
  });

  it("shows loading spinner while marking unread", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    commonApiPost.mockImplementation(() => new Promise(() => {}));

    renderComponent();

    await userEvent.click(screen.getByLabelText("Mark as unread"));

    await waitFor(() => {
      expect(
        screen.getByLabelText("Mark as unread").querySelector(".spinner")
      ).toBeInTheDocument();
    });
  });

  it("disables button while loading", async () => {
    const { commonApiPost } = require("@/services/api/common-api");
    commonApiPost.mockImplementation(() => new Promise(() => {}));

    renderComponent();

    const button = screen.getByLabelText("Mark as unread");
    await userEvent.click(button);

    await waitFor(() => {
      expect(button).toBeDisabled();
    });
  });
});
