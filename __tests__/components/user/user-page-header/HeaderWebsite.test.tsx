import HeaderWebsite from "@/components/user/user-page-header/HeaderWebsite";
import SocialStatementIcon from "@/components/user/utils/icons/SocialStatementIcon";
import { STATEMENT_TYPE } from "@/helpers/Types";
import { render, screen } from "@testing-library/react";

it.each([
  ["x.com", STATEMENT_TYPE.X],
  ["threads.net", "THREADS"],
  ["www.threads.com", "THREADS"],
  ["threads.net.example.org", STATEMENT_TYPE.WEBSITE],
  ["example.org@x.com", STATEMENT_TYPE.WEBSITE],
  ["x.com:3000", STATEMENT_TYPE.WEBSITE],
  ["mobile.Twitter.com", STATEMENT_TYPE.X],
  ["www.facebook.com", STATEMENT_TYPE.FACEBOOK],
  ["linkedin.com", STATEMENT_TYPE.LINKED_IN],
  ["instagram.com", STATEMENT_TYPE.INSTAGRAM],
  ["tiktok.com", STATEMENT_TYPE.TIK_TOK],
  ["github.com", STATEMENT_TYPE.GITHUB],
  ["reddit.com", STATEMENT_TYPE.REDDIT],
  ["weibo.com", STATEMENT_TYPE.WEIBO],
  ["writer.substack.com", STATEMENT_TYPE.SUBSTACK],
  ["medium.com", STATEMENT_TYPE.MEDIUM],
  ["mirror.xyz", STATEMENT_TYPE.MIRROR_XYZ],
  ["youtube.com", STATEMENT_TYPE.YOUTUBE],
  ["youtu.be", STATEMENT_TYPE.YOUTUBE],
  ["linktr.ee", STATEMENT_TYPE.LINKTREE],
  ["discord.gg", STATEMENT_TYPE.DISCORD],
  ["t.me", STATEMENT_TYPE.TELEGRAM],
  ["weixin.qq.com", STATEMENT_TYPE.WECHAT],
  ["example.org", STATEMENT_TYPE.WEBSITE],
  ["notx.com", STATEMENT_TYPE.WEBSITE],
  ["instagram.com.example.org", STATEMENT_TYPE.WEBSITE],
  ["x.com@example.org", STATEMENT_TYPE.WEBSITE],
  ["example.org/x.com", STATEMENT_TYPE.WEBSITE],
] as const)("uses the profile icon for the host of %s", (domain, type) => {
  const value = `${domain}/collector?site=twitter.com#github.com`;
  const url = new URL(`https://${value}`);
  const { getByTestId } = render(
    <>
      <HeaderWebsite value={value} />
      <span data-testid="expected-icon">
        <SocialStatementIcon statementType={type} />
      </span>
    </>
  );
  const link = screen.getByRole("link", { name: url.host + url.pathname });
  expect(link).toHaveAttribute("href", url.href);
  expect(link).toHaveAttribute("title", url.href);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
  expect(link.firstElementChild).toHaveAttribute("aria-hidden", "true");
  expect(link.firstElementChild?.innerHTML).toBe(
    getByTestId("expected-icon").innerHTML
  );
});

it.each(["", "https://", "not a host", "https://x.com:bad/path"])(
  "omits an unparseable website %s",
  (value) => {
    render(<HeaderWebsite value={value} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  }
);
