import { renderHook, act } from "@testing-library/react";
import React from "react";
import {
  NavigationHistoryProvider,
  useNavigationHistoryContext,
  useWaveProfileReturn,
} from "@/contexts/NavigationHistoryContext";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useViewContext } from "@/components/navigation/ViewContext";
import { BrainView } from "@/components/brain/mobile/brainMobileViews";
import { Capacitor } from "@capacitor/core";

jest.mock("@capacitor/core", () => {
  const core = jest.requireActual("@capacitor/core");
  return {
    ...core,
    Capacitor: { ...core.Capacitor, isNativePlatform: jest.fn(() => false) },
  };
});

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(),
  useSearchParams: jest.fn(),
}));
jest.mock("@/components/navigation/ViewContext", () => ({
  useViewContext: jest.fn(),
}));

const routerMock = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  prefetch: jest.fn(),
  events: { on: jest.fn(), off: jest.fn() },
};
const hardBack = jest.fn();
let mockPathname = "/";
let mockSearchParams = new URLSearchParams();
(useRouter as jest.Mock).mockReturnValue(routerMock);
(usePathname as jest.Mock).mockImplementation(() => mockPathname);
(useSearchParams as jest.Mock).mockImplementation(() => mockSearchParams);
(useViewContext as jest.Mock).mockReturnValue({ hardBack });

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <NavigationHistoryProvider>{children}</NavigationHistoryProvider>
);
const strictWrapper: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <React.StrictMode>
    <NavigationHistoryProvider>{children}</NavigationHistoryProvider>
  </React.StrictMode>
);

describe("NavigationHistoryContext", () => {
  beforeEach(() => {
    jest.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    routerMock.push.mockClear();
    routerMock.replace.mockClear();
    routerMock.prefetch.mockClear();
    hardBack.mockClear();
    mockPathname = "/";
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, "", "/");
  });

  it.each(["/collect", "/collect/orders"])(
    "returns from native %s with the latest source filters",
    (destination) => {
      jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      mockPathname = "/Shelby/collected";
      mockSearchParams = new URLSearchParams("page=1");
      const { result, rerender } = renderHook(
        () => useNavigationHistoryContext(),
        { wrapper }
      );
      mockSearchParams = new URLSearchParams(
        "page=3&collection=memelab&details=closed"
      );
      rerender();
      mockPathname = destination;
      mockSearchParams = new URLSearchParams();
      rerender();
      expect(result.current.canGoBack).toBe(true);
      act(() => result.current.goBack());
      expect(routerMock.push).toHaveBeenCalledWith(
        "/Shelby/collected?page=3&collection=memelab&details=closed"
      );
      mockPathname = "/Shelby/collected";
      mockSearchParams = new URLSearchParams(
        "page=3&collection=memelab&details=closed"
      );
      rerender();
      expect(result.current.canGoBack).toBe(false);
    }
  );

  it("returns from Orders to the current Collect selections before its origin", () => {
    jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    mockPathname = "/the-memes/1";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/collect";
    mockSearchParams = new URLSearchParams("intent=season&definition=2");
    rerender();
    mockSearchParams = new URLSearchParams("intent=season&definition=3");
    rerender();
    mockPathname = "/collect/orders";
    mockSearchParams = new URLSearchParams("operation=receipt");
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith(
      "/collect?intent=season&definition=3"
    );
    mockPathname = "/collect";
    mockSearchParams = new URLSearchParams("intent=season&definition=3");
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith("/the-memes/1");
  });

  it.each(["/collect", "/collect/orders"])(
    "has no invented origin on a cold native %s visit",
    (path) => {
      jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      mockPathname = path;
      const { result } = renderHook(() => useNavigationHistoryContext(), {
        wrapper,
      });
      expect(result.current.canGoBack).toBe(false);
      act(() => result.current.goBack());
      expect(routerMock.push).not.toHaveBeenCalled();
    }
  );

  it("keeps the existing web grouping when leaving Orders", () => {
    mockPathname = "/network";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/collect";
    rerender();
    mockPathname = "/collect/orders";
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenCalledWith("/network");
  });

  it("pushes view and navigates back to previous route", () => {
    const { result } = renderHook(() => useNavigationHistoryContext(), {
      wrapper,
    });
    act(() => {
      result.current.pushView("test" as any);
    });
    act(() => {
      result.current.goBack();
    });
    expect(routerMock.push).toHaveBeenCalledWith("/");
  });

  it.each([false, true])(
    "restores the latest Network page and sort without adding Back steps (native=%s)",
    (native) => {
      jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
      mockPathname = "/network";
      const { result, rerender } = renderHook(
        () => useNavigationHistoryContext(),
        { wrapper }
      );
      mockSearchParams = new URLSearchParams(
        "page=2&sort-by=rep&sort-direction=asc"
      );
      rerender();
      mockPathname = "/Shelby";
      mockSearchParams = new URLSearchParams();
      rerender();
      if (native) {
        expect(routerMock.prefetch).toHaveBeenCalledWith(
          "/network?page=2&sort-by=rep&sort-direction=asc"
        );
      } else {
        expect(routerMock.prefetch).not.toHaveBeenCalled();
      }
      act(() => result.current.goBack());
      expect(routerMock.push).toHaveBeenLastCalledWith(
        "/network?page=2&sort-by=rep&sort-direction=asc"
      );
      mockPathname = "/network";
      mockSearchParams = new URLSearchParams(
        "page=2&sort-by=rep&sort-direction=asc"
      );
      rerender();
      expect(result.current.canGoBack).toBe(false);
    }
  );

  it.each([false, true])(
    "retains the latest fragment without adding a Back step (native=%s)",
    (native) => {
      jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
      mockPathname = "/network";
      mockSearchParams = new URLSearchParams("page=2");
      window.history.replaceState(null, "", "/network?page=2#first");
      const { result, rerender } = renderHook(
        () => useNavigationHistoryContext(),
        { wrapper }
      );
      act(() => {
        window.history.replaceState(null, "", "/network?page=2#latest");
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
      expect(result.current.canGoBack).toBe(false);
      mockPathname = "/Shelby";
      mockSearchParams = new URLSearchParams();
      window.history.replaceState(null, "", "/Shelby#profile");
      rerender();
      act(() => result.current.goBack());
      expect(routerMock.push).toHaveBeenLastCalledWith(
        "/network?page=2#latest"
      );
    }
  );

  it("does not borrow a fragment from a different browser URL", () => {
    mockPathname = "/network";
    mockSearchParams = new URLSearchParams("page=2");
    window.history.replaceState(null, "", "/Shelby#profile");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/Shelby";
    mockSearchParams = new URLSearchParams();
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith("/network?page=2");
  });

  it("records a new visit that supersedes Back without overwriting its target", () => {
    mockPathname = "/network";
    mockSearchParams = new URLSearchParams("page=2");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/Shelby";
    mockSearchParams = new URLSearchParams();
    rerender();
    act(() => result.current.goBack());
    mockPathname = "/another-profile";
    rerender();
    expect(result.current.canGoBack).toBe(true);
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith("/network?page=2");
  });

  it("does not let an outgoing fragment consume the pending Back commit", () => {
    mockPathname = "/network";
    mockSearchParams = new URLSearchParams("page=2");
    window.history.replaceState(null, "", "/network?page=2");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/Shelby";
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, "", "/Shelby");
    rerender();
    act(() => result.current.goBack());
    act(() => {
      window.history.replaceState(null, "", "/Shelby#late");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    mockPathname = "/network";
    mockSearchParams = new URLSearchParams("page=2");
    window.history.replaceState(null, "", "/network?page=2");
    rerender();
    expect(result.current.canGoBack).toBe(false);
    mockPathname = "/other-profile";
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, "", "/other-profile");
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith("/network?page=2");
  });

  it("keeps fragments when the browser uses equivalent query encoding", () => {
    mockPathname = "/network";
    mockSearchParams = new URLSearchParams("name=two+words");
    window.history.replaceState(null, "", "/network?name=two%20words#member");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );
    mockPathname = "/Shelby";
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, "", "/Shelby");
    rerender();
    act(() => result.current.goBack());
    expect(routerMock.push).toHaveBeenLastCalledWith(
      "/network?name=two+words#member"
    );
  });

  it("navigates back through stacked views", () => {
    const { result } = renderHook(() => useNavigationHistoryContext(), {
      wrapper,
    });
    act(() => {
      result.current.pushView("v1" as any);
      result.current.pushView("v2" as any);
    });
    act(() => {
      result.current.goBack();
    });
    expect(hardBack).toHaveBeenCalledWith("v1");
  });

  it("stores canonical message paths for query-style message routes", () => {
    mockPathname = "/messages";
    mockSearchParams = new URLSearchParams("wave=dm-wave");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      {
        wrapper,
      }
    );

    mockPathname = "/waves/wave-1";
    mockSearchParams = new URLSearchParams();
    rerender();

    act(() => {
      result.current.goBack();
    });

    expect(routerMock.push).toHaveBeenCalledWith("/messages/dm-wave");
  });

  it("pops navigation state while returning to an explicit route", () => {
    mockPathname = "/Shelby/collected";
    mockSearchParams = new URLSearchParams("collection=memelab");
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );

    mockPathname = "/meme-lab/65";
    mockSearchParams = new URLSearchParams();
    rerender();

    mockPathname = "/meme-lab/66";
    rerender();

    const returnTo =
      "/Shelby/collected?collection=memelab#collected-card-memelab-65";
    act(() => {
      result.current.goBackTo(returnTo);
    });

    expect(routerMock.push).toHaveBeenCalledWith(returnTo);

    mockPathname = "/Shelby/collected";
    mockSearchParams = new URLSearchParams("collection=memelab");
    rerender();
    expect(result.current.canGoBack).toBe(false);
  });

  it("navigates to an explicit stacked route once in Strict Mode", () => {
    mockPathname = "/Shelby/collected";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper: strictWrapper }
    );

    mockPathname = "/meme-lab/65";
    rerender();

    act(() => {
      result.current.goBackTo("/Shelby/collected");
    });

    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(routerMock.push).toHaveBeenCalledWith("/Shelby/collected");
  });

  it("replaces the current history entry when the explicit route is not stacked", () => {
    mockPathname = "/network";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );

    mockPathname = "/meme-lab/65";
    rerender();

    const returnTo =
      "/Shelby/collected?collection=memelab#collected-card-memelab-65";
    act(() => {
      result.current.goBackTo(returnTo);
    });

    expect(routerMock.replace).toHaveBeenCalledWith(returnTo);

    mockPathname = "/Shelby/collected";
    mockSearchParams = new URLSearchParams("collection=memelab");
    rerender();
    expect(result.current.canGoBack).toBe(true);

    act(() => {
      result.current.goBack();
    });
    expect(routerMock.push).toHaveBeenCalledWith("/network");
  });

  it.each(["goBack", "goBackTo"] as const)(
    "restores the wave view on repeated profile round trips using %s",
    (navigation) => {
      mockPathname = "/waves/wave-1";
      const { result, rerender } = renderHook(
        () => useNavigationHistoryContext(),
        { wrapper }
      );
      const selection = { waveId: "wave-1", view: BrainView.LEADERBOARD };

      act(() => {
        result.current.rememberWaveView(selection);
      });

      for (let visit = 0; visit < 2; visit += 1) {
        mockPathname = "/Articulate";
        rerender();
        expect(result.current.currentWaveView).toBeNull();

        act(() => {
          if (navigation === "goBackTo") {
            result.current.goBackTo("/waves/wave-1");
          } else {
            result.current.goBack();
          }
        });

        expect(routerMock.push).toHaveBeenLastCalledWith("/waves/wave-1");
        mockPathname = "/waves/wave-1";
        rerender();
        expect(result.current.currentWaveView).toEqual(selection);
      }
    }
  );

  it.each(["serialNo=20", "divider=20"])(
    "uses the cleaned Wave URL for app Back before the router catches up with %s",
    (target) => {
      mockPathname = "/waves/wave-1";
      mockSearchParams = new URLSearchParams(`tab=chat&${target}`);
      const { result, rerender } = renderHook(
        () => useNavigationHistoryContext(),
        { wrapper }
      );
      // Chat has removed the one-time target, but useSearchParams still has it.
      window.history.replaceState(null, "", "/waves/wave-1?tab=chat#thread");
      const position = { waveId: "wave-1", serialNo: 23, offset: 80 };
      act(() => result.current.rememberProfileReturn(position));
      mockPathname = "/author";
      mockSearchParams = new URLSearchParams();
      window.history.replaceState(null, "", mockPathname);
      rerender();
      act(() => result.current.goBack());
      expect(routerMock.push).toHaveBeenLastCalledWith(
        "/waves/wave-1?tab=chat#thread"
      );
      expect(result.current.profileReturn).toMatchObject(position);
    }
  );

  it.each(["browser", "app"])(
    "restores only the originating Wave visit on %s Back",
    (back) => {
      mockPathname = "/waves/wave-1";
      window.history.replaceState({ framework: "preserved" }, "", mockPathname);
      const { result, rerender } = renderHook(
        (ready: boolean) => {
          const history = useNavigationHistoryContext();
          useWaveProfileReturn("wave-1", ready);
          return history;
        },
        { wrapper, initialProps: false }
      );
      const position = { waveId: "wave-1", serialNo: 23, offset: 80 };
      act(() => result.current.rememberProfileReturn(position));
      const state: unknown = window.history.state;
      expect(state).toMatchObject({ framework: "preserved" });
      expect(result.current.profileReturn).toBeNull();
      mockPathname = "/author";
      rerender();
      act(() => {
        if (back === "browser")
          window.dispatchEvent(new PopStateEvent("popstate", { state }));
        else result.current.goBack();
      });
      expect(result.current.profileReturn).toMatchObject(position);
      mockPathname = "/waves/wave-1";
      rerender(false);
      expect(result.current.profileReturn).toMatchObject(position);
      rerender(true);
      expect(result.current.profileReturn).toBeNull();
      act(() => {
        window.dispatchEvent(new PopStateEvent("popstate", { state }));
      });
      expect(result.current.profileReturn).toBeNull();
    }
  );

  it("does not restore a previous visit when navigating normally between waves", () => {
    mockPathname = "/waves/wave-1";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );

    act(() => {
      result.current.rememberWaveView({
        waveId: "wave-1",
        view: BrainView.ABOUT,
      });
    });
    mockPathname = "/waves/wave-2";
    rerender();
    mockPathname = "/waves/wave-1";
    rerender();

    expect(result.current.currentWaveView).toBeNull();
  });

  it("does not record a wave selection against another route", () => {
    mockPathname = "/Articulate";
    const { result, rerender } = renderHook(
      () => useNavigationHistoryContext(),
      { wrapper }
    );

    act(() => {
      result.current.rememberWaveView({
        waveId: "wave-1",
        view: BrainView.LEADERBOARD,
      });
    });
    mockPathname = "/waves/wave-1";
    rerender();
    act(() => {
      result.current.goBack();
    });

    expect(result.current.currentWaveView).toBeNull();
  });
});
