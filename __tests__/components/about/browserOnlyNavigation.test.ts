import {
  getAboutNavItemHref,
  getVisibleAboutNavGroups,
} from "@/components/about/about.routes";
import { getVisibleToolsNavGroups } from "@/components/tools/tools.routes";

// The 6529 Mobile app keeps links to its own site inside its web view, so its
// menus leave out pages that only work in a browser, such as the API docs.
describe.each([
  [false, true],
  [true, false],
])("browser-only pages (inNativeApp=%s)", (inNativeApp, apiDocsListed) => {
  it("applies to the About index, dropdown and sidebar data", () => {
    const hrefs = getVisibleAboutNavGroups({
      hideSubscriptions: false,
      inNativeApp,
    }).flatMap((group) => group.items.map(getAboutNavItemHref));

    expect(hrefs.includes("/tools/api")).toBe(apiDocsListed);
    expect(hrefs).toContain("/tools/block-finder");
  });

  it("applies to the Tools index", () => {
    const hrefs = getVisibleToolsNavGroups({
      appWalletsSupported: false,
      hideSubscriptions: false,
      inNativeApp,
    }).flatMap((group) => group.items.map((item) => item.href));

    expect(hrefs.includes("/tools/api")).toBe(apiDocsListed);
    expect(hrefs).toContain("/tools/block-finder");
  });
});
