/** @jest-environment node */
import {
  VALIDATOR_GUIDE_PAGES,
  VALIDATOR_GUIDE_PATHS,
} from "@/lib/validator-page/content/guidePages";

// The same rule as ValidatorMarkdown's heading ids.
const slugify = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/['’]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");

const headingIds = (markdown: string) =>
  new Set(
    markdown
      .split("\n")
      .filter((line) => /^#{2,3} /.test(line))
      .map((line) => slugify(line.replace(/^#+ /, "")))
  );

const pageBySlug = new Map(
  VALIDATOR_GUIDE_PAGES.map((page) => [page.slug, page])
);

const links = (markdown: string) =>
  [...markdown.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]!);

describe("validator setup guide pages", () => {
  it("starts with the start page and has one entry per slug", () => {
    expect(VALIDATOR_GUIDE_PAGES[0]?.slug).toBe("");
    expect(pageBySlug.size).toBe(VALIDATOR_GUIDE_PAGES.length);
  });

  it.each(VALIDATOR_GUIDE_PAGES.map((page) => [page.navTitle, page]))(
    "%s: every link inside the guide reaches a page and a heading",
    (_title, page) => {
      for (const href of links(page.markdown)) {
        if (href.startsWith("#")) {
          expect(headingIds(page.markdown)).toContain(href.slice(1));
          continue;
        }
        if (!href.startsWith("/validator/guide")) {
          continue;
        }
        const [path = "", anchor] = href.split("#");
        const slug = path.replace(/^\/validator\/guide\/?/, "");
        const target = pageBySlug.get(slug);
        expect(target).toBeDefined();
        if (anchor && target) {
          expect(headingIds(target.markdown)).toContain(anchor);
        }
      }
    }
  );

  it.each(VALIDATOR_GUIDE_PAGES.map((page) => [page.navTitle, page.markdown]))(
    "%s: no draft marker, em dash or reference link is left",
    (_title, markdown) => {
      for (const marker of [
        "[check",
        "[measure",
        "[link",
        "[needs test",
        "{{",
        "](WAVE)",
        "][",
        "—",
      ]) {
        expect(markdown).not.toContain(marker);
      }
    }
  );

  // Rule version 11: with no signing rules, adding a wallet or removing
  // another one counts the identity's long-standing wallets, and with too
  // few signatures it waits and can be cancelled.
  it("states the rule for wallet changes without signing rules", () => {
    const identity = pageBySlug.get("identity")?.markdown ?? "";
    const keys = pageBySlug.get("keys-and-privacy")?.markdown ?? "";
    const authorize = pageBySlug.get("authorize")?.markdown ?? "";
    for (const markdown of [identity, keys]) {
      expect(markdown).not.toContain("any one wallet signs each change");
      expect(markdown).not.toContain("can remove only itself");
      expect(markdown).not.toContain("can take only itself out");
    }
    for (const sentence of [
      "Without signing rules, adding a wallet needs the signatures of more than half of your identity's long-standing wallets to apply at once.",
      "So does removing a wallet other than the one that signs.",
      "With half or fewer, the change waits 7 days, and any long-standing wallet of the identity can cancel it until then.",
      "One wallet can have at most 2 changes waiting at a time.",
      "Every wallet of the identity that signs such a change must be long-standing.",
      "A wallet can still remove itself at once.",
      "The page asks every wallet of the identity to sign the first rules, and each one must be long-standing (see the list below).",
      "when your identity has two or more long-standing wallets, the join waits 7 days.",
      "The page then says **Wallet added.**, but the wallet joins only at the first 00:00 UTC after the 7 days end, unless a long-standing wallet cancels it first.",
      "A wallet is long-standing if it created your identity or came with it from 6529.io.",
      "- from the second day's TDH after it joined, after 00:00 UTC, if it joined from 5 December 2026 while your identity had no signing rules and more than half of the long-standing wallets signed its join, or if it came in when another identity merged into yours;",
      "- otherwise from the seventh day's TDH after it joined, after 00:00 UTC, and not before 12 December 2026. Until then, any one long-standing wallet can remove it at once.",
      "For a wallet whose join waited, these days count from the day its 7 days ended.",
      "The validator app doesn't offer all of this yet. Without signing rules it can't remove a wallet other than the one that signs, let more than one wallet of your identity sign a join, or cancel a waiting change. Until it can, a wallet leaves only by itself, with **Leave this identity**.",
      "With signing rules, if a wallet is stolen, remove it from your identity with **Remove a wallet**.",
      "Who can change your wallets without signing rules, what makes a wallet long-standing, and what the validator app offers without signing rules are as release 0.31.6's code has them.",
    ]) {
      expect(identity).toContain(sentence);
    }
    // A join under signing rules, or from before 5 December 2026, is never
    // the second-day case.
    expect(identity).not.toContain(
      "- from the second day's TDH after it joined, after 00:00 UTC, if more than half of the long-standing wallets signed its join, or if it came in when another identity merged into yours;"
    );
    expect(identity).not.toContain(
      "For a wallet whose join waited, these days count from the day the join applied."
    );
    // The rule sits with signing rules, and the validator paragraph closes
    // the section.
    const rule = identity.indexOf("Without signing rules, adding a wallet");
    const app = identity.indexOf(
      "The validator app doesn't offer all of this yet."
    );
    const validator = identity.indexOf(
      "Check [which wallet counts for validation]"
    );
    expect(rule).toBeGreaterThan(identity.indexOf("## Signing rules"));
    expect(app).toBeGreaterThan(rule);
    expect(validator).toBeGreaterThan(app);
    expect(validator).toBeLessThan(identity.indexOf("## Fees"));

    expect(authorize).toContain("Check that your wallet or identity has TDH.");
    expect(authorize).toContain(
      "wait until the join takes effect and the next day's TDH includes it"
    );

    expect(keys).not.toContain(
      "a stolen wallet that is long-standing can cancel any change"
    );
    for (const sentence of [
      "Without signing rules, if the stolen wallet is long-standing, they can also add wallets to your identity, up to 16, and remove your other wallets.",
      // A paragraph of its own, after what any stolen wallet can do.
      "and set and revoke its delegations. They can also let other keys sign for it,",
      "up to a limit the thief chooses.\n\nWithout signing rules, if the stolen wallet is long-standing,",
      "Without signing rules, such a change waits 7 days when your identity has two or more long-standing wallets, and applies at once when the stolen wallet is the only one. They can remove at once a wallet that is still in its seventh-day wait to become long-standing ([Your identity and wallets](/validator/guide/identity#signing-rules)).",
      "the validator app can't remove the stolen wallet. A stolen wallet that is long-standing could also cancel a removal that waits.",
    ]) {
      expect(keys).toContain(sentence);
    }
    // The warning about giving other keys permission appears once; the seventh-day
    // removal gives no date.
    expect(keys.split("let other keys sign for it").length).toBe(2);
    expect(keys).not.toContain(
      "Removing a wallet that becomes long-standing only from the seventh day after it joined applies at once until then"
    );

    // The chain's own words for a wallet's standing, and its operation and
    // refusal names, stay off the pages.
    for (const markdown of [identity, keys, authorize]) {
      expect(markdown).not.toMatch(/\b(senior|junior|probation|profile)/i);
      expect(markdown).not.toMatch(
        /IDENTITY_(JOIN|REMOVE)|POLICY_(SET|CANCEL)|NOT_SENIOR|CHANGE_LIMIT/
      );
    }
  });

  it("distinguishes watching, authorizing and qualifying to vote", () => {
    const start = pageBySlug.get("")?.markdown ?? "";
    expect(start).toContain("without creating an identity or buying a Meme");
    expect(start).toContain("follow the network without TDH");
    expect(start).toContain("cannot move your NFTs or funds");
    expect(start).toContain("Never copy the [validator folder]");
    expect(start).toContain(
      "seed phrase, private key, password or one-time link"
    );
    const identity = pageBySlug.get("identity")?.markdown ?? "";
    expect(identity).toContain("a single wallet counts automatically");
    expect(identity).toContain("no validator counts until the rules pick one");
    expect(identity).toContain(
      "Delegation doesn't make it part of your identity"
    );
    const authorize = pageBySlug.get("authorize")?.markdown ?? "";
    expect(authorize).toContain("replaces the whole list of validator keys");
    expect(authorize).toContain("Reject any mismatch, transaction or fee");
    for (const { markdown } of VALIDATOR_GUIDE_PAGES) {
      expect(markdown).not.toContain(
        "Signing rules don't cover your validator"
      );
      expect(markdown).not.toContain("any of them works");
    }
  });

  it("explains why a signer can have zero votes or proposals", () => {
    const check = pageBySlug.get("check")?.markdown ?? "";
    for (const detail of [
      "00:15 UTC",
      "19:00 UTC",
      "22:00 UTC",
      "If your key misses the cutoff",
      "a voting slot about every four minutes",
      "days without proposing a block",
      "Included votes can earn $fake6529",
      "TDH signature for that day",
      "the network applies the next TDH day",
      "vest over 90 days",
    ]) {
      expect(check).toContain(detail);
    }
  });

  it("links each path card to a page", () => {
    for (const path of VALIDATOR_GUIDE_PATHS) {
      expect(
        pageBySlug.get(path.href.replace("/validator/guide/", ""))
      ).toBeDefined();
    }
  });
});
