import { render, screen } from "@testing-library/react";
import AppWalletPageClient from "@/app/tools/app-wallets/[app-wallet-address]/page.client";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { generateMetadata } from "@/app/tools/app-wallets/[app-wallet-address]/page";
import { publicEnv } from "@/config/env";
import React from "react";

const domain = new URL(publicEnv.BASE_ENDPOINT).hostname;

jest.mock("next/dynamic", () => () => (p: any) => (
  <div data-testid="wallet" {...p} />
));

jest.mock("@/helpers/Helpers", () => ({
  formatAddress: jest.fn((a: string) => `fmt-${a}`),
}));

const mockSetTitle = jest.fn();
let mockLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock(
  "@/components/app-wallets/AppWallet",
  () =>
    ({ address }: { readonly address: string }) => <span>{address}</span>
);

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: mockSetTitle,
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("App Wallet page", () => {
  it("changes the title language without changing the wallet address", () => {
    mockLocale = "en-US";
    const { rerender } = render(<AppWalletPageClient address="0xdef" />);
    expect(mockSetTitle).toHaveBeenLastCalledWith(
      "fmt-0xdef | App Wallets | 6529.io"
    );
    mockLocale = "fr-FR";
    rerender(<AppWalletPageClient address="0xdef" />);
    expect(mockSetTitle).toHaveBeenLastCalledWith(
      "fmt-0xdef | Portefeuilles d'application | 6529.io"
    );
    expect(screen.getByText("0xdef")).toBeVisible();
  });

  it("exposes metadata", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ "app-wallet-address": "0xdef" }),
    });
    expect(meta.title).toEqual("fmt-0xdef | App Wallets | 6529.io");
    expect(meta.description).toEqual(
      `${t(DEFAULT_LOCALE, "pageMetadata.appWallet.description")} | ${domain}`
    );
  });
});
