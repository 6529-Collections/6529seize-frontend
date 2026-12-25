import {
  roomCardHref,
  roomPicture,
  WALL_STEP,
  wallTokens,
} from "@/app/museum/network/series/_squiggle/hub/SquiggleHub";
import {
  SQUIGGLE_ROOMS,
  squiggleRoutes,
} from "@/lib/museum/squiggle/exhibition";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";

/** Ten thousand tokens, Normal unless `types` names another type. */
function factsWith(types: Readonly<Record<number, string>>): SquiggleFacts[] {
  return Array.from({ length: 10_000 }, (_, tokenId) => ({
    token: { tokenId },
    traits: { type: types[tokenId] ?? "Normal" },
  })) as unknown as SquiggleFacts[];
}

describe("the hub's wall", () => {
  it("hangs every 435th token from #0, with #6529 in the middle", () => {
    const tokens = wallTokens(10_000);
    expect(tokens).toHaveLength(24);
    expect(tokens.indexOf(MUSEUM_TOKEN)).toBe(11);
    const spaced = tokens.filter((id) => id !== MUSEUM_TOKEN);
    expect(spaced).toEqual(
      Array.from({ length: 23 }, (_, index) => index * WALL_STEP)
    );
    expect(spaced.at(-1)).toBe(9570);
  });
});

describe("the hub's room cards", () => {
  const facts = factsWith({ 5: "Slinky", 74: "Pipe", 20: "Bold" });
  const pictures = new Map(
    SQUIGGLE_ROOMS.map((room) => [room, roomPicture(room, facts)])
  );

  it("draws on each card a token its room shows", () => {
    expect(pictures.get("squiggles")?.id).toBe(1);
    expect(pictures.get("types")?.id).toBe(5);
    expect(pictures.get("script")?.id).toBe(2);
    expect(pictures.get("script")?.stages?.fixedGrey).toBe(150);
    expect(pictures.get("day-0")?.id).toBe(0);
    expect(pictures.get("snowfro")?.id).toBe(1981);
    expect(pictures.get("lore")?.id).toBe(9139);
    expect(pictures.get("numbers")?.id).toBe(74);
    expect(pictures.get("kept")?.id).toBe(MUSEUM_TOKEN);
    expect(pictures.get("acquisition")?.id).toBe(MUSEUM_TOKEN);
  });

  it("gives the first eight rooms eight different tokens", () => {
    const ids = SQUIGGLE_ROOMS.filter((room) => room !== "acquisition").map(
      (room) => pictures.get(room)?.id
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("draws every card on the script's white ground", () => {
    for (const picture of pictures.values()) {
      expect(picture).not.toHaveProperty("backgroundIndex");
    }
  });

  it("opens the Script room on the token its card draws", () => {
    expect(roomCardHref("script")).toBe(
      `${squiggleRoutes.room("script")}?token=2`
    );
    expect(roomCardHref("kept")).toBe(squiggleRoutes.room("kept"));
  });
});
