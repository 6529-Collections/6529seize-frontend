import { ConnectedProfileDeviceBadge } from "@/components/device-signing/DeviceSecurityStatus";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import { DEVICE_GRANTS_REFRESH_MS } from "@/hooks/device-signing/useDeviceGrants";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";

const wallet = "0x1111111111111111111111111111111111111111";
const profileId = "test-profile";
const now = Date.now();
const grant = {
  id: "local-grant",
  wallet,
  device_key: "local-public-key",
  expires_at: now + 30 * 86_400_000,
  revoked_at: null,
} satisfies Partial<ApiDeviceGrant>;

jest.mock("@/components/auth/Auth", () => ({ useAuth: () => ({}) }));
jest.mock("@/hooks/device-signing/useSignedMessagesAccount", () => ({
  useSignedMessagesAccount: () => wallet,
}));
jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => now,
}));
jest.mock("@/hooks/device-signing/useLocalDeviceKeys", () => ({
  useLocalDeviceKeys: () => ({
    loaded: true,
    failed: false,
    grant,
    publicKeys: [grant.device_key],
  }),
}));
const mockDevice = {
  deviceKey: "dm-device",
  revokedAt: null,
  expiresAt: grant.expires_at,
};
jest.mock("@/hooks/e2ee/useE2ee", () => ({
  useE2ee: () => ({ status: "ready", profileId, thisDevice: mockDevice }),
}));
let mockStatusCheckedAt: number | null = now;
let mockPhase: string | null = "available";
jest.mock("@/components/e2ee/E2eeContext", () => ({
  useE2eeContext: () => ({
    backup:
      mockPhase === null
        ? null
        : {
            subscribe: () => () => undefined,
            getSnapshot: () => ({
              phase: mockPhase,
              statusCheckedAt: mockStatusCheckedAt,
            }),
          },
  }),
}));
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: () => true }));
jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => true,
}));
jest.mock("@/lib/device-signing/device-key-storage", () => ({
  deviceKeyStorage: {
    read: async () => ({ grant, publicKeyHex: grant.device_key }),
  },
}));
jest.mock("@/lib/e2ee/storage", () => ({
  getDefaultE2eeStorage: () => ({
    getDevice: async () => ({
      wallet,
      deviceKey: mockDevice.deviceKey,
      registered: true,
      provisioned: true,
      grant: { expires_at: mockDevice.expiresAt / 1000 },
    }),
  }),
}));
const mockFetchGrants = jest.fn();
jest.mock("@/services/api/device-grants-api", () => ({
  fetchDeviceGrants: () => mockFetchGrants(),
}));

function profileBadge(
  client: QueryClient,
  isActive: boolean,
  profile = profileId
) {
  return (
    <QueryClientProvider client={client}>
      <ConnectedProfileDeviceBadge
        address={wallet}
        profileId={profile}
        isActive={isActive}
      />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  mockDevice.expiresAt = grant.expires_at;
  mockStatusCheckedAt = now;
  mockPhase = "available";
});

it.each([
  ["absent", undefined, now, "Signed Posts: could not verify"],
  [
    "outdated",
    [grant],
    now - DEVICE_GRANTS_REFRESH_MS,
    "Signed Posts: could not verify",
  ],
  [
    "mismatched",
    [{ ...grant, device_key: "other-key" }],
    now,
    "Signed Posts: off",
  ],
  ["verified", [grant], now, "Signed Posts: on"],
] as const)(
  "shows the correct inactive badge with %s server evidence",
  async (_description, grants, updatedAt, status) => {
    const client = new QueryClient();
    if (grants)
      client.setQueryData([QueryKey.DEVICE_GRANTS, wallet], grants, {
        updatedAt,
      });
    const { container } = render(
      <QueryClientProvider client={client}>
        <ConnectedProfileDeviceBadge address={wallet} profileId={profileId} />
      </QueryClientProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/^Signed Posts:/)).toHaveTextContent(status)
    );
    expect(container.querySelector("svg")).toHaveClass(
      status === "Signed Posts: off" ? "tw-text-amber-300" : "tw-text-iron-400"
    );
    expect(mockFetchGrants).not.toHaveBeenCalled();
  }
);

it("shows a pending check until backup loads and reports an unavailable manager", () => {
  const client = new QueryClient();
  client.setQueryData([QueryKey.DEVICE_GRANTS, wallet], [grant]);
  mockPhase = "loading";
  const view = render(profileBadge(client, true));
  const line = screen.getByText("Encrypted backup: checking");
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");
  mockPhase = "on";
  view.rerender(profileBadge(client, true));
  expect(line).toHaveTextContent("Encrypted backup: on");
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-green");
  mockPhase = null;
  view.rerender(profileBadge(client, true));
  expect(line).toHaveTextContent("could not verify");
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");
});

it.each([
  ["available", "not restored here", "tw-text-amber-300"],
  ["off", "off", "tw-text-amber-300"],
  ["on", "on", "tw-text-green"],
  ["error", "could not verify", "tw-text-iron-400"],
] as const)(
  "keeps the %s backup status on account switch without a new request",
  async (phase, label, color) => {
    mockPhase = phase;
    const client = new QueryClient();
    client.setQueryData([QueryKey.DEVICE_GRANTS, wallet], [grant]);
    const view = render(profileBadge(client, true));
    expect(view.container.querySelector("svg")).toHaveClass(color);
    view.rerender(profileBadge(client, false));
    await waitFor(() =>
      expect(screen.getByText(/^Signed Posts:/)).toHaveTextContent(
        "Signed Posts: on"
      )
    );
    expect(screen.getByText(/^Encrypted backup:/)).toHaveTextContent(label);
    expect(view.container.querySelector("svg")).toHaveClass(color);

    view.rerender(profileBadge(client, false, "another-profile"));
    await waitFor(() =>
      expect(screen.getByText(/^Encrypted backup:/)).toHaveTextContent(
        "could not verify"
      )
    );
    expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");
    expect(mockFetchGrants).not.toHaveBeenCalled();
  }
);

it("clears the green shield on both badges after a failed background check", async () => {
  const client = new QueryClient();
  client.setQueryData([QueryKey.DEVICE_GRANTS, wallet], [grant]);
  mockPhase = "on";
  const view = render(profileBadge(client, true));
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-green");

  mockStatusCheckedAt = null;
  view.rerender(profileBadge(client, true));
  expect(
    screen.getByText("Encrypted backup: could not verify")
  ).toBeInTheDocument();
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");

  view.rerender(profileBadge(client, false));
  await waitFor(() =>
    expect(screen.getByText(/^Signed Posts:/)).toHaveTextContent(
      "Signed Posts: on"
    )
  );
  expect(
    screen.getByText("Encrypted backup: could not verify")
  ).toBeInTheDocument();
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");
});

it("treats a zero DM expiration as expired on both badges", async () => {
  mockDevice.expiresAt = 0;
  const client = new QueryClient();
  client.setQueryData([QueryKey.DEVICE_GRANTS, wallet], [grant]);
  const view = render(profileBadge(client, true));
  expect(screen.getByText("Encrypted DMs: expired")).toBeInTheDocument();
  expect(screen.getByText("Encrypted backup: N/A")).toBeInTheDocument();
  view.rerender(profileBadge(client, false));
  expect(await screen.findByText("Encrypted DMs: expired")).toBeInTheDocument();
  expect(screen.getByText("Encrypted backup: N/A")).toBeInTheDocument();
  expect(view.container.querySelector("svg")).toHaveClass("tw-text-amber-300");
});

it.each([
  ["stale", now - DEVICE_GRANTS_REFRESH_MS],
  ["missing", null],
] as const)(
  "requires a new backup check for a %s timestamp even if grants refresh",
  async (_case, checkedAt) => {
    mockPhase = "on";
    mockStatusCheckedAt = checkedAt;
    const client = new QueryClient();
    const grantsKey = [QueryKey.DEVICE_GRANTS, wallet];
    client.setQueryData(grantsKey, [grant], { updatedAt: now - 1_000 });
    const view = render(profileBadge(client, true));
    client.setQueryData(grantsKey, [grant], { updatedAt: now });
    view.rerender(profileBadge(client, true));
    view.rerender(profileBadge(client, false));
    await waitFor(() =>
      expect(screen.getByText(/^Signed Posts:/)).toHaveTextContent(
        "Signed Posts: on"
      )
    );
    expect(view.container.querySelector("svg")).toHaveClass("tw-text-iron-400");
    expect(screen.getByText(/^Encrypted backup:/)).toHaveTextContent(
      "could not verify"
    );
    view.rerender(profileBadge(client, true));
    mockStatusCheckedAt = now;
    view.rerender(profileBadge(client, true));
    view.rerender(profileBadge(client, false));
    await waitFor(() =>
      expect(view.container.querySelector("svg")).toHaveClass("tw-text-green")
    );
    client.setQueryData(["local-profile-device-status", wallet, profileId], {
      signing: { grant, publicKeyHex: grant.device_key },
      encryption: {
        ...mockDevice,
        wallet,
        registered: true,
        provisioned: true,
        grant: { expires_at: now / 1000 + 3600 },
      },
    });
    await waitFor(() =>
      expect(view.container.querySelector("svg")).toHaveClass(
        "tw-text-amber-300"
      )
    );
    expect(screen.getByText(/^Encrypted DMs:/)).toHaveTextContent("expires");
    expect(mockFetchGrants).not.toHaveBeenCalled();
  }
);
