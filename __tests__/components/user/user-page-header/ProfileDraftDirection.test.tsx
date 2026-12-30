import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { AuthContext, useAuth } from "@/components/auth/Auth";
import DocumentLanguage from "@/components/providers/DocumentLanguage";
import UserPageHeaderAboutEdit from "@/components/user/user-page-header/about/UserPageHeaderAboutEdit";
import UserPageHeaderEditName from "@/components/user/user-page-header/name/UserPageHeaderEditName";
import { ProfileConnectedStatus } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { formatInteger } from "@/i18n/format";
import { loadLocaleMessages, t } from "@/i18n/messages";
import {
  commonApiDelete,
  commonApiFetch,
  commonApiPost,
} from "@/services/api/common-api";

jest.mock("next/navigation", () => ({
  useParams: () => ({ user: "alice" }),
  usePathname: () => "/alice",
  useRouter: () => ({ replace: jest.fn() }),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiDelete: jest.fn(),
  commonApiPost: jest.fn(),
}));

const owner = { id: "profile-1", handle: "alice" } as ApiIdentity;
const requestAuth = jest.fn();

function ConnectedOwner({ children }: { readonly children: ReactNode }) {
  const auth = useAuth();
  return (
    <AuthContext.Provider
      value={{
        ...auth,
        connectedProfile: owner,
        connectionStatus: ProfileConnectedStatus.HAVE_PROFILE,
        isAuthenticated: true,
        isDirectProfileSession: true,
        requestAuth,
      }}
    >
      <DocumentLanguage />
      {children}
    </AuthContext.Provider>
  );
}

afterEach(() => {
  act(() => setLanguagePreference(null));
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  jest.clearAllMocks();
});

describe.each(["ar", "fa-IR", "he-IL", "ur-PK"] as const)(
  "Connected profile drafts in %s",
  (locale) => {
    beforeEach(async () => {
      await loadLocaleMessages(locale);
      setLanguagePreference(locale);
    });

    it("keeps the About selection and localized count across direction changes", async () => {
      const user = userEvent.setup();
      render(
        <ConnectedOwner>
          <UserPageHeaderAboutEdit
            profile={owner}
            statement={null}
            onClose={jest.fn()}
          />
        </ConnectedOwner>
      );
      const label = "user.profileHeader.aboutEdit.textareaLabel";
      const input = screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: t(locale, label),
      });
      const save = screen.getByRole("button", {
        name: t(locale, "user.profileHeader.aboutEdit.save"),
      });
      expect(input).toHaveAttribute("dir", "auto");
      expect(save).toBeDisabled();
      await user.tab();
      expect(input).toHaveFocus();
      const draft = "Art 6529 · فن · هنر · אמנות · فنون";
      await user.paste(draft);
      input.setSelectionRange(4, 8);
      for (const next of ["en-US", locale] as const) {
        act(() => setLanguagePreference(next));
        expect(document.documentElement.lang).toBe(next);
        expect(document.documentElement.dir).toBe(
          next === "en-US" ? "ltr" : "rtl"
        );
        expect(input).toHaveAccessibleName(t(next, label));
        expect(input).toHaveAccessibleDescription(
          t(next, "user.profileHeader.aboutEdit.characterCount", {
            count: formatInteger(next, draft.length),
            max: formatInteger(next, 500),
          })
        );
        expect(input).toHaveValue(draft);
        expect(input).toHaveFocus();
        expect(input.selectionStart).toBe(4);
        expect(input.selectionEnd).toBe(8);
        expect(save).toHaveAccessibleName(
          t(next, "user.profileHeader.aboutEdit.save")
        );
        expect(save).toBeEnabled();
      }
      expect(requestAuth).not.toHaveBeenCalled();
      expect(commonApiPost).not.toHaveBeenCalled();
      expect(commonApiDelete).not.toHaveBeenCalled();
    });

    it("retains the username and its availability feedback without another lookup", async () => {
      const user = userEvent.setup();
      const message = "alice2 · غير متاح";
      jest.mocked(commonApiFetch).mockResolvedValueOnce({
        available: false,
        message,
      });
      render(
        <ConnectedOwner>
          <UserPageHeaderEditName
            profile={owner}
            embedded
            onClose={jest.fn()}
          />
        </ConnectedOwner>
      );
      const label = "user.profileHeader.edit.username";
      const input = screen.getByRole("textbox", { name: t(locale, label) });
      expect(input).toHaveAttribute("dir", "auto");
      await user.tab();
      await user.keyboard("{End}2");
      expect(await screen.findByText(message)).toHaveAttribute("dir", "auto");
      act(() => setLanguagePreference("en-US"));
      expect(input).toHaveAccessibleName("Username");
      expect(input).toHaveAccessibleDescription(message);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveValue("alice2");
      expect(input).toHaveFocus();
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
      expect(commonApiFetch).toHaveBeenCalledTimes(1);
      expect(commonApiFetch).toHaveBeenCalledWith(
        expect.objectContaining({ endpoint: "profiles/alice2/availability" })
      );
      expect(requestAuth).not.toHaveBeenCalled();
      expect(commonApiPost).not.toHaveBeenCalled();
    });
  }
);
