import { render, screen } from "@testing-library/react";
import { createRef } from "react";

let mockLegacyDmsClosed = true;
const mockDirectMessages = {
  list: [] as unknown[],
  isFetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  fetchNextPage: jest.fn(),
};

jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmsClosed,
}));
jest.mock("@/components/e2ee/sidebar/E2eeMessagesSection", () => ({
  E2eeMessagesSection: () => <div data-testid="encrypted-section" />,
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStream: () => ({
    directMessages: mockDirectMessages,
    registerWave: jest.fn(),
    requestDirectMessagesList: jest.fn(),
  }),
}));
jest.mock("@/components/auth/Auth", () => ({
  AuthContext: jest
    .requireActual<typeof import("react")>("react")
    .createContext({
      connectedProfile: { handle: "me" },
      fetchingProfile: false,
    }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    hasValidWalletAuth: true,
    connectionState: "connected",
  }),
}));
jest.mock("@/components/auth/authResolution", () => ({
  isAuthResolving: () => false,
}));
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: () => true }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => ({ openDirectMessage: jest.fn(), isApp: false }),
}));
jest.mock("@/hooks/usePhoneMessagesLayout", () => ({
  usePhoneMessagesLayout: () => false,
}));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => false,
}));
jest.mock("@/hooks/useInfiniteScroll", () => ({
  useInfiniteScroll: jest.fn(),
}));
jest.mock("next/navigation", () => ({ usePathname: () => "/messages" }));
jest.mock("react-tooltip", () => ({ Tooltip: () => null }));
jest.mock("@/components/preferences/PreferencesGearLink", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  "@/components/brain/left-sidebar/waves/UnifiedWavesListEmpty",
  () => ({
    __esModule: true,
    default: () => <div data-testid="dm-empty" />,
  })
);
jest.mock(
  "@/components/brain/left-sidebar/waves/UnifiedWavesListLoader",
  () => ({
    UnifiedWavesListLoader: ({
      isFetching,
      isFetchingNextPage,
    }: {
      readonly isFetching?: boolean;
      readonly isFetchingNextPage: boolean;
    }) =>
      isFetching || isFetchingNextPage ? <div data-testid="dm-loader" /> : null,
  })
);
jest.mock(
  "@/components/brain/left-sidebar/web/WebUnifiedWavesListWaves",
  () => ({
    __esModule: true,
    default: () => <div data-testid="dm-rows" />,
  })
);

import WebDirectMessagesList from "@/components/brain/left-sidebar/web/WebDirectMessagesList";

function renderList() {
  return render(
    <WebDirectMessagesList scrollContainerRef={createRef<HTMLElement>()} />
  );
}

describe("WebDirectMessagesList once unencrypted DMs are closed", () => {
  beforeEach(() => {
    mockLegacyDmsClosed = true;
    mockDirectMessages.list = [];
    mockDirectMessages.isFetching = false;
  });

  it.each([
    ["empty", [], false],
    ["loading", [], true],
    ["listed", [{ id: "dm-1" }], false],
  ])(
    "keeps only the encrypted chats when the old list is %s",
    (_state, list, isFetching) => {
      mockDirectMessages.list = list;
      mockDirectMessages.isFetching = isFetching;
      renderList();

      expect(screen.getByTestId("encrypted-section")).toBeInTheDocument();
      expect(screen.queryByTestId("dm-empty")).toBeNull();
      expect(screen.queryByTestId("dm-loader")).toBeNull();
      expect(screen.queryByTestId("dm-rows")).toBeNull();
    }
  );

  it("shows the old list's empty state while unencrypted DMs are open", () => {
    mockLegacyDmsClosed = false;
    renderList();

    expect(screen.getByTestId("dm-empty")).toBeInTheDocument();
  });
});
