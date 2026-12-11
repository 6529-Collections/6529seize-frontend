import { render, screen } from "@testing-library/react";
import IdentityRing, {
  shortWallet,
} from "@/components/user/identity-page/IdentityRing";
import { ringCaption } from "@/components/user/identity-page/ringCaption";
import { north } from "./identityPageTestFixture";

const WALLETS = [north.primary, north.validatorWallet, north.madeWallet];

describe("IdentityRing", () => {
  it("captions the level, wallets and validators in plain words", () => {
    expect(ringCaption("en-US", 134, 3, 2)).toBe(
      "Level 134 · 3 wallets · 2 validators"
    );
    expect(ringCaption("en-US", 61, 1, 1)).toBe(
      "Level 61 · 1 wallet · 1 validator"
    );
    expect(ringCaption("en-US", 61, 2, 0)).toBe("Level 61 · 2 wallets");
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
      name: "northlight: Level 134 · 3 wallets · 2 validators",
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
});
