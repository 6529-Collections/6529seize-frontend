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

/** The wide ring's size and where its hub sits, for one identity's ring. */
function wideRing(
  wallets: readonly string[],
  standsFor: string | null,
  validators: number
) {
  const { container, unmount } = render(
    <IdentityRing
      name="northlight"
      level={134}
      wallets={wallets}
      primary={wallets[0] ?? null}
      standsFor={standsFor}
      validators={validators}
    />
  );
  const svg = container.querySelector('[data-identity-ring="wide"]');
  const hub = svg?.querySelector(':scope > circle[r="50"]');
  const ring = {
    width: svg?.getAttribute("width"),
    height: svg?.getAttribute("height"),
    viewBox: svg?.getAttribute("viewBox"),
    hub: [hub?.getAttribute("cx"), hub?.getAttribute("cy")],
  };
  unmount();
  return ring;
}

/** The caption's shown words and its unseen room. */
function captionOf(validators: number) {
  const { container, unmount } = render(
    <IdentityRing
      name="northlight"
      level={134}
      wallets={WALLETS}
      primary={north.primary}
      standsFor={validators > 0 ? north.validatorWallet : null}
      validators={validators}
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
    room: room?.textContent,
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
      />
    );
    const forms = screen.getAllByRole("img", {
      name: `northlight: ${ringCaption("en-US", 134, 3, 2)}`,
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
    expect(container.textContent).not.toMatch(/profile/i);
  });

  it("draws the running wallet's bead as plainly as the others, with its validator dots and words", () => {
    const { container } = render(
      <IdentityRing
        name="northlight"
        level={134}
        wallets={WALLETS}
        primary={north.primary}
        standsFor={north.validatorWallet}
        validators={2}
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
    expect(
      container.querySelector('[data-identity-ring="wide"] [data-ring-runs]')
    ).toHaveTextContent("Runs 2 validators");
  });

  it("keeps the validator wallet's words inside the wide ring", () => {
    const { container } = render(
      <IdentityRing
        name="northlight"
        level={134}
        wallets={WALLETS}
        primary={north.primary}
        standsFor={north.validatorWallet}
        validators={2}
      />
    );
    const wide = container.querySelector('[data-identity-ring="wide"]');
    const width = Number(wide?.getAttribute("width"));
    const runs = wide?.querySelector("[data-ring-runs]");
    expect(runs).toHaveTextContent("Runs 2 validators");
    expect(runs?.getAttribute("text-anchor")).toBe("start");
    // Seven units a letter is a little over the 12 px type's width.
    const end =
      Number(runs?.getAttribute("x")) + 7 * (runs?.textContent ?? "").length;
    expect(end).toBeLessThanOrEqual(width);
    expect(width).toBeGreaterThanOrEqual(440);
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
    "keeps the wide ring's size and hub whether the validator read has answered or not: %s",
    (_, wallets, standsFor) => {
      const before = wideRing(wallets, null, 0);
      expect(Number(before.width)).toBeGreaterThanOrEqual(440);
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
    for (const cell of ["tw-col-start-1", "tw-row-start-1"]) {
      expect(before.roomClass).toContain(cell);
      expect(before.shownClass).toContain(cell);
    }
  });
});
