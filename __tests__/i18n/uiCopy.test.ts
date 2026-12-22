interface Issue {
  readonly file: string;
  readonly kind: string;
  readonly line: number;
  readonly text: string;
}

const { isUiSource, scanSource, newIssues } =
  require("../../scripts/translations/ui-copy.cjs") as {
    isUiSource: (file: string) => boolean;
    scanSource: (
      file: string,
      source: string,
      dictionary: Readonly<Record<string, string>>
    ) => Issue[];
    newIssues: (current: Issue[], previous: Issue[]) => Issue[];
  };

const source = {
  "waves.send": "Send",
  "waves.hello": "Hello {person}",
  "waves.rich": "Use Safe{Wallet} to sign {count} times",
};

function scan(code: string) {
  return scanSource("components/Example.tsx", code, source);
}

it.each([
  "app/(group)/[id]/page.tsx",
  "app/global-error.tsx",
  "components/Search.tsx",
  "hooks/useVote.ts",
  "standalone/api-docs/src/components/Search.tsx",
  "standalone/standalone-memes-mint/src/app/page.tsx",
])("includes the website module %s", (file) => {
  expect(isUiSource(file)).toBe(true);
});

it.each([
  "i18n/messages/en-US.ts",
  "components/Search.stories.tsx",
  "components/Search.test.tsx",
  "components/__mocks__/Search.tsx",
  "__tests__/components/Search.test.tsx",
  "generated/models/ApiWave.ts",
])("keeps non-UI sources separate from control checks for %s", (file) => {
  expect(isUiSource(file)).toBe(false);
});

it("identifies visible text, accessible names, status text and feedback", () => {
  expect(
    scan(
      [
        'const fallback = "Try again";',
        'const icon = <img alt="Wallet symbol" />;',
        'const input = <input placeholder="Find an account" />;',
        'const button = <Button aria-label={ready ? "Send" : fallback}>Post now</Button>;',
        'const status = <span>{failed && "Failed to post"}</span>;',
        'const help = <span title={user.name ?? "No name"} />;',
        "const count = <span>{`Votes: ${total}`}</span>;",
        'const other = <span>{"Open " + link.title}</span>;',
        'setToast({ title: "Payment declined", type: "error" });',
        'window.confirm("Send now?");',
        'toast.error("再試行");',
      ].join("\n")
    ).map(({ line, kind, text }) => [line, kind, text])
  ).toEqual([
    [2, "alt", "Wallet symbol"],
    [3, "placeholder", "Find an account"],
    [4, "aria-label", "Send"],
    [4, "aria-label", "Try again"],
    [4, "text", "Post now"],
    [5, "text", "Failed to post"],
    [6, "title", "No name"],
    [7, "text", "Votes:"],
    [8, "text", "Open"],
    [9, "feedback", "Payment declined"],
    [10, "feedback", "Send now?"],
    [11, "feedback", "再試行"],
  ]);
});

it("ignores conditions, data, literal product names and source message selectors", () => {
  expect(
    scan(
      [
        'import { t } from "@/i18n/messages";',
        'const button = <Button data-testid="next" aria-label={t(locale, "waves.send")}>',
        '{status === "ready" && user.name} {message.body} {amount} ETH',
        "</Button>;",
        "const info = <><span>OpenSea:</span><span>&#64;6529collections</span><span>&nbsp;</span></>;",
        'const caption = <GuideCaption captionKey="contents" />;',
        'const selector = <StreamToolsLabel label="notice" />;',
        'const tooltip = <ActivityTooltipText message="waves.send" />;',
        'const status = { message: "not submitted", type: "idle" };',
      ].join("\n")
    )
  ).toEqual([]);
  expect(scan("<button>Open OpenSea</button>")).toHaveLength(1);
  expect(scan("setTitle(`${address} | ${title} | 6529.io`)")).toEqual([]);
  expect(scan("setTitle(`${address} | App Wallet | 6529.io`)")).toHaveLength(1);
  expect(scan('<button aria-label="contents" />')).toHaveLength(1);
  expect(scan('<GuideCaption label="Read this guide" />')).toHaveLength(1);
});

it("catches visible tooltip content and ignores its target and translated value", () => {
  expect(
    scan('<button data-tooltip-id="token" data-tooltip-content="Copy" />')
  ).toEqual([
    {
      file: "components/Example.tsx",
      line: 1,
      kind: "data-tooltip-content",
      text: "Copy",
    },
  ]);
  expect(
    scan(
      'import { t } from "@/i18n/messages"; const icon = <Icon data-tooltip-id="token" data-tooltip-content={t(locale,"waves.send")} />'
    )
  ).toEqual([]);
});

it("checks imported key aliases and missing interpolation arguments", () => {
  const calls = [
    'import { t as translate, tRich, getMessageLocale } from "@/i18n/messages";',
    'translate(locale,"waves.unknown");',
    'translate(locale, ready ? "waves.send" : "waves.missing");',
    'translate(locale,"waves.hello");',
    'translate(locale,"waves.hello",{ name });',
    'tRich(locale,"waves.rich",{ count: total });',
    'getMessageLocale(locale,"waves.hello");',
    'translate(locale,"waves.hello",{ person });',
    'translate(locale,"waves.hello",{ ...values });',
  ].join("\n");
  const issues = scan(calls);
  expect(issues.map((issue) => issue.text)).toEqual([
    "waves.unknown",
    "waves.missing",
    "waves.hello {person}",
    "waves.hello {person}",
  ]);
  expect(newIssues(issues, issues)).toEqual(issues);
});

it("rejects changed copy and duplicate instances without a blanket file allowance", () => {
  const old = scan("<button>Send</button>");
  expect(newIssues(scan("\n\n<button>Send</button>"), old)).toEqual([]);
  const current = scan(
    "<><button>Send</button><button>Send</button><button>Stop</button></>"
  );
  expect(newIssues(current, old).map((item) => item.text)).toEqual([
    "Send",
    "Stop",
  ]);
});

it("tracks feedback through constants, branches, spreads and shorthand", () => {
  const issues = scan(
    [
      'const title = "Vote refused";',
      'const warning = { title, type: "warning" };',
      'const payload = { ...warning, description: invalid ? "Try again" : detail };',
      "setToast(ok ? success : payload);",
      'setToast({ message: "Connect your wallet", type: "error" });',
      'const unused = { message: "Internal diagnostic" };',
    ].join("\n")
  );
  expect(issues.map((item) => item.text)).toEqual([
    "Vote refused",
    "Try again",
    "Connect your wallet",
  ]);
});

it("reports unparseable UI sources", () => {
  expect(() => scan("<button>Malformed")).toThrow("components/Example.tsx");
});

it("checks the return branches of a local display helper, without following conditions", () => {
  const issues = scan(
    [
      'const label = "internal state";',
      "const getTitle = (label) => {",
      '  values.map(() => { return "internal lookup"; });',
      '  if (label === "post") return "Create a Post";',
      "  return label;",
      "};",
      'const helper = () => valid ? null : "Enter a valid vote.";',
      'const getToast = () => ({ title: "Sign in again" });',
      "const heading = <Dialog title={getTitle(mode)} />;",
      "const warning = helper();",
      "setToast({ message: warning });",
      "setToast(getToast());",
    ].join("\n")
  );
  expect(issues.map((issue) => issue.text)).toEqual([
    "Create a Post",
    "Enter a valid vote.",
    "Sign in again",
  ]);
});

it("follows named and memoized labels without mistaking dependencies for UI", () => {
  const issues = scan(
    [
      'function attachment(status) { return status === "idle" ? "Waiting" : null; }',
      'const hint = useMemo(() => pinned ? "Unpin" : "Pin", [pinned, "hidden"]);',
      "const status = <span title={hint}>{attachment(state)}</span>;",
      'function log() { return "Unrelated log"; }',
    ].join("\n")
  );
  expect(issues.map((issue) => issue.text)).toEqual([
    "Unpin",
    "Pin",
    "Waiting",
  ]);
});
