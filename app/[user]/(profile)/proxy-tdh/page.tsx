import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";
import UserPageProxyTdh from "@/components/user/proxy-tdh/UserPageProxyTdh";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS["PROXY-TDH"]];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: UserPageProxyTdh,
});

export default Page;
export { generateMetadata };
