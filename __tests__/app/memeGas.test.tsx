// @ts-nocheck
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import MemeGasPage, { generateMetadata } from "@/app/meme-gas/page";
import { AuthContext } from "@/components/auth/Auth";
import { publicEnv } from "@/config/env";
import { render, screen } from "@testing-library/react";
import React from "react";

const domain = new URL(publicEnv.BASE_ENDPOINT).hostname;

jest.mock("@/components/gas-royalties/Gas", () => () => (
  <div data-testid="gas" />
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

describe("MemeGasPage", () => {
  const setTitle = jest.fn();

  const renderPage = () =>
    render(
      <AuthContext.Provider value={{ setTitle } as any}>
        <MemeGasPage />
      </AuthContext.Provider>
    );

  it("renders gas component inside the page frame", async () => {
    const { container } = renderPage();
    expect(container.firstElementChild).toHaveClass("main-class");
    expect(await screen.findByTestId("gas")).toBeInTheDocument();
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
      title: "Meme Gas - The Memes",
      description: `${t(DEFAULT_LOCALE, "pageMetadata.memeGas.description")} | ${domain}`,
    });
  });
});
