import type { ContextType } from "react";
import type { LayoutContext } from "@/components/brain/my-stream/layout/LayoutContext";
import { layoutBelowNotice } from "@/components/brain/my-stream/layout/layoutBelowNotice";

type Layout = ContextType<typeof LayoutContext>;

const VIEW = "calc(100dvh - 60px - 0px)";
const registerRef = jest.fn();

const layout = (): Layout =>
  ({
    spaces: { headerSpace: 60 },
    registerRef,
    waveViewStyle: { height: VIEW, maxHeight: VIEW, transition: "height 1s" },
    leaderboardViewStyle: { height: VIEW, maxHeight: VIEW },
    contentContainerStyle: { height: VIEW },
    faqViewStyle: { height: 700, maxHeight: 700 },
    notificationsViewStyle: {},
    mobileAboutViewStyle: { height: "auto", maxHeight: "none" },
    isViewportLocked: false,
  }) as unknown as Layout;

describe("layoutBelowNotice", () => {
  it("leaves the layout as it is when no notice takes space", () => {
    const current = layout();
    expect(layoutBelowNotice(current, 0)).toBe(current);
    expect(layoutBelowNotice(current, -5)).toBe(current);
    expect(layoutBelowNotice(current, Number.NaN)).toBe(current);
  });

  it("shortens every view's height and max height by the notice's height", () => {
    const below = layoutBelowNotice(layout(), 137) as unknown as Record<
      string,
      unknown
    >;
    expect(below["waveViewStyle"]).toEqual({
      height: `calc(${VIEW} - 137px)`,
      maxHeight: `calc(${VIEW} - 137px)`,
      transition: "height 1s",
    });
    expect(below["leaderboardViewStyle"]).toEqual({
      height: `calc(${VIEW} - 137px)`,
      maxHeight: `calc(${VIEW} - 137px)`,
    });
    expect(below["contentContainerStyle"]).toEqual({
      height: `calc(${VIEW} - 137px)`,
      maxHeight: undefined,
    });
    expect(below["faqViewStyle"]).toEqual({ height: 563, maxHeight: 563 });
  });

  it("keeps a view without a set height, and everything that isn't a style", () => {
    const below = layoutBelowNotice(layout(), 137) as unknown as Record<
      string,
      unknown
    >;
    expect(below["notificationsViewStyle"]).toEqual({
      height: undefined,
      maxHeight: undefined,
    });
    expect(below["mobileAboutViewStyle"]).toEqual({
      height: "auto",
      maxHeight: "none",
    });
    expect(below["registerRef"]).toBe(registerRef);
    expect(below["spaces"]).toEqual({ headerSpace: 60 });
    expect(below["isViewportLocked"]).toBe(false);
  });
});
