import ProfilePreferencesSettings from "@/components/header/ProfilePreferencesSettings";
import { useAuth } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import {
  createEmptyInlineGroupPayload,
  createInitialInlineGroupBuilderState,
} from "@/components/waves/create-wave/groups/createWaveInlineGroupBuilder";
import {
  ApiProfilePreferencesDirectMessagePolicyEnum as DirectMessagePolicy,
  ApiProfilePreferencesNotificationLevelEnum as NotificationLevel,
} from "@/generated/models/ApiProfilePreferences";
import { commonApiFetch, commonApiPut } from "@/services/api/common-api";
import * as authUtils from "@/services/auth/auth.utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DocumentLanguage from "@/components/providers/DocumentLanguage";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPut: jest.fn(),
}));
const mockSubmit = jest.fn();
jest.mock("@/hooks/groups/useGroupMutations", () => ({
  useGroupMutations: () => ({ submit: mockSubmit }),
}));
jest.mock("@/components/groups/assignment/GroupAssignmentDialog", () => ({
  __esModule: true,
  default: ({
    criteriaDraft,
    selectedGroup,
    contentError,
    isContentLoading,
    onRetry,
    onClose,
  }: React.ComponentProps<
    typeof import("@/components/groups/assignment/GroupAssignmentDialog").default
  >) => {
    const { createInitialInlineGroupBuilderState: makeDraft } =
      jest.requireActual<
        typeof import("@/components/waves/create-wave/groups/createWaveInlineGroupBuilder")
      >("@/components/waves/create-wave/groups/createWaveInlineGroupBuilder");
    const initial = criteriaDraft?.initial ?? makeDraft();
    return (
      <div role="dialog" aria-label="Who can message you">
        {contentError ? (
          <button type="button" onClick={onRetry}>
            Try again
          </button>
        ) : isContentLoading ? (
          <p>Loading saved criteria</p>
        ) : (
          <>
            {selectedGroup && (
              <p>Saved minimum {selectedGroup.group.level.min}</p>
            )}
            <p>Draft minimum {initial.draft.group.level.min}</p>
            <button
              type="button"
              onClick={() =>
                criteriaDraft?.onApply({
                  ...initial,
                  draft: {
                    ...initial.draft,
                    group: {
                      ...initial.draft.group,
                      level: { min: 25, max: null },
                    },
                  },
                })
              }
            >
              Done
            </button>
          </>
        )}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    );
  },
}));

const preferences = {
  direct_message_policy: DirectMessagePolicy.Everyone,
  direct_message_group_id: null as string | null,
  direct_message_allow_people_i_follow: true,
  direct_message_group_unavailable: false,
  notification_level: NotificationLevel.All,
  notifications: {
    direct_messages: true,
    mentions_replies_quotes: true,
    reactions_votes_boosts: true,
    new_followers: true,
    rep_and_nic: true,
    subscription_coverage: true,
  },
};

const existingGroup = {
  id: "group-1",
  name: "Wave access",
  is_private: false,
  group: {
    ...createEmptyInlineGroupPayload().group,
    identity_group_id: null,
    excluded_identity_group_id: null,
    level: { min: 15, max: null },
  },
};

function seedPreferences(overrides: Partial<typeof preferences> = {}) {
  const saved = { ...preferences, ...overrides };
  jest.mocked(commonApiFetch).mockImplementation(async ({ endpoint }) => {
    if (endpoint === "profile-preferences") return { ...saved };
    if (endpoint === "groups/group-1") return existingGroup;
    throw new Error("Group could not be loaded");
  });
  jest.mocked(commonApiPut).mockImplementation(async ({ body }) => {
    const fields = body as Partial<typeof preferences>;
    const notifications = { ...saved.notifications, ...fields.notifications };
    Object.assign(saved, fields, { notifications });
    return { ...saved };
  });
}

const saveButton = () => screen.getByRole("button", { name: "Save" });

describe("ProfilePreferencesSettings", () => {
  beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({
      connectedProfile: { id: "profile-1", handle: "alice" },
      setToast: jest.fn(),
      requestAuth: jest.fn().mockResolvedValue({ success: true }),
    } as unknown as ReturnType<typeof useAuth>);
    seedPreferences();
    mockSubmit.mockResolvedValue({ ok: true, group: { id: "group-2" } });
  });

  afterEach(() => jest.clearAllMocks());

  it("names the loading status and limits spinner motion to motion-safe mode", async () => {
    render(<ProfilePreferencesSettings activeTab="notifications" />);
    const status = screen.getByRole("status", {
      name: "Loading profile preferences",
    });
    const spinner = status.firstElementChild;
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    expect(spinner).toHaveClass("motion-safe:tw-animate-spin");
    expect(spinner).not.toHaveClass("tw-animate-spin");
    await screen.findAllByRole("checkbox");
    expect(status).not.toBeInTheDocument();
  });

  it("keeps the preferences options as native controls with full-row labels", async () => {
    const view = render(
      <ProfilePreferencesSettings activeTab="notifications" />
    );
    const categoryCheckboxes = await screen.findAllByRole("checkbox");
    const notificationRadios = screen.getAllByRole("radio");
    expect(categoryCheckboxes).toHaveLength(6);
    expect(notificationRadios).toHaveLength(2);
    categoryCheckboxes.forEach((checkbox) => {
      expect(checkbox).toHaveClass("tw-peer", "tw-sr-only");
      expect(checkbox.closest("label")).toHaveClass("tw-min-h-12", "tw-w-full");
      expect(checkbox.nextElementSibling).toHaveClass(
        "tw-border-emerald-400/60",
        "tw-bg-emerald-500"
      );
    });
    view.rerender(<ProfilePreferencesSettings activeTab="messages" />);
    const messageRadios = screen.getAllByRole("radio");
    expect(messageRadios).toHaveLength(4);
    [...notificationRadios, ...messageRadios].forEach((radio) => {
      expect(radio).toHaveClass("tw-peer", "tw-sr-only");
      expect(radio.nextElementSibling).toHaveClass("tw-min-h-12", "tw-w-full");
    });
  });

  it.each(["ar", "fa-IR", "he-IL", "ur-PK"] as const)(
    "keeps keyboard focus and unsaved preferences through a %s language switch",
    async (locale) => {
      const user = userEvent.setup();
      await loadLocaleMessages(locale);
      const settings = (activeTab: "notifications" | "messages") => (
        <>
          <DocumentLanguage />
          <ProfilePreferencesSettings activeTab={activeTab} />
        </>
      );
      const view = render(settings("notifications"));
      try {
        const followers = await screen.findByRole("checkbox", {
          name: "New followers",
        });
        followers.focus();
        act(() => setLanguagePreference(locale));
        expect(document.documentElement.lang).toBe(locale);
        expect(document.documentElement.dir).toBe("rtl");
        expect(followers).toHaveAccessibleName(
          t(locale, "profilePreferences.notifications.category.new_followers")
        );
        expect(followers).toHaveFocus();
        expect(followers).toBeChecked();
        await user.keyboard(" ");
        expect(followers).not.toBeChecked();
        expect(
          screen.getByRole("button", {
            name: t(locale, "profilePreferences.save"),
          })
        ).toBeEnabled();

        view.rerender(settings("messages"));
        const criteria = screen.getByRole("radio", {
          name: t(locale, "profilePreferences.dm.GROUP_MEMBERS.label"),
        });
        await user.click(criteria);
        const save = screen.getByRole("button", {
          name: t(locale, "profilePreferences.save"),
        });
        expect(save).toBeDisabled();
        expect(save).toHaveAccessibleDescription(
          t(locale, "profilePreferences.dm.group.required")
        );
        criteria.focus();
        await user.keyboard("{ArrowDown}");
        const nobody = screen.getByRole("radio", {
          name: t(locale, "profilePreferences.dm.NOBODY.label"),
        });
        expect(nobody).toBeChecked();
        expect(nobody).toHaveFocus();
        expect(save).toBeEnabled();
        expect(save).not.toHaveAccessibleDescription();

        act(() => setLanguagePreference("en-US"));
        expect(document.documentElement.dir).toBe("ltr");
        expect(nobody).toHaveAccessibleName("Nobody");
        expect(nobody).toHaveFocus();
        expect(nobody).toBeChecked();
        view.rerender(settings("notifications"));
        expect(followers).toHaveAccessibleName("New followers");
        expect(followers).not.toBeChecked();
        expect(saveButton()).toBeEnabled();
        expect(commonApiPut).not.toHaveBeenCalled();
        expect(mockSubmit).not.toHaveBeenCalled();
      } finally {
        act(() => setLanguagePreference(null));
        document.documentElement.removeAttribute("lang");
        document.documentElement.removeAttribute("dir");
      }
    }
  );

  it("keeps DM policy choices together in the keyboard order", async () => {
    const user = userEvent.setup();
    render(<ProfilePreferencesSettings activeTab="messages" />);
    const criteria = await screen.findByRole("radio", {
      name: "People who meet my criteria",
    });
    await user.click(criteria);
    criteria.focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Set criteria" })).toHaveFocus();
    await user.tab();
    expect(
      screen.getByRole("checkbox", {
        name: /People I follow can always message me/,
      })
    ).toHaveFocus();
    criteria.focus();
    await user.keyboard("{ArrowDown}");
    const nobody = screen.getByRole("radio", { name: "Nobody" });
    expect(nobody).toBeChecked();
    expect(nobody).toHaveFocus();
  });

  it.each<"notifications" | "messages">(["notifications", "messages"])(
    "saves the tabs independently with %s saved first",
    async (firstTab) => {
      const user = userEvent.setup();
      const view = render(
        <ProfilePreferencesSettings activeTab="notifications" />
      );
      const notificationsToggle = await screen.findByRole("checkbox", {
        name: "New followers",
      });
      await user.click(notificationsToggle);
      expect(screen.queryByRole("radio", { name: "Nobody" })).toBeNull();
      view.rerender(<ProfilePreferencesSettings activeTab="messages" />);
      expect(
        screen.queryByRole("checkbox", { name: "New followers" })
      ).toBeNull();
      expect(screen.getByText(/add you to an encrypted group/i)).toBeVisible();
      await user.click(screen.getByRole("radio", { name: "Nobody" }));

      const bodies = {
        notifications: { notifications: { new_followers: false } },
        messages: { direct_message_policy: "NOBODY" },
      };
      const secondTab = firstTab === "messages" ? "notifications" : "messages";
      const saveOrder = [firstTab, secondTab] as const;
      for (const [index, tab] of saveOrder.entries()) {
        view.rerender(<ProfilePreferencesSettings activeTab={tab} />);
        await user.click(saveButton());
        await waitFor(() =>
          expect(commonApiPut).toHaveBeenNthCalledWith(index + 1, {
            endpoint: "profile-preferences",
            body: bodies[tab],
          })
        );
      }
      view.rerender(<ProfilePreferencesSettings activeTab="notifications" />);
      expect(
        screen.getByRole("checkbox", { name: "New followers" })
      ).not.toBeChecked();
      view.rerender(<ProfilePreferencesSettings activeTab="messages" />);
      expect(screen.getByRole("radio", { name: "Nobody" })).toBeChecked();
    }
  );

  it("saves the notification level on its own and keeps category choices", async () => {
    const user = userEvent.setup();
    render(<ProfilePreferencesSettings activeTab="notifications" />);
    await user.click(await screen.findByRole("radio", { name: "Essential" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("checkbox", { name: "New followers" })
      ).toBeNull()
    );
    await user.click(saveButton());
    await waitFor(() =>
      expect(commonApiPut).toHaveBeenCalledWith({
        endpoint: "profile-preferences",
        body: { notification_level: "ESSENTIAL_ONLY" },
      })
    );
    await user.click(screen.getByRole("radio", { name: "All" }));
    expect(
      screen.getByRole("checkbox", { name: "New followers" })
    ).toBeChecked();
  });

  it("requires criteria and saves them only from Messages Save", async () => {
    const user = userEvent.setup();
    const view = render(<ProfilePreferencesSettings activeTab="messages" />);
    await user.click(
      await screen.findByRole("radio", { name: "People who meet my criteria" })
    );
    expect(saveButton()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Set criteria" }));
    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(commonApiPut).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    expect(await screen.findByText("Draft minimum 25")).toBeVisible();
    view.rerender(<ProfilePreferencesSettings activeTab="notifications" />);
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "New followers" }));
    await user.click(saveButton());
    await waitFor(() =>
      expect(commonApiPut).toHaveBeenCalledWith({
        endpoint: "profile-preferences",
        body: { notifications: { new_followers: false } },
      })
    );
    view.rerender(<ProfilePreferencesSettings activeTab="messages" />);
    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    expect(await screen.findByText("Draft minimum 25")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(
      screen.getByRole("checkbox", {
        name: /People I follow can always message me/,
      })
    );
    await user.click(saveButton());
    await waitFor(() =>
      expect(commonApiPut).toHaveBeenCalledWith({
        endpoint: "profile-preferences",
        body: {
          direct_message_policy: "GROUP_MEMBERS",
          direct_message_group_id: "group-2",
          direct_message_allow_people_i_follow: false,
        },
      })
    );
    expect(mockSubmit).toHaveBeenCalledWith({
      currentHandle: "alice",
      publish: true,
      payload: {
        ...createInitialInlineGroupBuilderState().draft,
        name: "Can message me",
        group: {
          ...createEmptyInlineGroupPayload().group,
          level: { min: 25, max: null },
        },
        is_private: true,
      },
    });
  });

  it("starts from existing criteria and saves edits as a separate private group", async () => {
    seedPreferences({
      direct_message_policy: DirectMessagePolicy.GroupMembers,
      direct_message_group_id: "group-1",
    });
    const pendingGroup = Promise.withResolvers<typeof existingGroup>();
    const fetch = jest.mocked(commonApiFetch).getMockImplementation()!;
    jest
      .mocked(commonApiFetch)
      .mockImplementation((request) =>
        request.endpoint === "groups/group-1"
          ? pendingGroup.promise
          : fetch(request)
      );
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ProfilePreferencesSettings activeTab="messages" />
      </QueryClientProvider>
    );
    await user.click(
      await screen.findByRole("button", { name: "Edit criteria" })
    );
    expect(screen.getByText("Loading saved criteria")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
    pendingGroup.resolve(existingGroup);
    expect(await screen.findByText("Saved minimum 15")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Done" }));
    queryClient.removeQueries({ queryKey: [QueryKey.GROUP, "group-1"] });
    jest.mocked(commonApiFetch).mockImplementation(async (request) => {
      if (request.endpoint === "groups/group-1") throw new Error("Read failed");
      return fetch(request);
    });
    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    expect(await screen.findByText("Draft minimum 25")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(saveButton());
    await waitFor(() =>
      expect(commonApiPut).toHaveBeenCalledWith({
        endpoint: "profile-preferences",
        body: { direct_message_group_id: "group-2" },
      })
    );
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ is_private: true }),
      })
    );
  });

  it("reuses the created criteria if saving the preference fails and is retried", async () => {
    const user = userEvent.setup();
    jest
      .mocked(commonApiPut)
      .mockRejectedValueOnce(new Error("Could not save"));
    render(<ProfilePreferencesSettings activeTab="messages" />);
    await user.click(
      await screen.findByRole("radio", { name: "People who meet my criteria" })
    );
    await user.click(screen.getByRole("button", { name: "Set criteria" }));
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await user.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await user.click(saveButton());
    await waitFor(() => expect(commonApiPut).toHaveBeenCalledTimes(2));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it.each([
    { creator: "profile-1", savedGroupId: "group-2", createAttempts: 1 },
    { creator: "profile-2", savedGroupId: "group-3", createAttempts: 2 },
    { creator: null, savedGroupId: "group-3", createAttempts: 2 },
  ])(
    "checks the group creator when retrying after a profile switch ($creator)",
    async ({ creator, savedGroupId, createAttempts }) => {
      const user = userEvent.setup();
      const getWalletRole = jest.spyOn(authUtils, "getWalletRole");
      getWalletRole.mockReturnValue("alice");
      mockSubmit
        .mockImplementationOnce(async () => {
          getWalletRole.mockReturnValue("bob");
          return {
            ok: true,
            group: {
              id: "group-2",
              created_by: creator === null ? null : { id: creator },
            },
          };
        })
        .mockResolvedValue({ ok: true, group: { id: "group-3" } });
      try {
        const { setToast } = jest.mocked(useAuth).getMockImplementation()!();
        render(<ProfilePreferencesSettings activeTab="messages" />);
        await user.click(
          await screen.findByRole("radio", {
            name: "People who meet my criteria",
          })
        );
        await user.click(screen.getByRole("button", { name: "Set criteria" }));
        await user.click(await screen.findByRole("button", { name: "Done" }));
        await user.click(saveButton());
        await waitFor(() =>
          expect(setToast).toHaveBeenCalledWith({
            type: "error",
            message: expect.stringContaining("The active profile changed"),
          })
        );
        expect(commonApiPut).not.toHaveBeenCalled();
        getWalletRole.mockReturnValue("alice");
        await waitFor(() => expect(saveButton()).toBeEnabled());
        await user.click(saveButton());
        await waitFor(() =>
          expect(commonApiPut).toHaveBeenCalledWith({
            endpoint: "profile-preferences",
            body: {
              direct_message_policy: "GROUP_MEMBERS",
              direct_message_group_id: savedGroupId,
            },
          })
        );
        expect(mockSubmit).toHaveBeenCalledTimes(createAttempts);
      } finally {
        getWalletRole.mockRestore();
      }
    }
  );

  it("can switch to Everyone without resending the old group or notification settings", async () => {
    seedPreferences({
      direct_message_policy: DirectMessagePolicy.GroupMembers,
      direct_message_group_id: "group-1",
      direct_message_group_unavailable: true,
    });
    const user = userEvent.setup();
    render(<ProfilePreferencesSettings activeTab="messages" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /saved criteria are unavailable/i
    );
    await user.click(screen.getByRole("radio", { name: "Everyone" }));
    await user.click(saveButton());
    await waitFor(() =>
      expect(commonApiPut).toHaveBeenCalledWith({
        endpoint: "profile-preferences",
        body: { direct_message_policy: "EVERYONE" },
      })
    );
  });

  it("can retry loading the saved criteria without treating a fetch failure as deletion", async () => {
    seedPreferences({
      direct_message_policy: DirectMessagePolicy.GroupMembers,
      direct_message_group_id: "group-1",
    });
    const fetch = jest.mocked(commonApiFetch).getMockImplementation()!;
    jest.mocked(commonApiFetch).mockImplementation(async (request) => {
      if (request.endpoint === "groups/group-1")
        throw new Error("Transient failure");
      return fetch(request);
    });
    const user = userEvent.setup();
    render(<ProfilePreferencesSettings activeTab="messages" />);
    await user.click(
      await screen.findByRole("button", { name: "Edit criteria" })
    );
    const retry = await screen.findByRole("button", { name: "Try again" });
    jest.mocked(commonApiFetch).mockImplementation(fetch);
    await user.click(retry);
    expect(await screen.findByText("Saved minimum 15")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
