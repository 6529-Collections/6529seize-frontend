// @ts-nocheck
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import MemeAccountingPage, {
  generateMetadata,
} from "@/app/meme-accounting/page";
import { AuthContext } from "@/components/auth/Auth";
import { publicEnv } from "@/config/env";
import { render, screen } from "@testing-library/react";
import React from "react";

const domain = new URL(publicEnv.BASE_ENDPOINT).hostname;

jest.mock("@/components/gas-royalties/Royalties", () => () => (
  <div data-testid="royalties" />
));

jest.mock("@/styles/Home.module.css", () => ({
  main: "main-class",
}));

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

describe("MemeAccountingPage", () => {
  const setTitle = jest.fn();

  const renderPage = () =>
    render(
      <AuthContext.Provider value={{ setTitle } as any}>
        <MemeAccountingPage />
      </AuthContext.Provider>
    );

  it("renders royalties component inside the page frame", async () => {
    const { container } = renderPage();
    expect(container.firstElementChild).toHaveClass("main-class");
    expect(await screen.findByTestId("royalties")).toBeInTheDocument();
  });

  it("page renders successfully", () => {
    renderPage();
    // Component renders successfully
  });

  it("exposes correct metadata", async () => {
    const metadata = await generateMetadata({
      searchParams: { focus: "the-memes" },
    });
    expect(metadata).toMatchObject({
      title: "Meme Accounting - The Memes",
      description: `${t(DEFAULT_LOCALE, "pageMetadata.memeAccounting.description")} | ${domain}`,
    });
  });
});
