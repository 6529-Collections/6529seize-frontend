import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserPageActivityTabs from "@/components/user/stats/activity/tabs/UserPageActivityTabs";
import { USER_PAGE_ACTIVITY_TAB } from "@/components/user/stats/activity/activity.types";
import { t } from "@/i18n/messages";
import { useMediaQuery } from "@/hooks/useMediaQuery";

jest.mock("@/hooks/useMediaQuery", () => ({
  useMediaQuery: jest.fn(() => false),
}));

const actualText =
  jest.requireActual<typeof import("@/i18n/messages")>("@/i18n/messages").t;

jest.mock("@/i18n/messages", () => {
  const actual =
    jest.requireActual<typeof import("@/i18n/messages")>("@/i18n/messages");
  return {
    ...actual,
    t: jest.fn(actual.t),
  };
});

const translateMock = t as jest.MockedFunction<typeof t>;

describe("UserPageActivityTabs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useMediaQuery).mockReturnValue(false);
  });

  it.each([false, true])(
    "renders all tabs and handles click (compact=%s)",
    async (compact) => {
      jest.mocked(useMediaQuery).mockReturnValue(compact);
      const user = userEvent.setup();
      const setActive = jest.fn();
      render(
        <UserPageActivityTabs
          activeTab={USER_PAGE_ACTIVITY_TAB.DISTRIBUTIONS}
          setActiveTab={setActive}
          locale="fr-FR"
        />
      );
      expect(
        screen.getByRole("tablist", {
          name: actualText(
            "fr-FR",
            "user.collected.stats.activityTabs.listLabel"
          ),
        })
      ).toBeInTheDocument();
      const walletBtn = screen.getByRole("tab", {
        name: actualText(
          "fr-FR",
          "user.collected.stats.activityTabs.walletActivity"
        ),
      });
      expect(walletBtn).toBeInTheDocument();
      expect(translateMock).toHaveBeenCalledWith(
        "fr-FR",
        "user.collected.stats.activityTabs.listLabel"
      );
      expect(translateMock).toHaveBeenCalledWith(
        "fr-FR",
        "user.collected.stats.activityTabs.walletActivity"
      );
      await user.click(walletBtn);
      expect(setActive).toHaveBeenCalledWith(
        USER_PAGE_ACTIVITY_TAB.WALLET_ACTIVITY
      );
    }
  );

  it.each([false, true])(
    "supports arrow-key tab switching (compact=%s)",
    async (compact) => {
      jest.mocked(useMediaQuery).mockReturnValue(compact);
      const user = userEvent.setup();
      const setActive = jest.fn();
      render(
        <UserPageActivityTabs
          activeTab={USER_PAGE_ACTIVITY_TAB.DISTRIBUTIONS}
          setActiveTab={setActive}
          locale="de-DE"
        />
      );
      screen
        .getByRole("tab", {
          name: actualText(
            "de-DE",
            "user.collected.stats.activityTabs.distributions"
          ),
        })
        .focus();
      expect(translateMock).toHaveBeenCalledWith(
        "de-DE",
        "user.collected.stats.activityTabs.distributions"
      );

      await user.keyboard("{ArrowRight}");

      expect(setActive).toHaveBeenCalledWith(
        USER_PAGE_ACTIVITY_TAB.TDH_HISTORY
      );
    }
  );

  it("does not move focus into a replacement tablist after unmount", () => {
    let frame: FrameRequestCallback | undefined;
    const requestFrame = jest
      .spyOn(globalThis, "requestAnimationFrame")
      .mockImplementation((callback) => {
        frame = callback;
        return 1;
      });
    try {
      const view = render(
        <UserPageActivityTabs
          activeTab={USER_PAGE_ACTIVITY_TAB.WALLET_ACTIVITY}
          setActiveTab={jest.fn()}
          locale="en-US"
        />
      );
      fireEvent.keyDown(screen.getByRole("tab", { name: "Wallet Activity" }), {
        key: "ArrowRight",
      });
      expect(frame).toBeDefined();
      view.unmount();
      render(
        <UserPageActivityTabs
          activeTab={USER_PAGE_ACTIVITY_TAB.WALLET_ACTIVITY}
          setActiveTab={jest.fn()}
          locale="en-US"
        />
      );
      const wallet = screen.getByRole("tab", { name: "Wallet Activity" });
      wallet.focus();
      frame!(0);
      expect(wallet).toHaveFocus();
    } finally {
      requestFrame.mockRestore();
    }
  });

  it("reveals the selected tab after late content sizing and stops observing on unmount", () => {
    const originalObserver = globalThis.ResizeObserver;
    let resize: ResizeObserverCallback | undefined;
    const observe = jest.fn();
    const disconnect = jest.fn();
    const observer = { observe, disconnect, unobserve: jest.fn() };
    globalThis.ResizeObserver = jest.fn().mockImplementation((callback) => {
      resize = callback;
      return observer;
    });
    try {
      const view = render(
        <UserPageActivityTabs
          activeTab={USER_PAGE_ACTIVITY_TAB.TDH_HISTORY}
          setActiveTab={jest.fn()}
          locale="en-US"
        />
      );
      const list = screen.getByRole("tablist");
      const selected = screen.getByRole("tab", { name: "TDH History" });
      const scrollTo = jest.fn();
      Object.defineProperties(list, {
        clientWidth: { configurable: true, value: 200 },
        scrollLeft: { configurable: true, value: 0 },
        scrollTo: { configurable: true, value: scrollTo },
      });
      Object.defineProperties(selected, {
        offsetLeft: { configurable: true, value: 220 },
        offsetWidth: { configurable: true, value: 100 },
      });
      expect(observe).toHaveBeenCalledWith(list);
      expect(observe).toHaveBeenCalledWith(list.firstElementChild);
      expect(resize).toBeDefined();
      resize!([], observer);
      expect(scrollTo).toHaveBeenCalledWith({ left: 121 });
      // A narrower panel must reveal the tab again without a window resize.
      Object.defineProperty(list, "clientWidth", { value: 150 });
      resize!([], observer);
      expect(scrollTo).toHaveBeenLastCalledWith({ left: 171 });
      view.unmount();
      expect(disconnect).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.ResizeObserver = originalObserver;
    }
  });
});
