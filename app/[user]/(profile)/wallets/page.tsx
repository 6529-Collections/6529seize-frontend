import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import UserPageWallets from "@/components/user/identity-page/UserPageWallets";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.WALLETS];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: ({ profile }) => (
    <div className="tailwind-scope">
      <UserPageWallets profile={profile} />
    </div>
  ),
});

export default Page;
export { generateMetadata };
