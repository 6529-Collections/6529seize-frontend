/**
 * @jest-environment-options {"url":"https://6529.io/waves"}
 */
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import CapacitorSetup from "@/components/providers/CapacitorSetup";
import { openInSystemBrowser } from "@/helpers/browserOnlyLinks";
import useCapacitor from "@/hooks/useCapacitor";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useLongPressClickSuppression from "@/hooks/useLongPressClickSuppression";
import { Capacitor } from "@capacitor/core";

jest.mock("@/hooks/useCapacitor");
jest.mock("@/hooks/useDeviceInfo");
jest.mock("@/helpers/browserOnlyLinks", () => ({
  ...jest.requireActual("@/helpers/browserOnlyLinks"),
  openInSystemBrowser: jest.fn(),
}));

function setApp(isCapacitor: boolean) {
  jest.mocked(useCapacitor).mockReturnValue({
    isCapacitor,
    isIos: false,
    isAndroid: isCapacitor,
    platform: isCapacitor ? "android" : "web",
    orientation: 0,
    isActive: true,
  });
  jest.mocked(useDeviceInfo).mockReturnValue({
    isApp: isCapacitor,
    isAppleMobile: false,
    isMobileDevice: isCapacitor,
    hasTouchScreen: isCapacitor,
  });
}

function renderLink(href: string, onClick = jest.fn()) {
  render(
    <>
      <CapacitorSetup />
      <a href={href} onClick={onClick}>
        <span>Open</span>
      </a>
    </>
  );
  return onClick;
}

describe("links to pages outside the app", () => {
  beforeEach(() => {
    jest.spyOn(Capacitor, "isPluginAvailable").mockReturnValue(false);
    jest.mocked(openInSystemBrowser).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("opens the API docs in the browser from the app", () => {
    setApp(true);
    const onClick = renderLink("https://6529.io/tools/api/chat-in-waves#send");

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByText("Open").dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    expect(openInSystemBrowser).toHaveBeenCalledWith(
      "https://www.6529.io/tools/api/chat-in-waves#send"
    );
  });

  it("lets a long press cancel the click its release sends", () => {
    setApp(true);
    const onClick = renderLink("https://6529.io/tools/api");
    const { result } = renderHook(() => useLongPressClickSuppression());
    act(() => result.current.markNextClickForSuppression());

    const release = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      detail: 1,
    });
    screen.getByText("Open").dispatchEvent(release);

    expect(release.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    expect(openInSystemBrowser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Open"), { detail: 1 });

    expect(openInSystemBrowser).toHaveBeenCalledTimes(1);
    expect(openInSystemBrowser).toHaveBeenCalledWith(
      "https://www.6529.io/tools/api"
    );
  });

  it("leaves other links in the app alone", () => {
    setApp(true);
    const onClick = renderLink("/waves/1");

    fireEvent.click(screen.getByText("Open"));

    expect(onClick).toHaveBeenCalled();
    expect(openInSystemBrowser).not.toHaveBeenCalled();
  });

  it("leaves the API docs link alone in a web browser", () => {
    setApp(false);
    const onClick = renderLink("/tools/api");

    fireEvent.click(screen.getByText("Open"));

    expect(onClick).toHaveBeenCalled();
    expect(openInSystemBrowser).not.toHaveBeenCalled();
  });
});
