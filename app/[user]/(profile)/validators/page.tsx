import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import UserPageValidators from "@/components/user/identity-page/UserPageValidators";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.VALIDATORS];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: ({ profile }) => (
    <div className="tailwind-scope">
      <UserPageValidators profile={profile} />
    </div>
  ),
});

export default Page;
export { generateMetadata };
