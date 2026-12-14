/**
 * @jest-environment node
 */
import { recordBytes } from "@/lib/stream/content";

const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes)) as { artists: string[] };

describe("recordBytes", () => {
  it("names the lead, then every collaborator by address", () => {
    const record = recordBytes({
      name: "Lantern Pair",
      description: "",
      artist: "Stream QA Artist",
      collaborators: ["0x625a35f75aB095D331b189B0DF59C46717fA1EA2"],
      year: 2026,
    });
    expect(decode(record).artists).toEqual(["Stream QA Artist", "0x625a35f75aB095D331b189B0DF59C46717fA1EA2"]);
  });

  it("names only the artist for a work by one artist", () => {
    expect(decode(recordBytes({ name: "Pond Light", description: "", artist: "0x1e60...42B5", year: 2026 })).artists).toEqual(["0x1e60...42B5"]);
  });
});
