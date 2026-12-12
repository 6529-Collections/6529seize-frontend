import { renderHook } from "@testing-library/react";
import {
  useHeaderContent,
  type HeaderContent,
} from "@/components/user/identity-page/useIdentityContent";
import { useHeaderDocument } from "@/components/user/user-page-header/useHeaderDocument";
import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import type { IdentityContent } from "@/lib/identity-content/profileContent";
import { apiIdentity } from "../identity-page/identityPageTestFixture";

jest.mock("@/components/user/identity-page/useIdentityContent", () => ({
  useHeaderContent: jest.fn(),
}));

const statement = (
  type: string,
  group: STATEMENT_GROUP,
  value: string
): CicStatement =>
  ({
    statement_type: type,
    statement_group: group,
    statement_value: value,
  }) as CicStatement;

const BANNERS = { defaultBanner1: "#000000", defaultBanner2: "#111111" };
/** What the header shows, as useHeaderContent gives it. */
const SHOWN = { banner1Color: "#1f3a8a" } as HeaderContent;
/** A BIO outside the general group, which isn't the About. */
const OTHER_BIO = statement(
  STATEMENT_TYPE.BIO,
  STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT,
  "Not the About."
);

describe("useHeaderDocument", () => {
  const profile = apiIdentity("northlight");

  beforeEach(() => {
    jest.mocked(useHeaderContent).mockReset().mockReturnValue(SHOWN);
  });

  it("takes the About from 6529.io's general BIO and the website from its website statement", () => {
    const about = statement(
      STATEMENT_TYPE.BIO,
      STATEMENT_GROUP.GENERAL,
      "Collecting since 2021."
    );
    const website = statement(
      STATEMENT_TYPE.WEBSITE,
      STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT,
      "https://northlight.example"
    );
    const { result } = renderHook(() =>
      useHeaderDocument(profile, [OTHER_BIO, about, website], BANNERS, null)
    );
    expect(result.current.aboutStatement).toBe(about);
    expect(result.current.documentContent).toBe(SHOWN);
    expect(useHeaderContent).toHaveBeenCalledWith(
      profile,
      { ...BANNERS, hasAbout: true, website: "https://northlight.example" },
      null
    );
  });

  it("has no About and no website where 6529.io has neither", () => {
    const { result } = renderHook(() =>
      useHeaderDocument(profile, [OTHER_BIO], BANNERS, null)
    );
    expect(result.current.aboutStatement).toBeNull();
    expect(useHeaderContent).toHaveBeenCalledWith(
      profile,
      { ...BANNERS, hasAbout: false, website: null },
      null
    );
  });

  it("passes the server's read of the document on to the header", () => {
    const document = { about: "Northern skies." } as IdentityContent;
    renderHook(() => useHeaderDocument(profile, [], BANNERS, document));
    expect(useHeaderContent).toHaveBeenCalledWith(
      profile,
      { ...BANNERS, hasAbout: false, website: null },
      document
    );
  });
});
