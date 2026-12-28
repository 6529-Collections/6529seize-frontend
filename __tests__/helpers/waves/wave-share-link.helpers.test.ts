import { getWaveShareUrl } from "@/helpers/waves/wave-share-link.helpers";

const mockIsNativePlatform = jest.fn();

jest.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mockIsNativePlatform(),
  },
}));

type DesktopBridgeWindow = {
  api?: unknown;
  nativeAuth?: unknown;
};

const desktopWindow = window as unknown as DesktopBridgeWindow;
const browserUserAgent = navigator.userAgent;

const setUserAgent = (userAgent: string) => {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: userAgent,
  });
};

describe("getWaveShareUrl", () => {
  beforeEach(() => {
    mockIsNativePlatform.mockReset();
    mockIsNativePlatform.mockReturnValue(false);
  });

  afterEach(() => {
    delete desktopWindow.api;
    delete desktopWindow.nativeAuth;
    setUserAgent(browserUserAgent);
  });

  it("keeps the origin the page is on in a browser", () => {
    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: false })).toBe(
      "http://localhost/waves/w1"
    );
  });

  it("uses the public site in the mobile app", () => {
    mockIsNativePlatform.mockReturnValue(true);

    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: false })).toBe(
      "https://test.6529.io/waves/w1"
    );
  });

  it("uses the public site in 6529 Desktop, which serves the page from localhost", () => {
    desktopWindow.api = { openExternal: jest.fn() };
    desktopWindow.nativeAuth = { sessionLogin: jest.fn() };

    expect(window.location.origin).toBe("http://localhost");
    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: false })).toBe(
      "https://test.6529.io/waves/w1"
    );
  });

  it("uses the public site in the Electron desktop app", () => {
    setUserAgent(`${browserUserAgent} Electron/30.0.0`);

    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: false })).toBe(
      "https://test.6529.io/waves/w1"
    );
  });

  it("links a direct message under /messages", () => {
    desktopWindow.api = { openExternal: jest.fn() };
    desktopWindow.nativeAuth = { sessionLogin: jest.fn() };

    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: true })).toBe(
      "https://test.6529.io/messages/w1"
    );
  });

  it("encodes the wave id", () => {
    expect(getWaveShareUrl({ waveId: "a b/c", isDirectMessage: false })).toBe(
      "http://localhost/waves/a%20b%2Fc"
    );
  });
});
