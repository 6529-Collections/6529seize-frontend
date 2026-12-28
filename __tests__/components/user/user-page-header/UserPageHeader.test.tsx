import React from "react";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import UserPageHeaderClient from "@/components/user/user-page-header/UserPageHeaderClient";
import { WEBSITE_LABEL_MAX } from "@/components/user/user-page-header/HeaderWebsite";
import {
  PROFILE_MESSAGE_PREFILL_PARAM,
  useE2eeComposePrefill,
} from "@/components/e2ee/e2eeComposePrefill";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";
import { AuthContext } from "@/components/auth/Auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useIdentity } from "@/hooks/useIdentity";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { commonApiFetch } from "@/services/api/common-api";
import { useProfileBlockState } from "@/hooks/content-moderation/useProfileBlockState";
import { useContentModeratorAccess } from "@/hooks/content-moderation/useContentModeratorAccess";

let mockIsSuspended = false;
let mockIsModerator = false;

jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  ...jest.requireActual("@/hooks/useIdentityMovePhase"),
  useIdentityEditingPaused: jest.fn(),
}));
jest.mock("next/dynamic", () => () => () => <div />);
jest.mock(
  "@/components/user/user-page-header/banner/UserPageHeaderBanner",
  () => () => <div data-testid="banner" />
);
jest.mock(
  "@/components/user/user-page-header/pfp/UserPageHeaderPfp",
  () => () => <div data-testid="pfp" />
);
jest.mock(
  "@/components/user/user-page-header/pfp/UserPageHeaderPfpWrapper",
  () =>
    ({ children }: any) => <div data-testid="wrapper">{children}</div>
);
jest.mock(
  "@/components/user/user-page-header/about/UserPageHeaderAbout",
  () => () => <div data-testid="about" />
);
jest.mock("@/components/user/user-page-header/name/UserPageHeaderName", () => ({
  __esModule: true,
  ProfileNetworkHistory: () => null,
  default: ({
    titleAccessory,
  }: {
    readonly titleAccessory?: React.ReactNode;
  }) => <div data-testid="name">{titleAccessory}</div>,
}));
// The handle links have their own tests; here they mark where they sit.
jest.mock(
  "@/components/user/identity-page/IdentityHandleLinksLazy",
  () =>
    ({ profile }: { readonly profile: { readonly handle: string } }) => (
      <div data-testid="handle-links" data-handle={profile.handle} />
    )
);
jest.mock(
  "@/components/user/user-page-header/stats/UserPageHeaderStats",
  () => () => <div data-testid="stats" />
);
jest.mock(
  "@/components/user/user-page-header/UserPageHeaderSubscriptionStatus",
  () =>
    ({ layout = "card" }: { readonly layout?: "card" | "button" }) => (
      <div data-testid="subscription-status" data-layout={layout} />
    )
);
jest.mock(
  "@/components/user/user-page-header/ProfileBlockActionMenu",
  () =>
    ({
      moderationAction,
      onBlock,
      showPersonalActions = true,
    }: {
      readonly moderationAction?:
        | { readonly label: string; readonly onSelect: () => void }
        | undefined;
      readonly onBlock: () => void;
      readonly showPersonalActions?: boolean | undefined;
    }) => (
      <div data-testid="profile-actions-menu">
        {showPersonalActions ? (
          <>
            <button type="button">Mute notifications</button>
            <button type="button" onClick={onBlock}>
              Block profile
            </button>
          </>
        ) : null}
        {moderationAction ? (
          <button type="button" onClick={moderationAction.onSelect}>
            {moderationAction.label}
          </button>
        ) : null}
      </div>
    )
);
jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () =>
    ({
      cancelText,
      confirmText,
      isOpen,
      onClose,
      message,
      onConfirm,
      title,
    }: {
      readonly cancelText: string;
      readonly confirmText: string;
      readonly onClose: () => void;
      readonly isOpen: boolean;
      readonly message: string;
      readonly onConfirm: () => void;
      readonly title: string;
    }) =>
      isOpen ? (
        <div role="dialog" aria-label={title}>
          <p>{message}</p>
          <button type="button" onClick={onClose}>
            {cancelText}
          </button>
          <button type="button" onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      ) : null
);
jest.mock("@/components/user/utils/UserFollowBtn", () => ({
  __esModule: true,
  default: ({
    onDirectMessage,
    blocked = false,
    onUnblock,
    showFollowButton = true,
    showMuteButton = true,
    beforeFollowAction,
    afterFollowAction,
  }: {
    readonly onDirectMessage?: (() => void) | undefined;
    readonly blocked?: boolean | undefined;
    readonly onUnblock?: (() => void) | undefined;
    readonly showFollowButton?: boolean | undefined;
    readonly showMuteButton?: boolean | undefined;
    readonly beforeFollowAction?: React.ReactNode | undefined;
    readonly afterFollowAction?: React.ReactNode | undefined;
  }) => (
    <div data-testid="profile-actions">
      {onDirectMessage ? (
        <button type="button" onClick={onDirectMessage}>
          Direct Message
        </button>
      ) : null}
      {showMuteButton ? <button type="button">Mute</button> : null}
      {beforeFollowAction}
      {showFollowButton ? (
        <button
          type="button"
          data-testid="follow"
          onClick={blocked ? onUnblock : undefined}
        >
          {blocked ? "Unblock" : "Follow"}
        </button>
      ) : null}
      {afterFollowAction}
    </div>
  ),
}));
jest.mock("@/components/user/utils/level/UserLevel", () => () => (
  <div data-testid="level" />
));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));
jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
  useQuery: jest.fn(),
  useQueryClient: jest.fn(),
}));
jest.mock("@/hooks/content-moderation/useProfileBlockState", () => ({
  useProfileBlockState: jest.fn(() => ({
    isBlocked: false,
    canManage: true,
    isLoading: false,
    isBlocking: false,
    isUnblocking: false,
    block: jest.fn().mockResolvedValue(undefined),
    unblock: jest.fn(),
  })),
}));
jest.mock(
  "@/hooks/content-moderation/usePublicProfileModerationStatus",
  () => ({
    usePublicProfileModerationStatus: () => ({
      isSuspended: mockIsSuspended,
    }),
  })
);
jest.mock("@/hooks/content-moderation/useContentModeratorAccess", () => ({
  useContentModeratorAccess: jest.fn(),
}));
jest.mock("@/hooks/useIdentity", () => ({ useIdentity: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useParams: jest.fn(),
  useRouter: jest.fn(),
}));

const profile: any = { handle: "bob", level: 1 };
const useParamsMock = useParams as jest.Mock;
const useRouterMock = useRouter as jest.Mock;
(useSeizeConnectContext as jest.Mock).mockReturnValue({ address: "0x1" });
useParamsMock.mockReturnValue({ user: "bob" });
useRouterMock.mockReturnValue({ push: jest.fn() });
(useIdentity as jest.Mock).mockReturnValue({ profile });

const auth = {
  connectedProfile: { id: "profile-alice", handle: "alice" },
  activeProfileProxy: null,
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
  setToast: jest.fn(),
} as any;
const ownProfileAuth = {
  connectedProfile: { handle: "bob" },
  isDirectProfileSession: true,
  activeProfileProxy: null,
  setToast: jest.fn(),
} as any;
const proxiedOwnProfileAuth = {
  ...ownProfileAuth,
  activeProfileProxy: { handle: "proxy" },
} as any;

describe("UserPageHeader", () => {
  beforeEach(() => {
    mockIsSuspended = false;
    mockIsModerator = false;
    jest.clearAllMocks();
    jest.mocked(isE2eeEnabled).mockReturnValue(false);
    jest.mocked(useIdentityEditingPaused).mockReturnValue(true);
    (useContentModeratorAccess as jest.Mock).mockImplementation(() => ({
      data: { moderator: mockIsModerator },
    }));
    (useQueryClient as jest.Mock).mockReturnValue({
      invalidateQueries: jest.fn().mockResolvedValue(undefined),
    });
    (useMutation as jest.Mock).mockImplementation((options) => ({
      isPending: false,
      mutate: (status: unknown) => {
        void Promise.resolve(options.mutationFn(status)).then(
          options.onSuccess,
          options.onError
        );
      },
    }));
    auth.requestAuth.mockResolvedValue({ success: true });
    (useIdentity as jest.Mock).mockReturnValue({ profile });
    (useProfileBlockState as jest.Mock).mockReturnValue({
      isBlocked: false,
      canManage: true,
      isLoading: false,
      isBlocking: false,
      isUnblocking: false,
      block: jest.fn().mockResolvedValue(undefined),
      unblock: jest.fn(),
    });
    (useQuery as jest.Mock).mockImplementation(({ queryKey }) => ({
      isFetched: true,
      data:
        queryKey[0] === "PROFILE_CIC_STATEMENTS"
          ? [{ statement_type: "BIO", statement_group: "GENERAL" }]
          : undefined,
    }));
  });

  it.each([
    {
      blocked: false,
      trigger: "Block profile",
      title: "Bloquer @bob ?",
      message: "Masquez son contenu",
      confirm: "Bloquer le profil",
      moderator: "Suspendre le profil",
    },
    {
      blocked: true,
      trigger: "Unblock",
      title: "Débloquer @bob ?",
      message: "Son contenu et son activité seront à nouveau visibles.",
      confirm: "Débloquer",
      moderator: "Rétablir le profil",
    },
  ])(
    "localizes $confirm and keeps moderator review separate",
    async ({ blocked, trigger, title, message, confirm, moderator }) => {
      await loadLocaleMessages("fr-FR");
      mockIsModerator = true;
      mockIsSuspended = blocked;
      const bob = { ...profile, id: "profile-bob" };
      jest
        .mocked(useIdentity)
        .mockReturnValue({ profile: bob, isLoading: false });
      const block = jest.fn();
      const unblock = jest.fn();
      jest.mocked(useProfileBlockState).mockReturnValue({
        canManage: true,
        isBlocked: blocked,
        isLoading: false,
        isBlocking: false,
        isUnblocking: false,
        block,
        unblock,
      });
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <AuthContext.Provider value={auth}>
            <UserPageHeaderClient
              profile={bob}
              handleOrWallet="bob"
              fallbackMainAddress="0x1"
              defaultBanner1="#000000"
              defaultBanner2="#111111"
              initialStatements={[]}
              profileEnabledAt={null}
              followersCount={5}
              cmsWebsiteHref={null}
            />
          </AuthContext.Provider>
        </RouteLanguageContext.Provider>
      );

      fireEvent.click(screen.getByRole("button", { name: trigger }));
      const dialog = screen.getByRole("dialog", { name: title });
      expect(dialog).toHaveTextContent(message);
      expect(
        within(dialog).getByRole("button", { name: confirm })
      ).toBeVisible();
      fireEvent.click(within(dialog).getByRole("button", { name: "Annuler" }));
      expect(dialog).not.toBeInTheDocument();
      expect(block).not.toHaveBeenCalled();
      expect(unblock).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: moderator }));
      expect(useRouterMock().push).toHaveBeenCalledWith(
        "/content-moderation/checks?profile=profile-bob"
      );
      expect(block).not.toHaveBeenCalled();
      expect(unblock).not.toHaveBeenCalled();
    }
  );

  it("opens developer profile review without changing personal block state", async () => {
    mockIsModerator = true;
    (useIdentity as jest.Mock).mockReturnValue({
      profile: { ...profile, id: "profile-bob" },
    });
    (useContentModeratorAccess as jest.Mock).mockReturnValue({
      data: { moderator: true },
    });
    const block = jest.fn();
    const unblock = jest.fn();
    (useProfileBlockState as jest.Mock).mockReturnValue({
      isBlocked: true,
      canManage: true,
      isLoading: false,
      isBlocking: false,
      isUnblocking: false,
      block,
      unblock,
    });

    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{ ...profile, id: "profile-bob" }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("button", { name: "Block profile" })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suspend Profile" }));
    await waitFor(() =>
      expect(useRouterMock().push).toHaveBeenCalledWith(
        "/content-moderation/checks?profile=profile-bob"
      )
    );
    expect(block).not.toHaveBeenCalled();
    expect(unblock).not.toHaveBeenCalled();
  });

  it("refreshes statements from the canonical identity segment without seeding empty data", async () => {
    useParamsMock.mockReturnValue({ user: "Br%C3%9Cder" });
    try {
      render(
        <AuthContext.Provider value={auth}>
          <UserPageHeaderClient
            profile={{ ...profile, id: "profile-bruder" }}
            handleOrWallet="br%c3%9cder"
            fallbackMainAddress="0x1"
            defaultBanner1="#000000"
            defaultBanner2="#111111"
            initialStatements={[]}
            profileEnabledAt={null}
            followersCount={null}
            cmsWebsiteHref={null}
          />
        </AuthContext.Provider>
      );

      const statementsQuery = (useQuery as jest.Mock).mock.calls
        .map(([options]) => options)
        .findLast(
          (options) => options.queryKey[0] === "PROFILE_CIC_STATEMENTS"
        );
      expect(statementsQuery).toBeDefined();
      // An empty server snapshot must not count as fresh client data.
      expect(statementsQuery).not.toHaveProperty("initialData");
      expect(typeof statementsQuery.queryFn).toBe("function");

      await statementsQuery.queryFn();
      // The same segment the server loader requests for this identity.
      expect(commonApiFetch).toHaveBeenLastCalledWith({
        endpoint: "profiles/br%C3%BCder/cic/statements",
      });
    } finally {
      useParamsMock.mockReturnValue({ user: "bob" });
    }
  });

  it("does not expose profile suspension controls to non-moderators", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{ ...profile, id: "profile-bob" }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("button", { name: "Suspend Profile" })
    ).not.toBeInTheDocument();
  });

  it("puts no validator mark on the picture of an identity that validates", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{ ...profile, validator_since: Date.UTC(2026, 10, 13) }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: "BIO",
              statement_group: "GENERAL",
            } as any,
          ]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("follow")).toBeInTheDocument();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
  });

  it("renders follow button and about section", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: "BIO",
              statement_group: "GENERAL",
            } as any,
          ]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("follow")).toBeInTheDocument();
    expect(screen.getByTestId("about")).toBeInTheDocument();
    expect(screen.queryByTestId("subscription-status")).not.toBeInTheDocument();
  });

  it.each([
    ["a document the holder signed clears it", false, false],
    ["the import's own document has none", true, true],
  ])("shows 6529.io's About, or none, where %s", (_, imported, shown) => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            { statement_type: "BIO", statement_group: "GENERAL" } as any,
          ]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
          initialDocument={{
            about: null,
            picture: null,
            bannerImage: null,
            bannerColors: null,
            website: null,
            sitePicture: false,
            siteBanner: false,
            imported,
          }}
        />
      </AuthContext.Provider>
    );
    expect(screen.queryByTestId("about") !== null).toBe(shown);
  });

  it.each([
    { proxy: true, wallet: "", showsMessage: false },
    { proxy: false, wallet: "", showsMessage: true },
    { proxy: true, wallet: "0xbob", showsMessage: true },
  ])(
    "checks whether a proxy can message this recipient (proxy: $proxy, wallet: $wallet)",
    ({ proxy, wallet, showsMessage }) => {
      jest.mocked(isE2eeEnabled).mockReturnValue(true);
      const recipient = {
        ...profile,
        id: "profile-bob",
        primary_wallet: wallet,
      };
      (useIdentity as jest.Mock).mockReturnValue({ profile: recipient });

      render(
        <AuthContext.Provider
          value={{
            ...auth,
            activeProfileProxy: proxy ? { id: "proxy-1" } : null,
          }}
        >
          <UserPageHeaderClient
            profile={recipient}
            handleOrWallet="bob"
            fallbackMainAddress="0x1"
            defaultBanner1="#000000"
            defaultBanner2="#111111"
            initialStatements={[]}
            profileEnabledAt={null}
            followersCount={5}
            cmsWebsiteHref={null}
          />
        </AuthContext.Provider>
      );

      expect(
        screen.queryAllByRole("button", { name: "Direct Message" })
      ).toHaveLength(showsMessage ? 1 : 0);
    }
  );

  it("keeps DM available, moves Unblock into the action row, and confirms it", async () => {
    const unblock = jest.fn().mockResolvedValue(undefined);
    (useIdentity as jest.Mock).mockReturnValue({
      profile: {
        ...profile,
        id: "profile-bob",
        primary_wallet: "0xbob",
      },
    });
    (useProfileBlockState as jest.Mock).mockReturnValue({
      isBlocked: true,
      canManage: true,
      isLoading: false,
      isBlocking: false,
      isUnblocking: false,
      block: jest.fn().mockResolvedValue(undefined),
      unblock,
    });

    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{
            ...profile,
            id: "profile-bob",
            primary_wallet: "0xbob",
          }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(screen.getByTestId("follow")).toHaveTextContent("Unblock");
    fireEvent.click(screen.getByRole("button", { name: "Direct Message" }));
    const href = new URL(
      useRouterMock().push.mock.calls[0][0],
      "https://6529.io"
    );
    expect(href.pathname).toBe("/messages/new");
    const { result } = renderHook(() =>
      useE2eeComposePrefill(
        "profile",
        href.searchParams.get(PROFILE_MESSAGE_PREFILL_PARAM)
      )
    );
    expect(result.current).toMatchObject({
      ownerProfileId: "profile-alice",
      people: [{ profileId: "profile-bob", handle: "bob", wallet: "0xbob" }],
      source: "profile",
    });
    expect(
      screen.queryByRole("button", { name: "Mute" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Blocked")).toBeInTheDocument();
    expect(screen.getByText("Blocked").parentElement).toHaveClass(
      "tw-border-red/35",
      "tw-bg-red/10",
      "tw-text-red"
    );
    fireEvent.click(screen.getByRole("button", { name: "Unblock" }));
    expect(unblock).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Unblock @bob?" });
    expect(dialog).toHaveTextContent(
      "Their content and activity will be visible again. You won’t automatically follow them."
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Unblock" }));
    await waitFor(() => expect(unblock).toHaveBeenCalledTimes(1));
  });

  it("shows public suspended and viewer-specific blocked states independently", () => {
    mockIsSuspended = true;
    (useProfileBlockState as jest.Mock).mockReturnValue({
      isBlocked: true,
      canManage: true,
      isLoading: false,
      isBlocking: false,
      isUnblocking: false,
      block: jest.fn(),
      unblock: jest.fn(),
    });

    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{ ...profile, id: "profile-bob" }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(screen.getByText("Suspended")).toBeVisible();
    expect(screen.getByText("Suspended").parentElement).toHaveClass(
      "tw-border-amber-400/35",
      "tw-bg-amber-400/10",
      "tw-text-amber-300"
    );
    expect(screen.getByText("Blocked")).toBeVisible();
  });

  it("offers profile blocking from the action menu and confirms it", async () => {
    const block = jest.fn().mockResolvedValue(undefined);
    (useIdentity as jest.Mock).mockReturnValue({
      profile: {
        ...profile,
        id: "profile-bob",
        primary_wallet: "0xbob",
      },
    });
    (useProfileBlockState as jest.Mock).mockReturnValue({
      isBlocked: false,
      canManage: true,
      isLoading: false,
      isBlocking: false,
      isUnblocking: false,
      block,
      unblock: jest.fn().mockResolvedValue(undefined),
    });

    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={{
            ...profile,
            id: "profile-bob",
            primary_wallet: "0xbob",
          }}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      within(screen.getByTestId("profile-actions")).queryByRole("button", {
        name: "Mute",
      })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mute notifications" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Block profile" }));
    const dialog = screen.getByRole("dialog", { name: "Block @bob?" });
    expect(dialog).toHaveTextContent(
      "Hide their content, mute their activity and unfollow them. They won’t be notified."
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Block profile" })
    );
    await waitFor(() => expect(block).toHaveBeenCalledTimes(1));
  });

  it("keeps the owner's handle links directly after the network details", () => {
    render(
      <AuthContext.Provider value={ownProfileAuth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );
    const name = screen.getByTestId("name");
    const links = screen.getByTestId("handle-links");
    const details = links.previousElementSibling;
    expect(details).toHaveAttribute("data-header-details");
    expect(
      name.compareDocumentPosition(links) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(links).toHaveAttribute("data-handle", "bob");
  });

  it("keeps owner shortcuts without the old editor after the identity move", () => {
    render(
      <AuthContext.Provider value={ownProfileAuth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: "BIO",
              statement_group: "GENERAL",
            } as any,
          ]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(screen.queryByTestId("follow")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit profile", hidden: true })
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("subscription-status")).toHaveAttribute(
      "data-layout",
      "button"
    );
    const preferencesButtons = screen.getAllByRole("link", {
      name: "Preferences",
    });
    expect(preferencesButtons).toHaveLength(2);
    expect(preferencesButtons[0]).toHaveClass(
      "tw-size-11",
      "!tw-bg-transparent"
    );
    expect(screen.getByTestId("banner").parentElement).toContainElement(
      preferencesButtons[0]!
    );
    preferencesButtons.slice(1).forEach((preferencesButton) => {
      expect(preferencesButton).toHaveClass(
        "!tw-border-white/10",
        "!tw-bg-iron-950",
        "tw-shadow-md",
        "tw-shadow-black/40"
      );
    });
    preferencesButtons.forEach((preferencesButton) => {
      expect(preferencesButton).toHaveAttribute(
        "href",
        "/preferences?from=profile"
      );
    });
  });

  it.each([true, false, undefined])(
    "before the move, only enables editing for a confirmed direct session (%s)",
    (isDirectProfileSession) => {
      jest.mocked(useIdentityEditingPaused).mockReturnValue(false);
      render(
        <AuthContext.Provider
          value={{ ...ownProfileAuth, isDirectProfileSession }}
        >
          <UserPageHeaderClient
            profile={profile}
            handleOrWallet="bob"
            fallbackMainAddress="0x1"
            defaultBanner1="#000000"
            defaultBanner2="#111111"
            initialStatements={[
              {
                statement_type: STATEMENT_TYPE.BIO,
                statement_group: STATEMENT_GROUP.GENERAL,
              } as CicStatement,
            ]}
            profileEnabledAt={null}
            followersCount={0}
          />
        </AuthContext.Provider>
      );
      expect(
        screen.queryAllByRole("button", { name: "Edit profile" }).length > 0
      ).toBe(isDirectProfileSession === true);
    }
  );

  it("links to preferences from your own profile", () => {
    render(
      <AuthContext.Provider value={ownProfileAuth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    screen
      .getAllByRole("link", { name: "Preferences" })
      .forEach((preferencesLink) => {
        expect(preferencesLink).toHaveAttribute(
          "href",
          "/preferences?from=profile"
        );
      });
  });

  it.each([
    { connectedProfile: null, hasActions: false },
    { connectedProfile: { id: "viewer", handle: null }, hasActions: true },
  ])(
    "keeps profile actions scoped to connected viewers: $hasActions",
    ({ connectedProfile, hasActions }) => {
      render(
        <AuthContext.Provider value={{ ...auth, connectedProfile }}>
          <UserPageHeaderClient
            profile={profile}
            handleOrWallet="bob"
            fallbackMainAddress="0x1"
            defaultBanner1="#000000"
            defaultBanner2="#111111"
            initialStatements={[]}
            profileEnabledAt={null}
            followersCount={5}
            cmsWebsiteHref={null}
          />
        </AuthContext.Provider>
      );
      expect(screen.queryByTestId("profile-actions-menu") !== null).toBe(
        hasActions
      );
    }
  );

  it("does not show preferences when viewing another profile", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("link", { name: "Preferences" })
    ).not.toBeInTheDocument();
  });

  it("does not show preferences while using a profile proxy", () => {
    render(
      <AuthContext.Provider value={proxiedOwnProfileAuth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("link", { name: "Preferences" })
    ).not.toBeInTheDocument();
  });

  it.each([
    ["en-US", "Open bob website", "Website"],
    ["fr-FR", "Ouvrir le site web bob", "Site web"],
  ] as const)(
    "labels both profile website links in %s",
    async (locale, name, label) => {
      await loadLocaleMessages(locale);
      render(
        <RouteLanguageContext.Provider value={locale}>
          <AuthContext.Provider value={auth}>
            <UserPageHeaderClient
              profile={profile}
              handleOrWallet="bob"
              fallbackMainAddress="0x1"
              defaultBanner1="#000000"
              defaultBanner2="#111111"
              initialStatements={[]}
              profileEnabledAt="2024-01-01T00:00:00Z"
              followersCount={5}
              cmsWebsiteHref="/bob/index.html"
            />
          </AuthContext.Provider>
        </RouteLanguageContext.Provider>
      );

      const websiteLinks = screen.getAllByRole("link", { name });
      expect(websiteLinks).toHaveLength(2);
      for (const websiteLink of websiteLinks) {
        expect(websiteLink).toHaveAttribute("href", "/bob/index.html");
        expect(websiteLink).toHaveAttribute("lang", locale);
        expect(websiteLink).toHaveTextContent(label);
      }
    }
  );

  it("does not render profile website link without a primary CMS site", () => {
    render(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt="2024-01-01T00:00:00Z"
          followersCount={5}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("link", { name: "Open bob website" })
    ).not.toBeInTheDocument();
  });

  it.each([
    ["owner", ownProfileAuth, true],
    ["visitor", auth, false],
    ["proxy", proxiedOwnProfileAuth, false],
  ] as const)(
    "hydrates without mismatches when the %s session is ready before the header",
    async (viewer, clientAuth, showsPreferences) => {
      const header = (value: typeof auth) => (
        <AuthContext.Provider value={value}>
          <UserPageHeaderClient
            profile={profile}
            handleOrWallet="bob"
            fallbackMainAddress="0x1"
            defaultBanner1="#000000"
            defaultBanner2="#111111"
            initialStatements={[]}
            profileEnabledAt={null}
            followersCount={null}
            cmsWebsiteHref={null}
          />
        </AuthContext.Provider>
      );
      (useSeizeConnectContext as jest.Mock).mockReturnValue({
        address: undefined,
      });
      const container = document.createElement("div");
      container.innerHTML = renderToString(
        header({ ...auth, connectedProfile: null })
      );
      document.body.append(container);
      expect(
        within(container).queryByRole("link", { name: "Preferences" })
      ).not.toBeInTheDocument();

      (useSeizeConnectContext as jest.Mock).mockReturnValue({ address: "0x1" });
      const onRecoverableError = jest.fn();
      let root: Root | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, header(clientAuth), {
            onRecoverableError,
          });
        });

        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(
          within(container).queryAllByRole("link", { name: "Preferences" })
            .length > 0
        ).toBe(showsPreferences);
        expect(
          within(container).queryAllByTestId("subscription-status")
        ).toHaveLength(viewer === "owner" ? 1 : 0);
        expect(within(container).queryAllByTestId("follow").length > 0).toBe(
          viewer === "visitor"
        );
      } finally {
        act(() => root?.unmount());
        container.remove();
        (useSeizeConnectContext as jest.Mock).mockReturnValue({
          address: "0x1",
        });
      }
    }
  );

  it("hydrates the streamed header from its server snapshot when the shared cache filled first", async () => {
    const bio = [
      {
        statement_type: STATEMENT_TYPE.BIO,
        statement_group: STATEMENT_GROUP.GENERAL,
      } as CicStatement,
    ];
    let cachedStatements: CicStatement[] | undefined;
    (useQuery as jest.Mock).mockImplementation(({ queryKey }) => ({
      isFetched: true,
      data:
        queryKey[0] === "PROFILE_CIC_STATEMENTS" ? cachedStatements : undefined,
    }));
    // The server snapshot has no statements, e.g. because its request failed.
    const header = () => (
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[]}
          profileEnabledAt={null}
          followersCount={null}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(header());
    expect(within(container).queryByTestId("about")).not.toBeInTheDocument();

    // Another part of the profile page fetched the statements in the browser
    // before the streamed header hydrated.
    cachedStatements = bio;
    const onRecoverableError = jest.fn();
    let root: Root | undefined;
    await act(async () => {
      root = hydrateRoot(container, header(), { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(within(container).getByTestId("about")).toBeInTheDocument();
    act(() => root?.unmount());
    container.remove();
  });

  it("shows one website link in the profile details at all web widths", () => {
    (useQuery as jest.Mock).mockImplementation(() => ({
      isFetched: true,
      data: undefined,
    }));
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: STATEMENT_TYPE.WEBSITE,
              statement_group: STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT,
              statement_value: "https://example.org/bob",
            } as CicStatement,
          ]}
          profileEnabledAt={null}
          followersCount={null}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );
    expect(container.querySelectorAll("a[data-header-website]")).toHaveLength(
      1
    );
    const link = container.querySelector(
      "[data-header-details] a[data-header-website]"
    );
    expect(link).toHaveAttribute("href", "https://example.org/bob");
    expect(link).toHaveTextContent("example.org/bob");
    // A long address wraps inside the header: the link keeps to its width,
    // and the address, not the icon, gives way.
    expect(link).toHaveClass("tw-max-w-full");
    const label = link!.lastElementChild;
    expect(label).toHaveTextContent("example.org/bob");
    expect(label).toHaveClass("tw-min-w-0", "tw-break-all");
    expect(link!.firstElementChild).toHaveClass("tw-shrink-0");
  });

  it.each([
    [
      "the holder's document's website, its label cut short",
      `https://northlight.example/${"skies/".repeat(20)}`,
    ],
    ["no website where the holder's document has none", null],
  ])("shows %s, never 6529.io's in its place", (_, website) => {
    (useQuery as jest.Mock).mockImplementation(() => ({
      isFetched: true,
      data: undefined,
    }));
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: STATEMENT_TYPE.WEBSITE,
              statement_group: STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT,
              statement_value: "https://example.org/bob",
            } as CicStatement,
          ]}
          profileEnabledAt={null}
          followersCount={null}
          cmsWebsiteHref={null}
          initialDocument={{
            about: null,
            picture: null,
            bannerImage: null,
            bannerColors: null,
            website,
            sitePicture: false,
            siteBanner: false,
            imported: false,
          }}
        />
      </AuthContext.Provider>
    );
    const links = container.querySelectorAll("a[data-header-website]");
    if (website === null) {
      expect(links).toHaveLength(0);
      return;
    }
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute("href", website);
      expect(link).toHaveAttribute("title", website);
      const label = link.lastElementChild!.textContent!;
      expect(Array.from(label)).toHaveLength(WEBSITE_LABEL_MAX);
      expect(label.startsWith("northlight.example/skies/")).toBe(true);
      expect(label.endsWith("…")).toBe(true);
    }
  });

  it("server-renders the snapshot bio while the shared statements query is still empty", () => {
    // The page's own statements section creates this query before the
    // streamed header renders, so the server cache has no data for it yet.
    (useQuery as jest.Mock).mockImplementation(() => ({
      isFetched: false,
      data: undefined,
    }));
    const html = renderToString(
      <AuthContext.Provider value={auth}>
        <UserPageHeaderClient
          profile={profile}
          handleOrWallet="bob"
          fallbackMainAddress="0x1"
          defaultBanner1="#000000"
          defaultBanner2="#111111"
          initialStatements={[
            {
              statement_type: STATEMENT_TYPE.BIO,
              statement_group: STATEMENT_GROUP.GENERAL,
            } as CicStatement,
          ]}
          profileEnabledAt={null}
          followersCount={null}
          cmsWebsiteHref={null}
        />
      </AuthContext.Provider>
    );

    expect(html).toContain('data-testid="about"');
  });
});
