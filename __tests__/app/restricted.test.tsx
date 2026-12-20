import { act, render, screen, waitFor } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import React from "react";
import RestrictedPage from "@/app/restricted/page";
import { AuthContext } from "@/components/auth/Auth";
import { useRouter } from "next/navigation";
import { getStagingAuth } from "@/services/auth/auth.utils";

jest.mock("next/image", () => (props: any) => <img alt="" {...props} />);
jest.mock("@/app/access/page", () => ({
  LoginImage: (p: any) => <img alt="" {...p} />,
}));

jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/services/auth/auth.utils", () => ({ getStagingAuth: jest.fn() }));

const TestProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <AuthContext.Provider value={{ setTitle: jest.fn() } as any}>
    {children}
  </AuthContext.Provider>
);

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: jest.fn(),
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("Restricted page", () => {
  beforeEach(() => {
    (useRouter as jest.Mock).mockReturnValue({});
    (getStagingAuth as jest.Mock).mockReturnValue("token");
  });

  it("shows restricted message when response status 403", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 403,
      json: () => Promise.resolve({ image: "img", country: "US" }),
    }) as any;
    render(
      <TestProvider>
        <RestrictedPage />
      </TestProvider>
    );
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(await screen.findByDisplayValue(/restricted/)).toBeInTheDocument();
  });

  it.each([undefined, "JP"])(
    "updates a 403 notice without rechecking access for %s",
    async (country) => {
      await loadLocaleMessages("ja-JP");
      global.fetch = jest.fn().mockResolvedValue({
        status: 403,
        json: async () => ({ image: "img", country }),
      });
      render(<RestrictedPage />, { wrapper: TestProvider });
      const message = country
        ? "Access from your country (JP) is restricted"
        : "Access from your country is restricted";
      expect(await screen.findByDisplayValue(message)).toBeDisabled();
      try {
        act(() => saveLanguagePreference("ja-JP"));
        const translated = country
          ? t("ja-JP", "interface.restrictedCountry", { country })
          : t("ja-JP", "interface.restrictedAccess");
        expect(screen.getByDisplayValue(translated)).toBeDisabled();
        expect(fetch).toHaveBeenCalledTimes(1);
      } finally {
        act(() => saveLanguagePreference(null));
      }
    }
  );

  it("shows go message when allowed", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      json: () => Promise.resolve({ image: "img" }),
    }) as any;
    render(
      <TestProvider>
        <RestrictedPage />
      </TestProvider>
    );
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(
      await screen.findByDisplayValue("Go to 6529.io")
    ).toBeInTheDocument();
  });
});
