import type { CicStatement } from "@/entities/IProfile";
import UserPageHeaderAboutStatement, {
  UserPageHeaderAboutText,
} from "./UserPageHeaderAboutStatement";

/**
 * The header's About: the identity's profile document's text where it has
 * one (`documentText`), else 6529.io's About statement.
 */
export default function UserPageHeaderAbout({
  statement,
  documentText = null,
}: {
  readonly statement: CicStatement | null;
  readonly documentText?: string | null;
}) {
  let about = null;
  if (documentText !== null) {
    about = <UserPageHeaderAboutText value={documentText} />;
  } else if (statement) {
    about = <UserPageHeaderAboutStatement statement={statement} />;
  }
  if (about === null) return null;

  return (
    <div id="profile-about" className="tw-scroll-mt-24">
      <div className="tw-max-w-2xl">{about}</div>
    </div>
  );
}
