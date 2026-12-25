import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import type { QueryClient } from "@tanstack/react-query";

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/components/user/layout/UserPageDropModal", () => () => null);
let mockRequestHeaders = new Map<string, string>();
jest.mock("next/headers", () => ({
  headers: async () => mockRequestHeaders,
}));
jest.mock("@/helpers/server.app.helpers", () => ({
  getAppCommonHeaders: jest.fn(async () => ({ "x-test": "1" })),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));
jest.mock("@/helpers/server.helpers", () => ({
  getUserProfile: jest.fn(),
  userPageNeedsRedirect: jest.fn(() => null),
}));
jest.mock("@/components/providers/metadata", () => ({
  getAppMetadata: jest.fn((v: unknown) => v),
  getLargeSocialCardMetadata: jest.fn((v: unknown) => v),
}));
jest.mock("@/components/user/layout/UserPageTabTransition", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));

// The tab's log builds its query from these params with the client's cache.
const mockHistory: {
  params?: ActivityLogParams | undefined;
  client?: QueryClient | undefined;
} = {};
jest.mock("@/components/user/identity-page/UserPageHistory", () => ({
  __esModule: true,
  default: function MockUserPageHistory({
    initialActivityLogParams,
  }: {
    readonly initialActivityLogParams: ActivityLogParams;
  }) {
    const { useQueryClient } = jest.requireActual("@tanstack/react-query");
    mockHistory.params = initialActivityLogParams;
    mockHistory.client = useQueryClient();
    return <div data-testid="history" />;
  },
}));

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import HistoryPage from "@/app/[user]/(profile)/history/page";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { convertActivityLogParams } from "@/helpers/profile-logs.helpers";
import { getUserProfile } from "@/helpers/server.helpers";
import { commonApiFetch } from "@/services/api/common-api";

const LOG_PAGE = { data: [], next: false, page: 1 };
const WALLET = "0x0000000000000000000000000000000000000529";

// The Activity Log's reads. The header also reads the identity's first log
// entry, for the date it was made; this leaves that read out.
const logReads = () =>
  jest
    .mocked(commonApiFetch)
    .mock.calls.filter(
      ([{ endpoint, params }]) =>
        endpoint === "profile-logs" &&
        (params as Record<string, string> | undefined)?.["include_incoming"] ===
          "true"
    );

async function openHistory(profile: Partial<ApiIdentity>) {
  jest.mocked(getUserProfile).mockResolvedValue(profile as ApiIdentity);
  const element = await HistoryPage({
    params: Promise.resolve({ user: "northlight" }),
    searchParams: Promise.resolve({}),
  } as never);
  render(element);
  await screen.findByTestId("history");
}

describe("History tab first reads", () => {
  beforeEach(() => {
    mockRequestHeaders = new Map([["sec-fetch-mode", "navigate"]]);
    mockHistory.params = undefined;
    mockHistory.client = undefined;
    jest
      .mocked(commonApiFetch)
      .mockReset()
      .mockImplementation(async ({ endpoint }) =>
        endpoint === "profile-logs" ? LOG_PAGE : []
      );
  });

  it("sends the log's first page with the document", async () => {
    await openHistory({
      id: "identity-id",
      handle: "Northlight",
      primary_wallet: WALLET,
      wallets: [{ wallet: WALLET } as never],
    });

    const params = mockHistory.params!;
    expect(params).toMatchObject({
      page: 1,
      matter: null,
      handleOrWallet: "northlight",
    });
    const converted = convertActivityLogParams({
      params,
      disableActiveGroup: false,
    });
    expect(logReads()).toEqual([
      [
        expect.objectContaining({
          endpoint: "profile-logs",
          params: converted,
          headers: { "x-test": "1" },
        }),
      ],
    ]);
    // The key the log asks for when it mounts, for a signed-out viewer.
    await waitFor(() =>
      expect(
        mockHistory.client!.getQueryData([
          QueryKey.PROFILE_LOGS,
          converted,
          null,
        ])
      ).toEqual(LOG_PAGE)
    );
  });

  it.each([
    ["a client navigation", [["sec-fetch-mode", "cors"]]],
    [
      "a speculative load",
      [
        ["sec-fetch-mode", "navigate"],
        ["sec-purpose", "prefetch"],
      ],
    ],
  ])("leaves the read to the browser on %s", async (_, requestHeaders) => {
    mockRequestHeaders = new Map(requestHeaders as [string, string][]);
    await openHistory({ id: "identity-id", handle: "northlight" });

    expect(mockHistory.params?.handleOrWallet).toBe("northlight");
    expect(logReads()).toEqual([]);
  });

  it("reads nothing for an identity with no handle or wallet", async () => {
    await openHistory({ id: null, handle: null, wallets: [] } as never);

    expect(mockHistory.params?.handleOrWallet).toBe("");
    expect(logReads()).toEqual([]);
  });
});
