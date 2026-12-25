import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import UserPageControl from "@/components/user/identity-page/UserPageControl";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.CONTROL];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: ({ profile }) => (
    <div className="tailwind-scope">
      <UserPageControl profile={profile} />
    </div>
  ),
});

export default Page;
export { generateMetadata };
