import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import UserPageProxyTab from "@/components/user/proxy/UserPageProxyTab";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";

function ProxyTab({ profile }: { readonly profile: ApiIdentity }) {
  return <UserPageProxyTab profile={profile} />;
}

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.PROXY];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: ProxyTab,
});

export default Page;
export { generateMetadata };
