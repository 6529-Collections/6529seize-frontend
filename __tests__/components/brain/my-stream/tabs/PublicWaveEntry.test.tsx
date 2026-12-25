import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import PublicWaveEntry from "@/components/brain/my-stream/tabs/PublicWaveEntry";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";

const selectedId = "fbacc093-dae7-4a50-968c-784ef4f416a5";
const mockConnect = jest.fn();
const mockPeerAccount = jest.fn();
const mockSign = jest.fn();
let mockOrigin: string | null;
let mockAvailable: boolean;
let mockSelection: { waveUuid: string } | null;
let mockAuthenticated: boolean;
let mockDirect: boolean;
jest.mock("@/lib/wave-peer/public-assignment", () => ({
  designatedWave: () => mockSelection,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    connectionState: mockAuthenticated ? "connected" : "disconnected",
    hasActiveWalletAddress: mockAuthenticated,
    seizeConnect: mockConnect,
    seizeConnectOpen: false,
    isSigningOutAll: false,
  }),
}));
jest.mock("@/components/auth/useAppGrantSigner", () => ({
  useAppGrantSigner: () => mockSign,
}));
jest.mock("@/lib/wave-peer/public-account", () => ({
  deviceAudience: () => mockOrigin,
  openPeerAccount: (...args: unknown[]) => mockPeerAccount(...args),
}));
jest.mock("@/lib/wave-peer/public-identity", () => ({ peerLogin: jest.fn() }));
jest.mock("@/lib/wave-peer/public-installation", () => ({
  installedPeerWave: () => (mockAvailable ? { route: {} } : null),
}));
jest.mock("@/components/brain/my-stream/tabs/useDirectWaveViewer", () => ({
  useDirectWaveViewer: () =>
    mockDirect
      ? { address: "0x" + "1".repeat(40), profileId: "own-profile" }
      : null,
}));
jest.mock("@/components/brain/my-stream/tabs/PublicWaveDialog", () => ({
  __esModule: true,
  default: () => <div role="dialog" aria-label="Public chat" />,
}));

const publicChat = {
  id: selectedId,
  wave: { type: ApiWaveType.Chat },
  chat: {
    scope: { group: null },
    enabled: true,
    authenticated_user_eligible: true,
  },
  visibility: { scope: { group: null } },
};

const renderWave = (wave: unknown = publicChat) =>
  render(<PublicWaveEntry wave={wave as ApiWave} />);

beforeEach(() => {
  jest.clearAllMocks();
  mockOrigin = "6529.io";
  mockAvailable = true;
  mockSelection = { waveUuid: selectedId };
  mockAuthenticated = false;
  mockDirect = false;
});

it("renders sign-in on the first client render without loading enrollment", () => {
  const tree = <PublicWaveEntry wave={publicChat as ApiWave} />;
  expect(renderToString(tree)).toBe("");
  render(tree);
  expect(screen.getByRole("button", { name: "Sign in for P2P" })).toBeEnabled();
  expect(mockPeerAccount).not.toHaveBeenCalled();
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
});

it.each([false, true])(
  "keeps controls off unsupported devices (authenticated: %s)",
  (authenticated) => {
    mockOrigin = null;
    mockAuthenticated = authenticated;
    mockDirect = authenticated;
    expect(renderWave().container).toBeEmptyDOMElement();
    expect(mockPeerAccount).not.toHaveBeenCalled();
    expect(mockSign).not.toHaveBeenCalled();
  }
);

it("does not offer sign-in or enrollment to a connected proxy", () => {
  mockAuthenticated = true;
  mockDirect = false;
  expect(renderWave().container).toBeEmptyDOMElement();
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockPeerAccount).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
});

it("opens ordinary sign-in without creating a peer session or signing", async () => {
  renderWave();
  const login = await screen.findByRole("button", { name: "Sign in for P2P" });
  expect(mockConnect).not.toHaveBeenCalled();
  fireEvent.click(login);
  expect(mockConnect).toHaveBeenCalledTimes(1);
  expect(mockPeerAccount).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it.each(["6529.io", "6529 Desktop"])(
  "keeps Join behind an explicit action on %s",
  async (origin) => {
    mockOrigin = origin;
    mockDirect = true;
    mockAuthenticated = true;
    renderWave();
    const open = await screen.findByRole("button", {
      name: /^P2P$/,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(open);
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(mockSign).not.toHaveBeenCalled();
    expect(mockConnect).not.toHaveBeenCalled();
  }
);

it.each([
  ["missing Wave id", { ...publicChat, id: undefined }],
  ["different Wave", { ...publicChat, id: "other" }],
  ["non-chat type", { ...publicChat, wave: { type: ApiWaveType.Rank } }],
  [
    "restricted reader",
    { ...publicChat, visibility: { scope: { group: {} } } },
  ],
  [
    "restricted writer",
    { ...publicChat, chat: { ...publicChat.chat, scope: { group: {} } } },
  ],
  ["missing screen permission", { ...publicChat, visibility: { scope: {} } }],
  ["unknown posting rules", { ...publicChat, chat: { enabled: true } }],
  [
    "disabled chat",
    { ...publicChat, chat: { ...publicChat.chat, enabled: false } },
  ],
] as const)("skips the control for %s", (_, wave) => {
  expect(renderWave(wave).container).toBeEmptyDOMElement();
});

it("reports an expired assignment before opening a session", async () => {
  mockAvailable = false;
  mockDirect = true;
  mockAuthenticated = true;
  renderWave();
  const trigger = await screen.findByRole("button", { name: /^P2P$/ });
  expect(trigger).not.toHaveAttribute("aria-describedby");
  fireEvent.click(trigger);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Disconnected");
  expect(trigger).toHaveAttribute("aria-describedby", status.id);
  expect(trigger).toHaveAccessibleDescription("Disconnected");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mockSign).not.toHaveBeenCalled();
  expect(mockPeerAccount).not.toHaveBeenCalled();
});

it("keeps disconnection descriptions local to each peer control", async () => {
  mockAvailable = false;
  mockDirect = true;
  mockAuthenticated = true;
  const first = within(renderWave().container);
  const second = within(renderWave().container);
  const firstTrigger = await first.findByRole("button", { name: "P2P" });
  const secondTrigger = await second.findByRole("button", { name: "P2P" });

  fireEvent.click(firstTrigger);
  expect(secondTrigger).not.toHaveAttribute("aria-describedby");
  fireEvent.click(secondTrigger);
  const firstStatus = first.getByRole("status");
  const secondStatus = second.getByRole("status");
  expect(firstStatus.id).not.toBe(secondStatus.id);
  expect(firstTrigger).toHaveAttribute("aria-describedby", firstStatus.id);
  expect(secondTrigger).toHaveAttribute("aria-describedby", secondStatus.id);

  mockAvailable = true;
  fireEvent.click(firstTrigger);
  expect(await screen.findByRole("dialog")).toBeVisible();
  expect(firstTrigger).not.toHaveAttribute("aria-describedby");
  expect(screen.getByRole("status")).toBe(secondStatus);
  expect(secondTrigger).toHaveAccessibleDescription("Disconnected");
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
});

it("does not add controls without an assignment", () => {
  mockSelection = null;
  expect(renderWave().container).toBeEmptyDOMElement();
});
