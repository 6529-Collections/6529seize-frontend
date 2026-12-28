import { fireEvent, render, screen, within } from "@testing-library/react";
import UserPageIdentityStatements from "@/components/user/identity/statements/UserPageIdentityStatements";
import { statementSources } from "@/components/user/identity/statements/utils/statement-sources";
import { websitePlatform } from "@/components/user/identity/statements/utils/statement-presentation";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import { signedDetails } from "@/lib/identity-content/networkStatements";
import type { IdentityContent } from "@/lib/identity-content/profileContent";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { CicStatement } from "@/entities/IProfile";

const threads = "https://www.threads.com/@skies";
const siteWebsite = "https://example.test/older";
const signedWebsite = "https://example.test/new";
const profile = {
  id: "p",
  handle: "skies",
  classification: ApiProfileClassification.Pseudonym,
  wallets: [],
} as unknown as ApiIdentity;

const content: IdentityContent = {
  ...signedDetails(
    new Map([
      ["classification", "PSEUDONYM"],
      ["statement.CONTACT.WEBSITE.0", threads],
      ["statement.CONTACT.WEBSITE.0.comment", "Posts about the sky"],
      ["statement.CONTACT.WEBSITE.1", signedWebsite],
      ["statement.CONTACT.WEBSITE.2", "https://skies.substack.com/"],
      ["statement.SOCIAL_MEDIA_ACCOUNT.X.0", "javascript:alert(1)"],
      ["statement.SOCIAL_MEDIA_ACCOUNT.DISCORD.0", "northlight"],
      ["statement.NFT_ACCOUNTS.OPENSEA.0", "https://opensea.io/skies"],
    ])
  ),
  about: null,
  picture: null,
  bannerImage: null,
  bannerColors: null,
  website: signedWebsite,
  sitePicture: false,
  siteBanner: false,
  imported: false,
};

function site(
  id: string,
  value: string,
  type = STATEMENT_TYPE.WEBSITE,
  group = STATEMENT_GROUP.CONTACT
): CicStatement {
  return {
    id,
    profile_id: "p",
    statement_group: group,
    statement_type: type,
    statement_value: value,
    statement_comment: null,
    crated_at: "2026-01-01",
  };
}
const ordinary = [site("1", threads), site("2", siteWebsite)];
const mockQuery = jest.fn();
const mockIdentity = jest.fn();

jest.mock("next/navigation", () => ({ useParams: () => ({ user: "skies" }) }));
jest.mock("@tanstack/react-query", () => ({ useQuery: () => mockQuery() }));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: { PROFILE_CIC_STATEMENTS: "site" },
}));
jest.mock("@/components/user/identity-page/useIdentityContent", () => ({
  useIdentityContent: () => mockIdentity(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: "0x1" }),
}));
jest.mock("@/components/auth/Auth", () => ({
  AuthContext: jest
    .requireActual("react")
    .createContext({ activeProfileProxy: null }),
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useIdentityEditingPaused: () => false,
}));
jest.mock("@/helpers/Helpers", () => ({
  ...jest.requireActual("@/helpers/Helpers"),
  amIUser: () => true,
}));
jest.mock(
  "@/components/user/identity/statements/utils/UserPageIdentityDeleteStatementButton",
  () => ({
    __esModule: true,
    default: ({ statement }: { statement: CicStatement }) => (
      <button type="button">Delete {statement.id}</button>
    ),
  })
);

beforeEach(() => {
  mockQuery.mockReturnValue({
    data: ordinary,
    isLoading: false,
    isError: false,
  });
  mockIdentity.mockReturnValue({ content, isResolved: true });
});

it("shows one muted empty message only after both sources resolve without statements", () => {
  const empty = "No ID statements yet.";
  mockQuery.mockReturnValue({ data: [] });
  mockIdentity.mockReturnValue({ content: null, isResolved: false });
  const result = render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByText(empty)).toBeNull();

  mockIdentity.mockReturnValue({
    content: { classification: ApiProfileClassification.Pseudonym },
    isResolved: true,
  });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getByText(empty)).toHaveClass("tw-italic", "tw-text-iron-500");
  expect(screen.queryByText("Signed on the 6529 Network")).toBeNull();
  expect(screen.queryByText("Earlier statements from 6529.io")).toBeNull();

  mockIdentity.mockReturnValue({ content, isResolved: true });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByText(empty)).toBeNull();
  expect(screen.getByRole("button", { name: "Copy Discord" })).toBeVisible();
});

it("keeps the empty message out of loading and error states", () => {
  mockIdentity.mockReturnValue({ content: null, isResolved: true });
  mockQuery.mockReturnValue({ isLoading: true });
  const result = render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByText("No ID statements yet.")).toBeNull();
  mockQuery.mockReturnValue({ isError: true });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getByRole("alert")).toBeVisible();
  expect(screen.queryByText("No ID statements yet.")).toBeNull();
});

it("offers a network retry instead of a blank card when the site has no statements", () => {
  const retry = jest.fn();
  mockQuery.mockReturnValue({ data: [] });
  mockIdentity.mockReturnValue({
    content: null,
    isResolved: false,
    readFailure: { retry, isFetching: false },
  });
  const result = render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Couldn't read the 6529 Network."
  );
  expect(screen.queryByText("No ID statements yet.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);

  mockQuery.mockReturnValue({ data: ordinary });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Couldn't read the 6529 Network."
  );
  expect(screen.getByText("Earlier statements from 6529.io")).toBeVisible();
  expect(screen.getByRole("button", { name: "Copy Threads" })).toBeVisible();

  mockQuery.mockReturnValue({ data: [] });
  mockIdentity.mockReturnValue({ content: null, isResolved: true });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("No ID statements yet.")).toBeVisible();
});

it("retries both failed sources with a single action", () => {
  const retryNetwork = jest.fn();
  const retrySite = jest.fn();
  mockQuery.mockReturnValue({
    isError: true,
    isFetching: false,
    refetch: retrySite,
  });
  mockIdentity.mockReturnValue({
    content: null,
    isResolved: false,
    readFailure: { retry: retryNetwork, isFetching: false },
  });
  render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect(screen.queryByText("No ID statements yet.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retrySite).toHaveBeenCalledTimes(1);
  expect(retryNetwork).toHaveBeenCalledTimes(1);
});

it("shows site statements directly when only the header classification is signed", () => {
  mockIdentity.mockReturnValue({
    content: { classification: ApiProfileClassification.Pseudonym },
    isResolved: true,
  });
  render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByText("No ID statements yet.")).toBeNull();
  expect(screen.queryByText("Signed on the 6529 Network")).toBeNull();
  expect(screen.queryByText("Earlier statements from 6529.io")).toBeNull();
  expect(screen.queryByText("Classification · Pseudonym")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Signed network details" })
  ).toBeNull();
  expect(screen.getByRole("link", { name: "Open Website" })).toHaveAttribute(
    "href",
    siteWebsite
  );
  expect(screen.getByRole("button", { name: "Copy Threads" })).toBeVisible();
});

it.each([ApiProfileClassification.Organization, undefined])(
  "keeps the signed classification without statements when the header is %s",
  (classification) => {
    mockIdentity.mockReturnValue({
      content: { classification: ApiProfileClassification.Pseudonym },
    });
    const header = { ...profile, classification } as ApiIdentity;
    render(<UserPageIdentityStatements profile={header} />);
    expect(screen.getByText("Signed on the 6529 Network")).toBeVisible();
    expect(screen.getByText("Classification · Pseudonym")).toBeVisible();
    expect(screen.getByText("Earlier statements from 6529.io")).toBeVisible();
  }
);

it("keeps signed statements and site actions separate even when classifications match", () => {
  render(<UserPageIdentityStatements profile={profile} />);
  const network = screen
    .getByRole("heading", { name: "Signed on the 6529 Network" })
    .closest("section")!;
  const saved = screen
    .getByRole("heading", { name: "Earlier statements from 6529.io" })
    .closest("section")!;
  const notice =
    "The holder signed these details. Signing does not verify ownership of a linked account.";
  const info = within(network).getByRole("button", {
    name: "Signed network details",
  });
  expect(screen.queryByText(notice)).not.toBeInTheDocument();
  fireEvent.click(info);
  expect(screen.getByRole("tooltip")).toHaveTextContent(notice);
  expect(info).toHaveAccessibleDescription(notice);
  fireEvent.keyDown(info, { key: "Escape" });
  expect(screen.queryByText(notice)).not.toBeInTheDocument();
  expect(
    screen.getAllByRole("heading", { name: /ID Statements/ })
  ).toHaveLength(1);
  expect(
    within(network).getByRole("link", { name: "Open Threads" })
  ).toHaveAttribute("href", threads);
  expect(
    within(network).getByRole("link", { name: "Open Substack" })
  ).toHaveAttribute("href", "https://skies.substack.com/");
  expect(within(network).getByText("threads.com/@skies")).toBeVisible();
  expect(within(network).getByText("Posts about the sky")).toBeVisible();
  expect(within(network).getByText("Classification · Pseudonym")).toBeVisible();
  expect(within(network).getByRole("button", { name: "Copy X" })).toBeEnabled();
  expect(within(network).queryByRole("link", { name: "Open X" })).toBeNull();
  expect(
    within(network).getByRole("link", { name: "Open Website" })
  ).toHaveAttribute("href", signedWebsite);
  expect(within(network).queryByRole("button", { name: /Delete/ })).toBeNull();
  expect(
    within(saved).getByRole("link", { name: "Open Website" })
  ).toHaveAttribute("href", siteWebsite);
  expect(
    within(saved).queryByRole("link", { name: "Open Threads" })
  ).toBeNull();
  const toggle = within(saved).getByRole("button", {
    name: /1 statement also appears above/,
  });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(
    within(saved).getByRole("link", { name: "Open Threads" })
  ).toHaveAttribute("href", threads);
  expect(within(saved).getByRole("button", { name: "Delete 1" })).toBeVisible();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(within(saved).queryByRole("button", { name: "Delete 1" })).toBeNull();
});

it("keeps all matches discoverable and visible again if the signed data goes away", () => {
  mockQuery.mockReturnValue({
    data: [site("1", threads), site("2", signedWebsite)],
  });
  const result = render(<UserPageIdentityStatements profile={profile} />);
  expect(
    screen.getByRole("button", {
      name: "All 2 statements also appear above. Show",
    })
  ).toBeVisible();
  mockIdentity.mockReturnValue({ content: { ...content, imported: true } });
  result.rerender(<UserPageIdentityStatements profile={profile} />);
  expect(screen.queryByText("Signed on the 6529 Network")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Signed network details" })
  ).toBeNull();
  expect(screen.getByRole("button", { name: "Delete 1" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Delete 2" })).toBeVisible();
});

it("keeps network statements visible during a failed site read", () => {
  const refetch = jest.fn();
  mockQuery.mockReturnValue({ data: ordinary, isError: true, refetch });
  render(<UserPageIdentityStatements profile={profile} />);
  expect(screen.getByRole("link", { name: "Open Threads" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it("matches only the same handle on the same platform and keeps verification posts separate", () => {
  const discord = site("3", "northlight", STATEMENT_TYPE.DISCORD);
  const github = site(
    "4",
    "northlight",
    STATEMENT_TYPE.GITHUB,
    STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT
  );
  const post = site(
    "5",
    threads,
    STATEMENT_TYPE.LINK,
    STATEMENT_GROUP.SOCIAL_MEDIA_VERIFICATION_POST
  );
  const query = site("6", threads + "?view=1");
  const groups = statementSources(content, [
    ...ordinary,
    discord,
    github,
    post,
    query,
  ]);
  expect(groups.matches).toEqual([ordinary[0], discord]);
  expect(groups.site.socialMediaAccounts).toEqual([github, query]);
  expect(groups.site.socialMediaVerificationPosts).toEqual([post]);
  expect(Object.values(groups.network).flat()).toHaveLength(6);
  expect(Object.values(groups.site).flat()).toHaveLength(4);
});

it.each([
  "https://threads.com.test/@user",
  "https://threads.com@other.test",
  "https://ev il.substack.com",
  "javascript:alert(1)",
  "https://notsubstack.com",
])("does not brand an unrelated website %s", (value) => {
  expect(websitePlatform(value)).toBeUndefined();
});
