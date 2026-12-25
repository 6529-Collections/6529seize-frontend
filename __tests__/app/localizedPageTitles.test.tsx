/**
 * @jest-environment jsdom
 */

import Consolidation from "@/app/consolidation-mapping-tool/page.client";
import Delegation from "@/app/delegation-mapping-tool/page.client";
import NetworkActivity from "@/app/network/activity/page.client";
import HistoricBoosts from "@/app/network/tdh/historic-boosts/page.client";
import NftActivity from "@/app/nft-activity/page.client";
import ImportAppWallet from "@/app/tools/app-wallets/import-wallet/page.client";
import AppWallets from "@/app/tools/app-wallets/page.client";
import SubscriptionsReport from "@/app/tools/subscriptions-report/page.client";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { useSetTitle } from "@/contexts/TitleContext";
import type { MessageLocale } from "@/i18n/locales";
import { loadLocaleMessages } from "@/i18n/messages";
import { render } from "@testing-library/react";

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/components/about/AboutContentsDropdown", () => ({
  AboutContentsDropdown: () => null,
}));
jest.mock("@/components/app-wallets/AppWalletImport", () => () => null);
jest.mock("@/components/app-wallets/AppWallets", () => () => null);
jest.mock("@/components/latest-activity/LatestActivity", () => () => null);
jest.mock(
  "@/components/mapping-tools/ConsolidationMappingTool",
  () => () => null
);
jest.mock("@/components/mapping-tools/DelegationMappingTool", () => () => null);
jest.mock(
  "@/components/mapping-tools/MappingToolInstructions",
  () => () => null
);
jest.mock("@/components/network/NetworkPageLayout", () => () => null);
jest.mock("@/components/network/NetworkReferenceNavigation", () => () => null);
jest.mock(
  "@/components/profile-activity/ProfileActivityLogs",
  () => () => null
);
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => {
  const { createContext } = jest.requireActual<typeof import("react")>("react");
  return {
    ReactQueryWrapperContext: createContext({
      initCommunityActivityPage: jest.fn(),
    }),
  };
});
jest.mock(
  "@/components/subscriptions-report/SubscriptionsReport",
  () => () => null
);

beforeAll(async () => {
  await loadLocaleMessages("de-DE");
});

it.each([
  {
    page: <Consolidation />,
    english: "Consolidation Mapping Tool | Tools",
    german: "Konsolidierungs-Mapping-Tool | Werkzeuge",
  },
  {
    page: <Delegation />,
    english: "Delegation Mapping Tool | Tools",
    german: "Delegierungs-Mapping-Tool | Werkzeuge",
  },
  {
    page: <NetworkActivity logsPage={{ page: 1, next: false, data: [] }} />,
    english: "Activity | Network",
    german: "Aktivität | Netzwerk",
  },
  {
    page: <HistoricBoosts />,
    english: "TDH Historic Boosts | Network",
    german: "Historische TDH-Boosts | Netzwerk",
  },
  {
    page: <NftActivity />,
    english: "NFT Activity | Network",
    german: "NFT-Aktivität | Netzwerk",
  },
  {
    page: <ImportAppWallet />,
    english: "Import App Wallet | Tools",
    german: "App-Wallet importieren | Werkzeuge",
  },
  {
    page: <AppWallets />,
    english: "App Wallets | Tools",
    german: "App-Wallets | Werkzeuge",
  },
  {
    page: <SubscriptionsReport />,
    english: "Subscriptions Report | Tools",
    german: "Abos-Bericht | Werkzeuge",
  },
])("localizes $english without remounting", ({ page, english, german }) => {
  const localized = (locale: MessageLocale) => (
    <RouteLanguageContext.Provider value={locale}>
      {page}
    </RouteLanguageContext.Provider>
  );
  const { rerender } = render(localized("en-US"));
  expect(useSetTitle).toHaveBeenLastCalledWith(english);
  rerender(localized("de-DE"));
  expect(useSetTitle).toHaveBeenLastCalledWith(german);
  rerender(localized("en-US"));
  expect(useSetTitle).toHaveBeenLastCalledWith(english);
});
