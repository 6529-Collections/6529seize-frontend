import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TdhYourWalletsPage, {
  generateMetadata,
} from "@/app/network/tdh/consolidation/page";
import { createFactBook } from "@/lib/explained/facts";
import { fixtureFactInputs } from "@/lib/explained/fixtureInputs";

/**
 * 2 Your wallets (TDH-DESIGN.md §4.3, §5.8, §5.9): why a number changed
 * first, the four-wallet rule with its model, the safe way to add a fourth
 * wallet, and every anchor of the old consolidation guide.
 */
jest.mock("@/lib/explained/feed.server", () => ({
  loadFactBook: async () => createFactBook(fixtureFactInputs()),
}));

async function renderPage(locale?: string) {
  return render(
    await TdhYourWalletsPage({
      searchParams: Promise.resolve(locale ? { locale } : {}),
    })
  );
}

// The pages read the reader's language from Accept-Language (the kit's
// resolveExplainedLocale); these tests read as an English browser.
jest.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => (name === "accept-language" ? "en-US" : null),
  }),
}));

// Whether identities live on the 6529 Network now; off unless a test says so.
let mockChainIdentityActive = false;
jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: () => mockChainIdentityActive,
}));

afterEach(() => {
  mockChainIdentityActive = false;
});

/** The text of every figure caption on the page. */
const captions = () =>
  Array.from(document.querySelectorAll("figcaption"), (el) => el.textContent);

/** The page's hero: the header around the lede. */
const hero = () => document.querySelector("[data-ex-lede]")!.closest("header")!;

describe("Your wallets", () => {
  it("opens on the rule, decided and live, with the guided setup", async () => {
    await renderPage();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Up to four wallets count as one collector.",
      })
    ).toBeInTheDocument();
    expect(document.querySelector("[data-ex-lede]")).toHaveTextContent(
      "a fourth needs fresh links, made on or after October 15, 2026."
    );
    // In the hero, and again where the page says how to add a wallet.
    const setups = screen.getAllByRole("link", { name: "Start guided setup" });
    expect(setups).toHaveLength(2);
    for (const setup of setups) {
      expect(setup).toHaveAttribute(
        "href",
        "/safe-collecting/build-consolidation"
      );
    }
    expect(
      screen.getAllByRole("link", { name: "Explain my TDH" })[0]
    ).toHaveAttribute("href", "/network/tdh#explain");
    for (const id of [
      "why",
      "four",
      "add",
      "before",
      "faq",
      "consolidation-status",
      "consolidation-benefits",
      "consolidation-wallets",
      "consolidation-steps",
      "consolidation-before",
      "consolidation-change",
      "consolidation-faq",
      "consolidation-under",
    ]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it("answers one cause at a time: a move, by default, with its picture", async () => {
    const user = userEvent.setup();
    await renderPage();
    const why = document.getElementById("why")!;
    const answer = (key: string) =>
      why.querySelector<HTMLElement>(`[data-ans="${key}"]`)!;
    expect(answer("moved")).toBeVisible();
    expect(answer("added")).not.toBeVisible();
    expect(
      within(answer("moved")).getByRole("img", {
        name: "A linked with B, B linked with C, but A and C not linked: B + C; A alone.",
      })
    ).toBeInTheDocument();
    // One choice of five: a radio group, the picked cause checked.
    const added = within(why).getByRole("radio", { name: "I added a wallet" });
    expect(added).toHaveAttribute("aria-checked", "false");
    await user.click(added);
    expect(added).toHaveAttribute("aria-checked", "true");
    expect(answer("added")).toBeVisible();
    expect(answer("moved")).not.toBeVisible();
    expect(
      within(answer("added")).getByRole("link", { name: "how" })
    ).toHaveAttribute("href", "#add");
    // The arrow keys move the choice, and the focus with it.
    await user.keyboard("{ArrowDown}");
    expect(
      within(why).getByRole("radio", { name: "I sold or sent a copy away" })
    ).toHaveFocus();
    expect(answer("sold")).toBeVisible();
  });

  it("groups wallets with the engine, and Break it links a fifth", async () => {
    const user = userEvent.setup();
    await renderPage();
    const model = document.querySelector<HTMLElement>('[data-lens="wallets"]')!;
    const groups = () =>
      model.querySelector("[data-readout-groups]")?.textContent;
    expect(groups()).toBe("B + C; A alone");
    const preset = (value: string) =>
      model.querySelector<HTMLElement>(`[data-preset="${value}"]`)!;
    await user.click(preset("step1"));
    expect(groups()).toBe("A + D, B + C");
    expect(model).toHaveTextContent("The three are split");
    await user.click(preset("step2"));
    expect(groups()).toBe("A + B + D; C alone");
    await user.click(preset("batch"));
    expect(groups()).toBe("A + B + C + D");
    expect(model).toHaveTextContent("No split.");
    await user.click(preset("oldfour"));
    expect(model).toHaveTextContent("Only three count together.");
    const breakIt = model.querySelector<HTMLElement>('[data-break="five"]')!;
    await user.click(breakIt);
    expect(groups()).toBe("B + C + D + E; A alone");
    expect(model).toHaveAttribute("data-broken", "1");
    expect(
      model.querySelector('[data-wallet="A"] circle')?.getAttribute("stroke")
    ).toBe("#F97066");
    await user.click(breakIt);
    expect(model).toHaveAttribute("data-broken", "0");
    expect(model).toHaveTextContent("Only three count together.");
  });

  it("shows the safe order and the cost, and keeps closed answers out of view", async () => {
    await renderPage();
    const add = document.getElementById("add")!;
    expect(
      within(add).getByRole("figure", { name: "The safe signing order" })
    ).toHaveTextContent("D → A, B, C");
    expect(add).toHaveTextContent("Four transactions at a normal fee");
    // Linked through a delegation manager, every link is its own transaction.
    expect(add).toHaveTextContent("one transaction per link, six in all");
    const faq = document.getElementById("faq")!;
    const details = faq.querySelectorAll("details");
    expect(details).toHaveLength(6);
    expect(details[0]).toHaveAttribute("open");
    // The question D136 raised comes second, open too.
    expect(details[1]).toHaveAttribute("open");
    expect(details[1]).toHaveTextContent(
      "I set up four wallets before Oct 15."
    );
    expect(
      within(faq).getByRole("link", {
        name: "Under the hood: why every pair must link both ways",
      })
    ).toHaveAttribute("href", "/network/tdh/consolidation/design");
  });

  it("renders in French", async () => {
    await renderPage("fr-FR");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Jusqu'à quatre wallets comptent pour un seul collectionneur.",
      })
    ).toBeInTheDocument();
  });

  it("sets its metadata", () => {
    expect(generateMetadata()).toMatchObject({
      title: expect.stringContaining("Your wallets"),
    });
  });
});

describe("Your wallets, by where identities live", () => {
  it("before the 6529 Network: the guided setup, the merge warning, its cards and questions", async () => {
    mockChainIdentityActive = false;
    await renderPage();
    expect(
      screen.getAllByRole("link", { name: "Start guided setup" })
    ).toHaveLength(2);
    expect(
      screen.queryByRole("link", { name: "Add wallets to your identity" })
    ).toBeNull();
    expect(document.querySelector("[data-setup-warn]")).not.toBeNull();
    // The hero states the link rule, with its marks and its legend.
    expect(document.querySelector("[data-ex-lede]")).toHaveTextContent(
      "a fourth needs fresh links"
    );
    expect(captions()).toContainEqual(
      expect.stringContaining("D needs fresh links to all three.")
    );
    expect(within(hero()).getByText("D136")).toBeInTheDocument();
    expect(
      within(document.getElementById("why")!).getByRole("radio", {
        name: "I added a wallet",
      })
    ).toBeInTheDocument();
    const before = document.getElementById("before")!;
    const profileTitle = within(before).getByRole("heading", {
      level: 3,
      name: "Profiles merge for good",
    });
    // A titled card's body: no margin of its own, then the gap under its title.
    expect(profileTitle.nextElementSibling).toHaveClass("tw-m-0", "tw-mt-2");
    expect(
      document.getElementById("faq")!.querySelectorAll("details")
    ).toHaveLength(6);
  });

  it("on the 6529 Network: wallets join the identity, with the 6529 Network guide copy's steps, cautions and questions", async () => {
    mockChainIdentityActive = true;
    await renderPage();
    // In the hero, and again under the steps.
    const joins = screen.getAllByRole("link", {
      name: "Add wallets to your identity",
    });
    expect(joins).toHaveLength(2);
    for (const join of joins) {
      expect(join).toHaveAttribute("href", "/network/identity");
    }
    expect(
      screen.queryByRole("link", { name: "Start guided setup" })
    ).toBeNull();
    // No profiles merge, so no warning that they do.
    expect(document.querySelector("[data-setup-warn]")).toBeNull();
    // The hero says wallets join the identity, without the link rule's
    // marks, legend or "I added a wallet" cause.
    expect(document.querySelector("[data-ex-lede]")).toHaveTextContent(
      "Your wallets join your identity on the 6529 Network."
    );
    expect(captions()).toContainEqual(
      expect.stringContaining("Your wallets count as one collector")
    );
    expect(within(hero()).queryByText("D136")).toBeNull();
    // The link rule's own section keeps its mark.
    expect(
      within(document.getElementById("four")!).getByText("D136")
    ).toBeInTheDocument();
    const why = document.getElementById("why")!;
    expect(
      within(why).queryByRole("radio", { name: "I added a wallet" })
    ).toBeNull();
    expect(within(why).getAllByRole("radio")).toHaveLength(4);

    const add = document.getElementById("add")!;
    expect(
      within(add).getByRole("heading", { level: 2, name: "How to set it up" })
    ).toBeInTheDocument();
    expect(add).toHaveTextContent("Add each wallet");
    expect(add).toHaveTextContent(
      "Add one wallet at a time: a new join can start once the last one has ended."
    );
    expect(
      within(add).getByRole("heading", { level: 3, name: "Changing it later" })
    ).toBeInTheDocument();
    expect(add).toHaveTextContent(
      "Lost or hacked wallet: your other wallets can't remove it yet."
    );
    expect(
      within(add).queryByRole("figure", { name: "The safe signing order" })
    ).toBeNull();

    const before = document.getElementById("before")!;
    expect(within(before).queryByRole("heading", { level: 3 })).toBeNull();
    expect(before).toHaveTextContent(
      "A wallet belongs to one identity at a time."
    );

    const details = document.getElementById("faq")!.querySelectorAll("details");
    expect(
      Array.from(details, (item) => item.querySelector("summary")?.textContent)
    ).toEqual([
      "What does it cost?+–",
      "Do I need to move my NFTs?+–",
      "Can I combine with a friend or another collector?+–",
      "Where can I see my combined wallets?+–",
      "Does it expire?+–",
    ]);
    // The anchors of the old consolidation guide still land.
    for (const id of [
      "consolidation-steps",
      "consolidation-before",
      "consolidation-faq",
    ]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});
