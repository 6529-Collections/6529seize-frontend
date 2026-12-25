import { fireEvent, render, screen } from "@testing-library/react";
import { KeptRecord } from "@/app/museum/network/series/_squiggle/kept/KeptRecord";
import { KeptSources } from "@/app/museum/network/series/_squiggle/kept/KeptSources";
import {
  KEPT_P5,
  KEPT_PAGE,
  KEPT_SCRIPT,
} from "@/app/museum/network/series/_squiggle/kept/record";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

const HASH =
  "0xa26445775f4debf15cab60ab2ef32ddb926e21464e72e8360555e801a24bcaf3";

const text = (key: Parameters<typeof t>[1]) => t(DEFAULT_LOCALE, key);

describe("Kept room sources", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/kept");
  });

  it("says where each frame's #6529 is coming from until it loads", () => {
    render(<KeptSources hash={HASH} initialArtBlocksOff={false} />);
    expect(
      screen.getByText(text("museum.squiggle.kept.frame.loadingArtBlocks"))
    ).toBeTruthy();
    expect(
      screen.getAllByText(text("museum.squiggle.kept.frame.loadingIpfs"))
    ).toHaveLength(2);
  });

  it("labels the switch by what it does, then by the state it set", () => {
    render(<KeptSources hash={HASH} initialArtBlocksOff={false} />);
    const before = screen.getByRole("button", {
      name: text("museum.squiggle.kept.switch"),
    });
    expect(before.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(before);
    const after = screen.getByRole("button", {
      name: text("museum.squiggle.kept.switchPressed"),
    });
    expect(after.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByText(text("museum.squiggle.kept.switchedOff"))
    ).toBeTruthy();
    expect(
      screen.queryByText(text("museum.squiggle.kept.frame.loadingArtBlocks"))
    ).toBeNull();
    expect(window.location.search).toBe("?artblocks=off");
  });

  it("gives the two checks one verb", () => {
    render(<KeptSources hash={HASH} initialArtBlocksOff />);
    for (const key of [
      "museum.squiggle.kept.ethereum.check",
      "museum.squiggle.kept.ipfs.check",
    ] as const) {
      const label = text(key);
      expect(label).toMatch(/^Check .* against Ethereum$/u);
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
  });
});

describe("Kept room record", () => {
  it("sets each SHA-256 digest as two halves of 32 characters", () => {
    const { container } = render(<KeptRecord />);
    for (const digest of [
      KEPT_SCRIPT.sha256,
      KEPT_P5.sha256,
      KEPT_PAGE.sha256,
    ]) {
      expect(digest).toHaveLength(64);
      const span = Array.from(container.querySelectorAll("span")).find(
        (element) => element.textContent === digest
      );
      expect(span).toBeDefined();
      expect(span?.className).not.toContain("tw-break-all");
      const parts = Array.from(span?.childNodes ?? []);
      expect(parts.map((node) => node.nodeName)).toEqual([
        "#text",
        "WBR",
        "#text",
      ]);
      expect(parts[0]?.textContent).toBe(digest.slice(0, 32));
      expect(parts[2]?.textContent).toBe(digest.slice(32));
    }
  });
});
