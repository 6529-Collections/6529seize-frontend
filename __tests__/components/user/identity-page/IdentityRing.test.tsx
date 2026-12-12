import { render, screen } from "@testing-library/react";
import IdentityRing, {
  shortWallet,
} from "@/components/user/identity-page/IdentityRing";
import { ringCaption } from "@/components/user/identity-page/ringCaption";
import { north, quiet } from "./identityPageTestFixture";

const WALLETS = [north.primary, north.validatorWallet, north.madeWallet];
/** Made-up wallets for rings with more beads. */
const made = (n: number) =>
  Array.from({ length: n }, (_, i) => `0x${String(i + 1).repeat(40)}`);
const FIVE = [...WALLETS, ...made(2)];
const SEVEN = [...WALLETS, ...made(4)];

/**
 * The wide ring's size, where its hub sits and where each bead's address
 * and tag sit, for one identity's ring.
 */
function wideRing(
  wallets: readonly string[],
  standsFor: string | null,
  validators: number,
  roomForValidators = true
) {
  const { container, unmount } = render(
    <IdentityRing
      name="northlight"
      level={134}
      wallets={wallets}
      primary={wallets[0] ?? null}
      standsFor={standsFor}
      validators={validators}
      roomForValidators={roomForValidators}
    />
  );
  const svg = container.querySelector('[data-identity-ring="wide"]');
  const hub = svg?.querySelector(':scope > circle[r="50"]');
  const ring = {
    width: svg?.getAttribute("width"),
    height: svg?.getAttribute("height"),
    viewBox: svg?.getAttribute("viewBox"),
    hub: [hub?.getAttribute("cx"), hub?.getAttribute("cy")],
    labels: [...(svg?.querySelectorAll("g[data-wallet]") ?? [])].map((bead) => [
      bead.getAttribute("data-wallet"),
      ...[...bead.querySelectorAll("text")].map((text) => [
        text.getAttribute("x"),
        text.getAttribute("y"),
        text.getAttribute("text-anchor"),
      ]),
    ]),
  };
  unmount();
  return ring;
}

/** The caption's shown words and its unseen room. */
function captionOf(validators: number, roomForValidators = true) {
  const { container, unmount } = render(
    <IdentityRing
      name="northlight"
      level={134}
      wallets={WALLETS}
      primary={north.primary}
      standsFor={validators > 0 ? north.validatorWallet : null}
      validators={validators}
      roomForValidators={roomForValidators}
    />
  );
  const figcaption = container.querySelector("figcaption");
  const room = figcaption?.querySelector("[data-ring-caption-room]") ?? null;
  const shown = [...(figcaption?.children ?? [])].filter(
    (child) => child !== room
  );
  const caption = {
    shown: shown.map((child) => child.textContent),
    shownClass: shown[0]?.getAttribute("class") ?? "",
    text: figcaption?.textContent,
    room: room?.getAttribute("data-ring-caption-room"),
    roomNodes: room?.childNodes.length,
    roomClass: room?.getAttribute("class") ?? "",
    roomHidden: room?.getAttribute("aria-hidden"),
  };
  unmount();
  return caption;
}

describe("IdentityRing", () => {
  it("captions the level, wallets and validators in plain words", () => {
    // Spaces inside a part don't break; the line may break after a dot.
    const plain = (text: string) => text.replaceAll("\u00a0", "_");
    expect(plain(ringCaption("en-US", 134, 3, 2))).toBe(
      "Level_134_· 3_wallets_· 2_validators"
    );
    expect(plain(ringCaption("en-US", 61, 1, 1))).toBe(
      "Level_61_· 1_wallet_· 1_validator"
    );
    expect(plain(ringCaption("en-US", 61, 2, 0))).toBe("Level_61_· 2_wallets");
  });

  it("shortens a wallet to its first and last digits", () => {
    expect(shortWallet(north.validatorWallet)).toBe("0xa1c4…9f02");
    expect(shortWallet("0x12")).toBe("0x12");
  });

  it("draws one bead per wallet with one caption for both sizes", () => {
    const { container } = render(
      <IdentityRing
        name="northlight"
        level={134}
        wallets={WALLETS}
        primary={north.primary}
        standsFor={north.validatorWallet}
        validators={2}
        roomForValidators
      />
    );
    const forms = screen.getAllByRole("img", {
      name: `northlight: ${ringCaption("en-US", 134, 3, 2)}; 0xa1c4…9f02 runs 2 validators`,
    });
    // The wide ring and the phone row; CSS shows one of them.
    expect(forms).toHaveLength(2);
    for (const form of forms) {
      expect(form.querySelectorAll("[data-wallet]")).toHaveLength(3);
    }
    expect(container.querySelectorAll("figcaption")).toHaveLength(1);
    expect(container.querySelector("figcaption")).toHaveTextContent(
      "Level 134 · 3 wallets · 2 validators"
    );
    // jsdom draws nothing, so the caption's two guards are checked by
    // class: it is never narrower than its longest piece that can't break,
    // and a word breaks before it leaves the caption. A 320 px desktop
    // browser once left the caption 39 px and "4 validators" ran 26 px
    // past the page.
    expect(container.querySelector("figcaption")).toHaveClass(
      "tw-min-w-min",
      "tw-break-words"
    );
    expect(container.querySelector("figcaption")).not.toHaveClass("tw-min-w-0");
    expect(container.textContent).not.toMatch(/profile/i);
  });

  it("draws the running wallet's bead as plainly as the others, with its validator dots and no words by it", () => {
    const { container } = render(
      <IdentityRing
        name="northlight"
        level={134}
        wallets={WALLETS}
        primary={north.primary}
        standsFor={north.validatorWallet}
        validators={2}
        roomForValidators
      />
    );
    expect(container.querySelector("[data-validator-mark]")).toBeNull();
    const forms = container.querySelectorAll("[data-identity-ring]");
    expect(forms).toHaveLength(2);
    // The bead, apart from the validator dots around it.
    const beads = (wallet: string, form: Element) =>
      [...form.querySelectorAll(`[data-wallet="${wallet}"] circle`)].filter(
        (circle) => !circle.classList.contains("tw-fill-primary-300")
      );
    for (const form of forms) {
      const runner = beads(north.validatorWallet, form);
      const other = beads(north.madeWallet, form);
      expect(runner).toHaveLength(1);
      expect(runner[0]?.getAttribute("r")).toBe(other[0]?.getAttribute("r"));
      expect(runner[0]?.getAttribute("class")).toBe(
        other[0]?.getAttribute("class")
      );
      // One dot per validator beside it.
      expect(
        form.querySelectorAll(
          `[data-wallet="${north.validatorWallet}"] circle.tw-fill-primary-300`
        )
      ).toHaveLength(2);
    }
    // The caption counts the validators; the bead carries only its address.
    for (const form of forms) {
      expect(form.textContent).not.toMatch(/validator/i);
    }
    expect(
      container.querySelector(
        `[data-identity-ring="wide"] [data-wallet="${north.validatorWallet}"]`
      )?.textContent
    ).toBe("0xa1c4…9f02");
  });

  it("names the wallet that runs the validators in the ring's label", () => {
    const labels = (standsFor: string | null, validators: number) => {
      const { container, unmount } = render(
        <IdentityRing
          name="northlight"
          level={134}
          wallets={WALLETS}
          primary={north.primary}
          standsFor={standsFor}
          validators={validators}
          roomForValidators
        />
      );
      const names = [...container.querySelectorAll("[data-identity-ring]")].map(
        (form) => form.getAttribute("aria-label")
      );
      unmount();
      return names;
    };
    const caption = (validators: number) =>
      ringCaption("en-US", 134, 3, validators);
    expect(labels(north.validatorWallet, 1)).toEqual([
      `northlight: ${caption(1)}; 0xa1c4…9f02 runs 1 validator`,
      `northlight: ${caption(1)}; 0xa1c4…9f02 runs 1 validator`,
    ]);
    expect(labels(null, 0)).toEqual([
      `northlight: ${caption(0)}`,
      `northlight: ${caption(0)}`,
    ]);
  });

  it("holds only the dots' room by each bead, so the three-wallet ring stays near its usual width", () => {
    // The usual width is 440. Each side bead's address sits 10 units
    // further out than it would without the room.
    expect(wideRing(WALLETS, null, 0).width).toBe("448");
    expect(wideRing(quiet.wallets, null, 0).width).toBe("440");
  });

  it("holds no room where the site doesn't ask the chain", () => {
    const asked = wideRing(WALLETS, null, 0);
    const notAsked = wideRing(WALLETS, null, 0, false);
    expect(Number(notAsked.height)).toBeLessThan(Number(asked.height));
    expect(notAsked.width).toBe("440");
    expect(captionOf(0, false).room).toBeUndefined();
  });

  // Before the chain's validator read answers, the ring has no count and
  // no wallet that runs them.
  it.each([
    [
      "three wallets, one beside the hub running them",
      WALLETS,
      north.validatorWallet,
    ],
    [
      "three wallets, the one over the hub running them",
      WALLETS,
      north.primary,
    ],
    ["two wallets", quiet.wallets, quiet.wallets[0]!],
    ["one wallet", [north.primary], north.primary],
    ["five wallets", FIVE, FIVE[3]!],
    ["seven wallets, without words by the beads", SEVEN, SEVEN[4]!],
  ])(
    "keeps the wide ring's size, hub and labels whether the validator read has answered or not: %s",
    (_, wallets, standsFor) => {
      const before = wideRing(wallets, null, 0);
      expect(Number(before.width)).toBeGreaterThanOrEqual(440);
      expect(before.labels).toHaveLength(wallets.length);
      for (const validators of [1, 2, 99]) {
        expect(wideRing(wallets, standsFor, validators)).toEqual(before);
      }
    }
  );

  it("holds the caption's room for the validator count's words, before and after the count comes", () => {
    const before = captionOf(0);
    const after = captionOf(2);
    expect(before.shown).toEqual([ringCaption("en-US", 134, 3, 0)]);
    expect(after.shown).toEqual([ringCaption("en-US", 134, 3, 2)]);
    // The room is the same words either way, unseen and skipped by screen
    // readers, in the shown caption's cell.
    expect(before.room).toBe(ringCaption("en-US", 134, 3, 99));
    expect(after.room).toBe(before.room);
    expect(before.roomHidden).toBe("true");
    expect(before.roomClass).toContain("tw-invisible");
    // Its words are drawn from the attribute, not held as text: the page's
    // text is the shown caption alone. They are drawn in the line, not
    // placed absolutely as the site's styles place every ::before, so they
    // take their room.
    expect(before.roomClass).toContain(
      "[&::before]:[content:attr(data-ring-caption-room)]"
    );
    expect(before.roomClass).toContain("[&::before]:tw-static");
    expect(before.roomClass).not.toContain("tw-content-");
    expect(before.roomNodes).toBe(0);
    expect(before.text).toBe(ringCaption("en-US", 134, 3, 0));
    expect(after.text).toBe(ringCaption("en-US", 134, 3, 2));
    for (const cell of ["tw-col-start-1", "tw-row-start-1"]) {
      expect(before.roomClass).toContain(cell);
      expect(before.shownClass).toContain(cell);
    }
  });
});
