/**
 * @jest-environment jsdom
 */

import ToolsIndexPage, { metadata } from "@/app/tools/page";
import { getVisibleToolsNavGroups } from "@/components/tools/tools.routes";
import { publicEnv } from "@/config/env";
import { t, getMessageLocale } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";

const mockSetTitle = jest.fn();
const domain = new URL(publicEnv.BASE_ENDPOINT).hostname;

let appWalletsSupported = true;
let isIos = false;
let isCapacitor = false;

jest.mock("@/contexts/TitleContext", () => ({
  useSetTitle: () => mockSetTitle,
}));

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos, isCapacitor }),
}));

jest.mock("@/components/app-wallets/AppWalletsContext", () => ({
  useAppWallets: () => ({ appWalletsSupported }),
}));

describe("Tools index page", () => {
  beforeEach(() => {
    appWalletsSupported = true;
    isIos = false;
    isCapacitor = false;
    mockSetTitle.mockClear();
  });

  it("labels the index and links in the rendered language", () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["ja-JP"]);
    try {
      render(<ToolsIndexPage />);
      const heading = screen.getByRole("heading", {
        level: 1,
        name: t("ja-JP", "tools.index.title"),
      });
      expect(heading).toHaveAttribute(
        "lang",
        getMessageLocale("ja-JP", "tools.index.title")
      );
      const lang = getMessageLocale(
        "ja-JP",
        "tools.contents.pages.subscriptionsReport"
      );
      const page = t(lang, "tools.contents.pages.subscriptionsReport");
      const link = screen.getByRole("link", {
        name: t(lang, "tools.index.cardAriaLabel", { page }),
      });
      expect(link).toHaveAttribute("href", "/tools/subscriptions-report");
      expect(link).toHaveAttribute("lang", lang);
    } finally {
      languages.mockRestore();
    }
  });

  it("renders grouped Tools links at /tools", () => {
    render(<ToolsIndexPage />);

    expect(
      screen.getByRole("heading", { name: "6529 Tools" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Safe Collecting" })
    ).toBeInTheDocument();
    expect(screen.getByText("The Memes Tools")).toBeInTheDocument();
    expect(screen.getByText("Builder Tools")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Open Data" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /open tool: safe collecting/i })
    ).toHaveAttribute("href", "/safe-collecting");
    expect(
      screen.getByRole("link", { name: /open tool: subscriptions report/i })
    ).toHaveAttribute("href", "/tools/subscriptions-report");
    expect(
      screen.getByRole("link", { name: /open tool: app wallets/i })
    ).toHaveAttribute("href", "/tools/app-wallets");
    expect(
      screen.getByRole("link", { name: /open tool: api/i })
    ).toHaveAttribute("href", "/tools/api");
    expect(
      screen.getByRole("link", { name: /open tool: 6529bot usage/i })
    ).toHaveAttribute("href", "/open-data/6529bot");
  });

  it("exposes metadata", () => {
    expect(metadata.title).toEqual("Tools");
    expect(metadata.description).toEqual(
      `6529 Tools, reports and Open Data. | ${domain}`
    );
  });

  it("keeps local-only tools out of the public Tools route list", () => {
    const publicToolHrefs = getVisibleToolsNavGroups({
      appWalletsSupported: true,
      hideSubscriptions: false,
    }).flatMap((group) => group.items.map((item) => item.href));

    expect(publicToolHrefs).not.toContain("/tools/agent-login");
  });

  it("leaves the API docs out in the 6529 Mobile app", () => {
    isCapacitor = true;

    render(<ToolsIndexPage />);

    expect(screen.queryByRole("link", { name: /open tool: api$/i })).toBeNull();
    expect(
      screen.getByRole("link", { name: /open tool: block finder/i })
    ).toHaveAttribute("href", "/tools/block-finder");
  });

  it("hides subscription-only links in the iOS app", () => {
    isIos = true;

    render(<ToolsIndexPage />);

    expect(
      screen.queryByRole("link", { name: /open tool: subscriptions report/i })
    ).toBeNull();
    expect(
      screen.queryByRole("link", { name: /open tool: meme subscriptions/i })
    ).toBeNull();
    expect(screen.getByText("Meme Accounting")).toBeInTheDocument();
  });

  it("keeps subscription links visible outside the iOS app", () => {
    isIos = false;

    render(<ToolsIndexPage />);

    expect(
      screen.getByRole("link", { name: /open tool: subscriptions report/i })
    ).toHaveAttribute("href", "/tools/subscriptions-report");
    expect(
      screen.getByRole("link", { name: /open tool: meme subscriptions/i })
    ).toHaveAttribute("href", "/open-data/meme-subscriptions");
  });

  it("hides app-wallet links when app wallets are unavailable", () => {
    appWalletsSupported = false;

    render(<ToolsIndexPage />);

    expect(screen.queryByText("App Wallets")).toBeNull();
    expect(screen.getByText("API")).toBeInTheDocument();
  });
});
