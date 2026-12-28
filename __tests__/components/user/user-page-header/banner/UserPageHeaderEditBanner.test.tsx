import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import UserPageHeaderEditBanner from "@/components/user/user-page-header/banner/UserPageHeaderEditBanner";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";

let capturedBgProps: any;
let capturedSaveProps: any;

jest.mock(
  "@/components/user/settings/UserSettingsBackground",
  () => (props: any) => {
    capturedBgProps = props;
    return <div data-testid="background" />;
  }
);

jest.mock("@/components/user/settings/UserSettingsSave", () => (props: any) => {
  capturedSaveProps = props;
  return (
    <button data-testid="save" type="submit" disabled={props.disabled}>
      save
    </button>
  );
});

const mutateAsync = jest.fn();

jest.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ mutateAsync }),
}));

const profile: ApiIdentity = {
  handle: "alice",
  classification: "Pseudonym" as any,
  banner1: "#111111",
  banner2: "#222222",
  primary_wallet: "0xabc",
  pfp: "pfp",
} as any;

function renderComponent(onBusyChange?: (isBusy: boolean) => void) {
  return render(
    <AuthContext.Provider
      value={
        {
          setToast: jest.fn(),
          requestAuth: jest.fn().mockResolvedValue({ success: true }),
        } as any
      }
    >
      <ReactQueryWrapperContext.Provider
        value={{ onProfileEdit: jest.fn() } as any}
      >
        <UserPageHeaderEditBanner
          profile={profile}
          defaultBanner1="#000"
          defaultBanner2="#fff"
          onBusyChange={onBusyChange}
          onClose={jest.fn()}
        />
      </ReactQueryWrapperContext.Provider>
    </AuthContext.Provider>
  );
}

describe("UserPageHeaderEditBanner", () => {
  it("renders in the shared responsive profile cover dialog", () => {
    renderComponent();

    expect(
      screen.getByRole("dialog", { name: "Profile cover" })
    ).toBeInTheDocument();
    expect(capturedSaveProps.responsiveWidthClassName).toBe("md:tw-w-auto");
  });

  it("keeps the selected banner mode and unsaved color when the language changes", async () => {
    await loadLocaleMessages("es-ES");
    renderComponent();
    const tabs = screen.getByRole("tablist", { name: "Banner editor mode" });
    act(() => capturedBgProps.setBgColor1("#333333"));
    try {
      act(() => setLanguagePreference("es-ES"));
      expect(
        screen.getByRole("dialog", { name: "Portada del perfil" })
      ).toBeInTheDocument();
      const label = t("es-ES", "profileDisplay.controls.bannerEditorMode");
      expect(label).not.toBe("Banner editor mode");
      expect(tabs).toHaveAccessibleName(label);
      expect(
        screen.getByRole("tab", { name: "Degradado", selected: true })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("tab", { name: "Imagen", selected: false })
      ).toBeInTheDocument();
      expect(capturedBgProps.bgColor1).toBe("#333333");
      expect(capturedSaveProps.disabled).toBe(false);
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("enables save when background changes and submits update", async () => {
    const user = userEvent.setup();
    const onBusyChange = jest.fn();
    renderComponent(onBusyChange);
    expect(capturedSaveProps.disabled).toBe(true);

    act(() => {
      capturedBgProps.setBgColor1("#333333");
    });
    expect(capturedSaveProps.disabled).toBe(false);

    await user.click(screen.getByTestId("save"));

    expect(mutateAsync).toHaveBeenCalledWith({
      handle: "alice",
      classification: "Pseudonym",
      banner_1: "#333333",
      banner_2: "#222222",
      pfp_url: "pfp",
    });
    await waitFor(() => {
      expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    });
  });
});
