import {
  museumMetadata,
  museumTitle,
} from "@/components/museum/catalogue/metadata";

describe("museumTitle", () => {
  it("adds the Museum's name after the page's title", () => {
    expect(museumTitle("CENTURY #31, Casey Reas")).toBe(
      "CENTURY #31, Casey Reas · 6529 Network Museum"
    );
    expect(museumTitle("Collection")).toBe("Collection · 6529 Network Museum");
  });

  it("does not repeat the Museum's name on the home page", () => {
    expect(museumTitle("6529 Network Museum")).toBe("6529 Network Museum");
    expect(museumTitle("Home of the Museum", true)).toBe("Home of the Museum");
  });
});

describe("museumMetadata", () => {
  it("sets title, description, canonical address and a summary card", () => {
    const metadata = museumMetadata({
      title: "Artists",
      description: "Every artist whose work the 6529 Network Museum holds.",
      path: "/museum/network/artists",
    });
    expect(metadata.title).toBe("Artists · 6529 Network Museum");
    expect(String(metadata.description)).toContain(
      "Every artist whose work the 6529 Network Museum holds."
    );
    expect(String(metadata.alternates?.canonical)).toMatch(
      /\/museum\/network\/artists$/u
    );
    expect(metadata.openGraph?.title).toBe("Artists · 6529 Network Museum");
    expect(metadata.twitter).toMatchObject({ card: "summary" });
  });

  it("uses the page's image for a large social card", () => {
    const metadata = museumMetadata({
      title: "6529 Network Museum",
      description: "The Museum.",
      path: "/museum/network",
      imageUrl: "https://media.6529.io/ipfs/bafyexample",
      imageAlt: "Black-and-white photograph of a field",
      bareTitle: true,
    });
    expect(metadata.title).toBe("6529 Network Museum");
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(JSON.stringify(metadata.openGraph?.images)).toContain(
      "https://media.6529.io/ipfs/bafyexample"
    );
  });

  it("passes robots directives through", () => {
    const metadata = museumMetadata({
      title: "Search",
      description: "Search.",
      path: "/museum/network/search",
      robots: { index: false, follow: true },
    });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
