import { isNavItemActive } from "@/components/navigation/isNavItemActive";
import type { NavItem } from "@/components/navigation/navTypes";

describe("isNavItemActive", () => {
  it("returns true for Network item when on network routes with no active view", () => {
    const item: NavItem = {
      kind: "route",
      name: "Network",
      href: "/network",
      icon: "",
    } as any;
    expect(
      isNavItemActive(item, "/network", new URLSearchParams(), null, false)
    ).toBe(true);
  });

  it("returns true for Network item when on /nft-activity with no active view", () => {
    const item: NavItem = {
      kind: "route",
      name: "Network",
      href: "/network",
      icon: "",
    } as any;
    expect(
      isNavItemActive(item, "/nft-activity", new URLSearchParams(), null, false)
    ).toBe(true);
  });

  it("returns false for Collections item when on /nft-activity", () => {
    const item: NavItem = {
      kind: "route",
      name: "Collections",
      href: "/the-memes",
      icon: "",
    } as any;
    expect(
      isNavItemActive(item, "/nft-activity", new URLSearchParams(), null, false)
    ).toBe(false);
  });

  it("marks Home active on root with no overlay", () => {
    const item: NavItem = {
      kind: "route",
      name: "Home",
      href: "/",
      icon: "",
    } as any;
    expect(isNavItemActive(item, "/", new URLSearchParams(), null, false)).toBe(
      true
    );
  });

  it("returns true for waves view when viewing non-DM wave sub route", () => {
    const item: NavItem = {
      kind: "view",
      name: "Waves",
      viewKey: "waves",
      icon: "",
    } as any;
    expect(
      isNavItemActive(
        item,
        "/waves",
        new URLSearchParams({ wave: "x1" }),
        null,
        false
      )
    ).toBe(true);
  });

  it("returns true for messages view when current wave is DM", () => {
    const item: NavItem = {
      kind: "view",
      name: "Messages",
      viewKey: "messages",
      icon: "",
    } as any;
    expect(
      isNavItemActive(
        item,
        "/messages",
        new URLSearchParams({ wave: "dm1" }),
        null,
        true
      )
    ).toBe(true);
  });
});
