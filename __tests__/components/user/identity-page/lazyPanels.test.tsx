import { render, screen } from "@testing-library/react";
import IdentityComingSoonLazy from "@/components/user/identity-page/IdentityComingSoonLazy";
import IdentityNeedsYouLazy from "@/components/user/identity-page/IdentityNeedsYouLazy";
import UserPageIdentityHeaderCICRateLazy from "@/components/user/identity/header/cic-rate/UserPageIdentityHeaderCICRateLazy";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

jest.mock("@/components/user/identity-page/IdentityNeedsYou", () => ({
  __esModule: true,
  default: ({ profile }: { readonly profile: { readonly handle: string } }) => (
    <p>needs you on {profile.handle}</p>
  ),
}));

jest.mock("@/components/user/identity-page/IdentityComingSoon", () => ({
  __esModule: true,
  default: () => <p>coming soon list</p>,
}));

jest.mock(
  "@/components/user/identity/header/cic-rate/UserPageIdentityHeaderCICRate",
  () => ({
    __esModule: true,
    default: ({
      profile,
      isTooltip,
    }: {
      readonly profile: { readonly handle: string };
      readonly isTooltip: boolean;
    }) => (
      <p>
        rate {profile.handle} {isTooltip ? "in the tooltip" : "in the dialog"}
      </p>
    ),
  })
);

const profile = { handle: "northlight" } as ApiIdentity;

describe("the identity page's lazy panels", () => {
  it("loads Anything that needs you and passes the identity on", async () => {
    render(<IdentityNeedsYouLazy profile={profile} />);
    expect(await screen.findByText("needs you on northlight")).toBeVisible();
  });

  it("loads the Coming soon list", async () => {
    render(<IdentityComingSoonLazy />);
    expect(await screen.findByText("coming soon list")).toBeVisible();
  });

  it("holds the NIC rate form's place with a spinner, then shows it with its props, and at once after", async () => {
    const loading = () => document.querySelector("[data-lazy-body-loading]");
    const { unmount } = render(
      <UserPageIdentityHeaderCICRateLazy profile={profile} isTooltip={true} />
    );
    expect(loading()).not.toBeNull();
    expect(
      await screen.findByText("rate northlight in the tooltip")
    ).toBeVisible();
    expect(loading()).toBeNull();
    unmount();

    // Once loaded, the form shows in the same render as its open.
    render(
      <UserPageIdentityHeaderCICRateLazy profile={profile} isTooltip={false} />
    );
    expect(screen.getByText("rate northlight in the dialog")).toBeVisible();
    expect(loading()).toBeNull();
  });
});
