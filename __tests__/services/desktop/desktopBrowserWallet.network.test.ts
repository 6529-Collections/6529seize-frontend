import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { NETWORK_VECTOR_ID } from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import {
  getDesktopShellApi,
  getDesktopStore,
  getDesktopWallet,
} from "@/helpers/desktop-shell";
import { walletNetworkHash } from "@/lib/desktop/wallet-network/table";
import {
  __resetDesktopBrowserWalletForTests,
  desktopWalletAcceptsContext,
  desktopWalletSignsNetwork,
  getDesktopWalletMethods,
} from "@/services/desktop/desktopBrowserWallet";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});
jest.mock("@/helpers/desktop-shell", () => ({
  getDesktopShellApi: jest.fn(),
  getDesktopStore: jest.fn(),
  getDesktopWallet: jest.fn(),
}));

const api = { getInfo: jest.fn() };
const bridge = {
  request: jest.fn(),
  cancel: jest.fn(),
  reopen: jest.fn(),
  status: jest.fn(),
  capabilities: jest.fn(),
  onStatusChange: jest.fn(() => () => undefined),
};

const capabilities = (networkSignatures: string) => ({
  version: 1,
  methods: ["personal_sign", "eth_signTypedData_v4"],
  context: true,
  networkSignatures,
});

describe("desktopBrowserWallet: 6529 Network capability", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetDesktopBrowserWalletForTests();
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
    jest.mocked(getDesktopStore).mockReturnValue(null as never);
    jest.mocked(getDesktopWallet).mockReturnValue(bridge as never);
    jest.mocked(getDesktopShellApi).mockReturnValue(api as never);
    api.getInfo.mockResolvedValue({ supportsWalletForwarding: true });
    bridge.capabilities.mockResolvedValue(
      capabilities(walletNetworkHash(NETWORK_VECTOR_ID))
    );
  });

  afterAll(() => setTestPublicEnv({}));

  it("keeps the last confirmed values while a new lookup runs", async () => {
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(true);

    let answer: (value: unknown) => void = () => undefined;
    bridge.capabilities.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const refresh = getDesktopWalletMethods();
    await Promise.resolve();
    // Mid-refresh: a request made now is handled as before.
    expect(desktopWalletSignsNetwork()).toBe(true);
    expect(desktopWalletAcceptsContext()).toBe(true);
    answer({ ...capabilities("00".repeat(32)), context: false });
    await refresh;
    expect(desktopWalletSignsNetwork()).toBe(false);
    expect(desktopWalletAcceptsContext()).toBe(false);
  });

  it("lets only the latest lookup set the flags", async () => {
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(true);
    // An older lookup waits on the shell...
    let answer: (value: unknown) => void = () => undefined;
    bridge.capabilities.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const older = getDesktopWalletMethods();
    await Promise.resolve();
    // ...while a newer one finds forwarding unavailable and clears them.
    api.getInfo.mockResolvedValue({ supportsWalletForwarding: false });
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(false);
    // The older one answers late, with capabilities that would sign: ignored.
    answer(capabilities(walletNetworkHash(NETWORK_VECTOR_ID)));
    await older;
    expect(desktopWalletSignsNetwork()).toBe(false);
    expect(desktopWalletAcceptsContext()).toBe(false);
  });

  it("clears it where forwarding is not available", async () => {
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(true);
    api.getInfo.mockResolvedValue({ supportsWalletForwarding: false });
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(false);

    api.getInfo.mockResolvedValue({ supportsWalletForwarding: true });
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(true);
    jest.mocked(getDesktopWallet).mockReturnValue(null as never);
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(false);

    jest.mocked(getDesktopWallet).mockReturnValue(bridge as never);
    await getDesktopWalletMethods();
    bridge.capabilities.mockRejectedValue(new Error("ipc"));
    await getDesktopWalletMethods();
    expect(desktopWalletSignsNetwork()).toBe(false);
  });
});
