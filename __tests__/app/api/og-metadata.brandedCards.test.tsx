jest.mock("@/config/env", () => ({
  publicEnv: {
    BASE_ENDPOINT: "https://6529.test",
  },
}));

import {
  renderBrandedCollectionOgImage,
  renderBrandedNftOgImage,
} from "@/app/api/og-metadata/_lib/brandedCards";
import React from "react";

const collectImageSrcs = (node: React.ReactNode): string[] => {
  if (!React.isValidElement(node)) {
    return [];
  }

  if (typeof node.type === "function") {
    return collectImageSrcs(node.type(node.props));
  }

  const props = node.props as {
    readonly src?: string | undefined;
    readonly children?: React.ReactNode;
  };
  const current = typeof props.src === "string" ? [props.src] : [];
  const children = React.Children.toArray(props.children).flatMap((child) =>
    collectImageSrcs(child)
  );

  return [...current, ...children];
};

const collectTextNodes = (node: React.ReactNode): string[] => {
  if (typeof node === "string" || typeof node === "number") {
    return [`${node}`];
  }

  if (!React.isValidElement(node)) {
    return [];
  }

  if (typeof node.type === "function") {
    return collectTextNodes(node.type(node.props));
  }

  const props = node.props as {
    readonly children?: React.ReactNode;
  };

  return React.Children.toArray(props.children).flatMap((child) =>
    collectTextNodes(child)
  );
};

type ElementRecord = {
  readonly childCount: number;
  readonly props: {
    readonly children?: React.ReactNode;
    readonly style?: React.CSSProperties;
  };
};

const collectElementRecords = (node: React.ReactNode): ElementRecord[] => {
  if (!React.isValidElement(node)) {
    return [];
  }

  if (typeof node.type === "function") {
    return collectElementRecords(node.type(node.props));
  }

  const props = node.props as ElementRecord["props"];
  const current = {
    childCount: React.Children.count(props.children),
    props,
  };
  const children = React.Children.toArray(props.children).flatMap((child) =>
    collectElementRecords(child)
  );

  return [current, ...children];
};

const getStyleNumber = (
  style: React.CSSProperties,
  key: keyof React.CSSProperties
): number => {
  const value = style[key];
  if (typeof value !== "number") {
    throw new Error(`Expected numeric style ${key}.`);
  }
  return value;
};

describe("branded OG card renderers", () => {
  it("fetches card art on a gateway from the media resolver", () => {
    const txId = "OI6-rpJ2C3Ab4HiZRWt5A1SumhjnYigmSPBPX0ICBj8";
    const element = renderBrandedNftOgImage({
      collection: "The Memes",
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "6529",
      imageUrl: `https://arweave.net/${txId}?ext=png`,
      origin: "http://localhost:3001",
      title: "Gateway art",
    });

    expect(collectImageSrcs(element)).toContain(
      `http://localhost:3001/api/og-metadata/image?url=${encodeURIComponent(
        `https://media.6529.io/arweave/${txId}`
      )}&w=538`
    );
  });

  it("renders NFT card art through the OG image proxy", () => {
    const element = renderBrandedNftOgImage({
      artist: "6529er",
      badge: "The Memes",
      collection: "The Memes",
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "6529",
      imageUrl: "https://cdn.test/meme.png",
      origin: "http://localhost:3001",
      subtitle: "Card 6529 from The Memes collection",
      title: "Seize the Memes of Production",
    });

    expect(collectImageSrcs(element)).toEqual(
      expect.arrayContaining([
        "http://localhost:3001/api/og-metadata/image?url=https%3A%2F%2Fcdn.test%2Fmeme.png&w=538",
        "https://6529.test/6529.svg",
      ])
    );
    expect(collectTextNodes(element)).toEqual(
      expect.arrayContaining([
        "The Memes · #6,529",
        "Seize the Memes",
        "of Production",
        "6529er",
      ])
    );
  });

  it("renders collection card local images directly from the public base URL", () => {
    const element = renderBrandedCollectionOgImage({
      badge: "6529 Collections",
      imageUrl: "/memes-preview.png",
      slug: "the-memes",
      subtitle: "The Memes by 6529",
      title: "The Memes",
    });

    expect(collectImageSrcs(element)).toEqual(
      expect.arrayContaining([
        "https://6529.test/memes-preview.png",
        "https://6529.test/6529.svg",
      ])
    );
    expect(collectTextNodes(element)).toEqual(
      expect.arrayContaining([
        "6529 Collections",
        "The Memes",
        "The Memes by 6529",
        "the-memes",
      ])
    );
  });

  it("proxies protocol-relative public HTTPS card art URLs", () => {
    const element = renderBrandedNftOgImage({
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "6529",
      imageUrl: "//cdn.test/meme.png",
      origin: "http://localhost:3001",
      title: "Protocol-relative art",
    });

    expect(collectImageSrcs(element)).toEqual(
      expect.arrayContaining([
        "http://localhost:3001/api/og-metadata/image?url=https%3A%2F%2Fcdn.test%2Fmeme.png&w=538",
      ])
    );
  });

  it("renders the placeholder for non-HTTPS external card art URLs", () => {
    const element = renderBrandedNftOgImage({
      collection: "The Memes",
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "6529",
      imageUrl: "http://cdn.test/meme.png",
      origin: "http://localhost:3001",
      title: "HTTP art",
    });

    expect(collectImageSrcs(element)).not.toEqual(
      expect.arrayContaining([
        "http://localhost:3001/api/og-metadata/image?url=http%3A%2F%2Fcdn.test%2Fmeme.png&w=538",
      ])
    );
    expect(collectTextNodes(element)).toEqual(
      expect.arrayContaining(["6529", "The Memes · #6,529"])
    );
  });

  it("renders the placeholder for disallowed external card art hosts", () => {
    const element = renderBrandedNftOgImage({
      collection: "The Memes",
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "6529",
      imageUrl: "//localhost/secret.png",
      origin: "http://localhost:3001",
      title: "Localhost art",
    });

    expect(collectImageSrcs(element)).not.toEqual(
      expect.arrayContaining([
        "http://localhost:3001/api/og-metadata/image?url=https%3A%2F%2Flocalhost%2Fsecret.png&w=538",
      ])
    );
    expect(collectTextNodes(element)).toEqual(
      expect.arrayContaining(["6529", "The Memes · #6,529"])
    );
  });

  it("renders the placeholder for local paths that resolve off origin", () => {
    const element = renderBrandedCollectionOgImage({
      imageUrl: "/\\evil.test/meme.png",
      slug: "the-memes",
      title: "The Memes",
    });

    expect(collectImageSrcs(element)).not.toContain(
      "https://evil.test/meme.png"
    );
    expect(collectTextNodes(element)).toEqual(
      expect.arrayContaining(["6529", "The Memes"])
    );
  });

  it("does not treat bare relative card art URLs as local assets", () => {
    const element = renderBrandedCollectionOgImage({
      imageUrl: "memes-preview.png",
      slug: "the-memes",
      title: "The Memes",
    });

    expect(collectImageSrcs(element)).not.toContain(
      "https://6529.test/memes-preview.png"
    );
  });

  it("keeps non-decimal NFT ids unformatted", () => {
    const element = renderBrandedNftOgImage({
      contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
      id: "a5",
      title: "Non-decimal id",
    });

    expect(collectTextNodes(element)).toEqual(expect.arrayContaining(["#a5"]));
  });

  it("uses displayId for the visible NFT id label", () => {
    const element = renderBrandedNftOgImage({
      collection: "Pebbles",
      contract: "0x45882f9bc325e14fbb298a1df930c43a874b83ae",
      displayId: "42",
      id: "10000000042",
      title: "Pebbles #42",
    });
    const textNodes = collectTextNodes(element);

    expect(textNodes).toContain("Pebbles #42");
    expect(textNodes).not.toContain("#42");
    expect(textNodes).not.toContain("#10,000,000,042");
  });

  it("keeps long artwork titles and artist credits within the story safe area", () => {
    const element = renderBrandedNftOgImage({
      artist: "A Very Long Artist Name",
      badge: "Long Text",
      collection: "The Memes",
      contract: "0xabc",
      format: "story",
      id: "999",
      imageUrl: "/memes-preview.png",
      subtitle:
        "This subtitle is also intentionally long so QA can verify the generated image still returns successfully with wrapped text",
      title:
        "This is a very long NFT title that should wrap cleanly inside the branded social card without escaping its content column or causing the image route to fail",
    });
    const records = collectElementRecords(element);
    const metadataRecord = records.find(({ props }) => {
      const style = props.style;
      return style?.position === "absolute" && style.flexDirection === "column";
    });
    expect(metadataRecord).toBeDefined();
    if (!metadataRecord?.props.style) {
      throw new Error("Expected artwork attribution.");
    }
    const metadataTop = getStyleNumber(metadataRecord.props.style, "top");
    const lineBlocks = records.filter(
      ({ props }) =>
        props.style?.flexDirection === "column" &&
        typeof props.style.fontSize === "number"
    );
    const textHeight = lineBlocks.reduce((sum, { props, childCount }) => {
      const style = props.style!;
      return (
        sum +
        childCount *
          getStyleNumber(style, "fontSize") *
          getStyleNumber(style, "lineHeight")
      );
    }, 0);
    const gaps =
      (lineBlocks.length - 1) *
      getStyleNumber(metadataRecord.props.style, "gap");
    expect(metadataTop).toBeGreaterThan(250);
    expect(metadataTop + textHeight + gaps).toBeLessThan(1920 - 300);
    expect(collectTextNodes(element).join(" ")).not.toContain("This subtitle");
    expect(collectTextNodes(element).join(" ")).not.toContain("0xabc");
  });

  it.each(["square", "portrait", "story"] as const)(
    "keeps artwork uncropped in %s exports",
    (format) => {
      const element = renderBrandedNftOgImage({
        format,
        contract: "0xabc",
        id: "1",
        title: "Artwork",
        imageUrl: "/memes-preview.png",
      });
      const images = collectElementRecords(element).filter(
        ({ props }) => props.style?.objectFit !== undefined
      );
      expect(images.length).toBeGreaterThan(0);
      expect(
        images.every(({ props }) => props.style?.objectFit === "contain")
      ).toBe(true);
      const artFrame = collectElementRecords(element).find(
        ({ props }) =>
          props.style?.position === "absolute" &&
          props.style.justifyContent === "center"
      );
      expect(artFrame?.props.style?.overflow).not.toBe("hidden");
      expect(artFrame?.props.style?.borderRadius).toBeUndefined();
    }
  );
});
