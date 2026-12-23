import { renderToStaticMarkup } from "react-dom/server";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueSeries,
  CatalogueWork,
  RecordProof,
} from "@/lib/museum/catalogue/types";
import { maxPainCatalogueAnimation } from "@/__tests__/fixtures/museum-animation/maxPain";
import { SQUIGGLE_HOW_TO } from "@/__tests__/fixtures/museum-live-view";

jest.mock("next/server", () => ({
  connection: jest.fn(async () => undefined),
}));
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

// Imported after the mocks so the pages read the fake catalogue.
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import MuseumCollectionPage from "@/app/museum/network/collection/page";
import MuseumWorkPage, {
  generateMetadata as workMetadata,
} from "@/app/museum/network/works/[workId]/page";
import MuseumSeriesPage from "@/app/museum/network/series/[slug]/page";

const proof = (id: string): RecordProof =>
  ({
    subjectId: `0x${id.padStart(64, "0")}`,
    recordType: "PRV_ENTITY",
    kind: null,
    versionCount: 1,
    version: 1,
    sequence: 1,
    releaseId: 2,
    digest: null,
    cid: null,
    transactionHash: null,
    blockNumber: null,
  }) as RecordProof;

const reasLink = {
  label: "Casey Reas",
  href: "/museum/network/artists/casey-reas",
};
const centuryLink = {
  label: "CENTURY",
  href: "/museum/network/series/century",
};
const giftLink = {
  label: "The System in Seven States",
  href: "/museum/network/acquisitions/the-system-in-seven-states",
};

const century31 = {
  id: "6529NM-W-0001",
  href: "/museum/network/works/6529NM-W-0001",
  title: "CENTURY #31",
  artists: [reasLink],
  date: "2021",
  dateNote: null,
  titleNote: null,
  medium: "On-chain generative software",
  edition: { size: 1000, number: 31 },
  objectNumber: "6529NM.2026.001.01",
  creditLine: "Gift of punk6529, 2026",
  copyright: "© Casey Reas",
  status: "inCollection",
  acquisition: giftLink,
  series: [centuryLink],
  decision: null,
  path: "gift",
  pathFact: {
    path: "gift",
    networkDecision: "advanceApproval",
    voters: null,
    contributors: null,
  },
  image: null,
  liveView: "https://generator.artblocks.io/1/0xa7d8/100000031",
  token: {
    caip19: "eip155:1/erc721:0xa7d8/100000031",
    href: "https://etherscan.io/nft/0xa7d8/100000031",
  },
  label: null,
  extendedEntry: {
    title: "CENTURY #31",
    markdown:
      "# Casey Reas, CENTURY #31, 2021\n\nA field of lines.[^1]\n\n[^1]: Seen on the generator.\n\n## Revision history\n\n- v1",
    kind: "catalogue_entry",
    published: null,
    proof: proof("e"),
  },
  technicalNotes: [],
  rights: { status: "licensed", licence: "CC BY-NC 4.0" },
  records: [
    {
      label: "Condition report",
      date: "2026-08-02",
      proof: proof("c"),
      text: {
        title: "Condition review",
        markdown: "# Condition review\n\nStable.",
        kind: null,
        published: null,
        proof: proof("d"),
      },
    },
  ],
  proof: proof("1"),
} as unknown as CatalogueWork;

const keyWork = {
  ...century31,
  id: "6529NM-W-0008",
  href: "/museum/network/works/6529NM-W-0008",
  title: "Take the Key!",
  artists: [{ label: "GulYildiz", href: "/museum/network/artists/gulyildiz" }],
  date: null,
  medium: "Photograph",
  edition: null,
  objectNumber: null,
  creditLine: null,
  copyright: null,
  status: "coming",
  acquisition: {
    label: "Keys and Gates",
    href: "/museum/network/acquisitions/keys-and-gates",
  },
  series: [],
  pathFact: null,
  liveView: null,
  token: null,
  extendedEntry: null,
  rights: null,
  records: [],
} as unknown as CatalogueWork;

/** Release 2's open-call pick: no status, so not in the Collection. */
const selection = {
  ...keyWork,
  id: "6529NM-W-0009",
  href: "/museum/network/works/6529NM-W-0009",
  title: "Gate of Dusk",
  status: null,
  copyright: "© Example Artist 2025",
} as unknown as CatalogueWork;

const stillImage = {
  key: "molnar",
  altText: "Grid of nested squares in red lines on white",
  derivatives: [
    {
      cid: "bafkmolnar",
      width: 1280,
      height: 1280,
      byteSize: 10,
      sha256: "00",
    },
  ],
  aspectRatio: 1,
};

/** A generative work with a still and its generator. */
const molnar = {
  ...century31,
  id: "6529NM-W-0029",
  href: "/museum/network/works/6529NM-W-0029",
  title: "Themes and Variations #210",
  image: stillImage,
  liveView: "https://generator.artblocks.io/1/0xa7d8/210",
  copyright: null,
  rights: null,
  platformProject: {
    platform: "Art Blocks",
    contract: "eip155:1:0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d",
    address: "0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d",
    chainId: 1,
    contractName: "Sothebys Gen Art",
    projectId: 0,
    category: "Engine",
    ab500: false,
    heritageSeries: null,
  },
} as unknown as CatalogueWork;

/** Release 3's shape: the token's source is its generator page, played as HTML. */
const molnarPlayed = {
  ...molnar,
  id: "6529NM-W-0129",
  href: "/museum/network/works/6529NM-W-0129",
  liveView: null,
  playable: {
    kind: "html",
    src: "https://generator.artblocks.io/1/0xa7d8/210",
    mediaType: "text/html",
  },
} as unknown as CatalogueWork;

const video = {
  ...keyWork,
  id: "6529NM-W-0119",
  href: "/museum/network/works/6529NM-W-0119",
  title: "Assembly #19",
  status: "inCollection",
  image: stillImage,
  playable: {
    kind: "video",
    src: "https://arweave.net/tx19/work.mp4",
    mediaType: "video/mp4",
  },
} as unknown as CatalogueWork;

const book = {
  ...video,
  id: "6529NM-W-0204",
  href: "/museum/network/works/6529NM-W-0204",
  title: "Assembly #104",
  playable: {
    kind: "html",
    src: "https://ipfs.io/ipfs/bafybook/index.html",
    mediaType: "text/html",
  },
} as unknown as CatalogueWork;

/** An HTML work whose recorded Pinata address no longer serves it. */
const pinataBook = {
  ...book,
  id: "6529NM-W-0205",
  href: "/museum/network/works/6529NM-W-0205",
  title: "The Endings 431",
  playable: {
    kind: "html",
    src: "https://theendings.mypinata.cloud/ipfs/bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/index.html",
    mediaType: "text/html",
  },
} as unknown as CatalogueWork;

/** XCOPY's MAX PAIN: the still of a flashing animation, before and after its flash review. */
const maxPain = {
  ...keyWork,
  id: "6529NM-W-0036",
  href: "/museum/network/works/6529NM-W-0036",
  title: "MAX PAIN #4188/7394",
  status: "coming",
  image: stillImage,
  playable: null,
  animation: maxPainCatalogueAnimation("provisional_pending_flash_review"),
} as unknown as CatalogueWork;
const maxPainConfirmed = {
  ...maxPain,
  id: "6529NM-W-9036",
  href: "/museum/network/works/6529NM-W-9036",
  animation: maxPainCatalogueAnimation("confirmed_by_flash_review"),
} as unknown as CatalogueWork;
/** A live work whose still is also an animation's first frame. */
const liveAndAnimated = {
  ...maxPainConfirmed,
  id: "6529NM-W-9037",
  href: "/museum/network/works/6529NM-W-9037",
  liveView: "https://generator.artblocks.io/1/0xa7d8/100000037",
} as unknown as CatalogueWork;

/** A live generator whose manifest says how to use it, with its still. */
const squiggle = {
  ...century31,
  id: "6529NM-W-0060",
  href: "/museum/network/works/6529NM-W-0060",
  title: "Chromie Squiggle #6529",
  image: stillImage,
  liveInstructions: SQUIGGLE_HOW_TO,
} as unknown as CatalogueWork;

/** An In Copyright gift whose rights record names the holder in its terms. */
const bourdin = {
  ...video,
  id: "6529NM-W-0196",
  href: "/museum/network/works/6529NM-W-0196",
  title: "Ad Campaign, 1975",
  date: "1975",
  playable: null,
  copyright: null,
  token: {
    caip19: "eip155:1/erc721:0xd0b67acc0e5918192b158c1647dad5782e6f4fb5/46",
    href: "https://etherscan.io/nft/0xd0b67acc0e5918192b158c1647dad5782e6f4fb5/46",
  },
  rights: {
    status: "in_copyright",
    licence: "In Copyright",
    terms: "Copyright stays with The Guy Bourdin Estate.",
  },
  titleNote: {
    text: "The title is the token's name.",
    sources: [
      { label: "Token metadata", href: "https://arweave.net/token-metadata" },
    ],
  },
  dateNote: {
    text: "The gallery's list dates the photograph 1975; a museum dates its print 1978.",
    sources: [
      { label: "Token metadata", href: "https://arweave.net/token-metadata" },
      { label: "Object entry", href: null },
    ],
  },
  records: [
    {
      label: "Rights statement",
      kind: "rights",
      date: "2026-11-29",
      proof: proof("r"),
      text: null,
    },
  ],
} as unknown as CatalogueWork;

const allWorks = [
  century31,
  keyWork,
  selection,
  molnar,
  molnarPlayed,
  video,
  book,
  pinataBook,
];

const reas = {
  slug: "casey-reas",
  href: reasLink.href,
  name: "Casey Reas",
  isOrganization: false,
  nationalityAndDates: "American, born 1972",
} as unknown as CatalogueArtist;

const century = {
  slug: "century",
  href: centuryLink.href,
  title: "CENTURY",
  artists: [reasLink],
  essay: {
    title: "CENTURY",
    markdown: [
      "# CENTURY",
      "The series.",
      "## Origins",
      "A.",
      "## Method",
      "B.",
      "## Editions",
      "C.",
      "## Reception",
      "D.",
    ].join("\n\n"),
    kind: "essay",
    published: null,
    proof: proof("6"),
  },
  works: [century31],
  platformProject: {
    platform: "Art Blocks",
    contract: "eip155:1:0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270",
    address: "0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270",
    chainId: 1,
    contractName: "Art Blocks",
    projectId: 100,
    category: "Curated",
    ab500: true,
    heritageSeries: "Curated Series 3",
  },
  proof: proof("5"),
} as unknown as CatalogueSeries;

/** The acquisition of CENTURY #31, whose records keep its story. */
const gift = {
  ...giftLink,
  title: giftLink.label,
  stories: [
    {
      title: "A made-up story",
      markdown: "# A made-up story\n\nThe works came as a gift.",
      kind: null,
      published: null,
      proof: proof("s"),
    },
  ],
} as unknown as CatalogueAcquisition;

/** Keys and Gates keeps no story. */
const keys = {
  ...keyWork.acquisition,
  title: "Keys and Gates",
  stories: [],
} as unknown as CatalogueAcquisition;

const catalogue = {
  source: {
    source: "fixture",
    chainId: 11155111,
    registryAddress: null,
    blockNumber: null,
    blockTimestamp: null,
    records: 2,
    verified: 2,
    releases: 1,
    openReleases: [],
    loadedAt: "2026-11-29T00:00:00Z",
    custodyAccount: null,
  },
  works: allWorks,
  artists: [reas],
  series: [century],
  acquisitions: [gift, keys],
  // The Bourdin work has a page but stays out of the Collection's counts.
  workById: (id: string) =>
    [
      ...allWorks,
      bourdin,
      maxPain,
      maxPainConfirmed,
      liveAndAnimated,
      squiggle,
    ].find((item) => item.id === id) ?? null,
  standardsFor: () => null,
  artistBySlug: (slug: string) => (slug === "casey-reas" ? reas : null),
  organizationBySlug: () => null,
  seriesBySlug: (slug: string) => (slug === "century" ? century : null),
} as unknown as Catalogue;

beforeEach(() => {
  jest.mocked(getCatalogue).mockResolvedValue({ status: "ready", catalogue });
});

describe("Work page", () => {
  it("shows the work's tombstone, texts, links and record", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(html).toContain("CENTURY #31</h1>, 2021");
    expect(html).toContain(
      '>Casey Reas</a> (<span lang="en-US">American, born 1972</span>)'
    );
    expect(html).toContain("Edition of 1,000; this work is number 31");
    expect(html).toContain("Object number 6529NM.2026.001.01");
    expect(html).toContain("© Casey Reas");
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).toContain("Generator page");
    expect(html).toContain("About the work");
    expect(html).toContain("A field of lines.");
    // The record's own "Revision history" heading becomes the closed
    // section's label, shown once.
    expect(html.match(/Revision history/gu)).toHaveLength(1);
    expect(html).toContain(">Revision history</summary>");
    expect(html).not.toContain(">Label<");
    expect(html).toContain("Licensed under CC BY-NC 4.0");
    expect(html).toContain('href="/museum/network/collection"');
    expect(html).toContain("Condition review, 2 August 2026");
    expect(html).toContain('"@type":"VisualArtwork"');
  });

  it("links the story of how the work came, beside its acquisition", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    const acquisition = html.indexOf(
      'href="/museum/network/acquisitions/the-system-in-seven-states"'
    );
    const story = html.indexOf(
      'href="/museum/network/acquisitions/the-system-in-seven-states#how-it-came"'
    );
    expect(acquisition).toBeGreaterThan(-1);
    expect(story).toBeGreaterThan(acquisition);
    expect(html).toMatch(/#how-it-came"[^>]*>How it came to the Museum<\/a>/u);
    // The story's own title is not shown on the work page.
    expect(html).not.toContain("A made-up story");
    // An acquisition that keeps no story gets no such link.
    const keysHtml = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0008" }),
      })
    );
    expect(keysHtml).toContain(
      'href="/museum/network/acquisitions/keys-and-gates"'
    );
    expect(keysHtml).not.toContain("#how-it-came");
    expect(keysHtml).not.toContain("How it came to the Museum");
  });

  it("labels a flashing animation's still and offers Play only once its size limit is confirmed", async () => {
    const held = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0036" }),
      })
    );
    expect(held).toContain("Still from the animation, frame 1 of 8");
    expect(held).not.toContain("Play flashing animation");
    expect(held).not.toContain("Flashing imagery");
    const confirmed = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-9036" }),
      })
    );
    expect(confirmed).toContain("Still from the animation, frame 1 of 8");
    expect(confirmed).toContain("Play flashing animation");
    expect(confirmed).toContain("Flashing imagery.");
    // No element in the markup loads the animated file before Play.
    expect(confirmed).not.toContain(
      "QmTcTzTPgCyvF933oeFvB4GkPgaXtF6dKuQgvg32qqLYGF"
    );
  });

  it("keeps a live work's live view first when its still is also an animation's frame", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-9037" }),
      })
    );
    expect(html).toContain("<iframe");
    expect(html).toContain("Still from the generator");
    expect(html).not.toContain("Play flashing animation");
  });

  it("tells the visitor how to use a live work when its record says, between the work and its still", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0060" }),
      })
    );
    const frame = html.indexOf("<iframe");
    const line = html.indexOf(SQUIGGLE_HOW_TO);
    const still = html.indexOf("Still from the generator");
    expect(frame).toBeGreaterThan(-1);
    expect(line).toBeGreaterThan(frame);
    expect(still).toBeGreaterThan(line);
    // A live work whose record gives no line has none.
    const plain = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(/<iframe[^>]*>/u.exec(plain)?.[0]).not.toContain("aria-describedby");
  });

  it("leaves out what the records do not give", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0008" }),
      })
    );
    expect(html).toContain("Take the Key!</h1>");
    expect(html).not.toContain("About the work");
    expect(html).not.toContain("Object number");
    expect(html).not.toContain("Live view");
    expect(html).not.toContain("Rights");
    // No image and nothing running: the page says so in the image's place.
    expect(html).toContain("No image of this work is available yet.");
  });

  it("names the rights holder and writes the token in words", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0196" }),
      })
    );
    // The title ends in its year, so the year is not repeated after it.
    expect(html).toContain("Ad Campaign, 1975</h1></div>");
    expect(html).toContain("In Copyright");
    expect(html).toMatch(
      /<span lang="en-US"[^>]*>Copyright stays with The Guy Bourdin Estate\.<\/span>/u
    );
    expect(html).toContain("ERC-721 token 46, contract 0xd0b6…4fb5");
    // The full ID only on request, inside a closed disclosure.
    expect(html).toMatch(
      /<details[^>]*><summary[^>]*>Full token ID<\/summary>/u
    );
    expect(html).toContain("Rights record, 29 November 2026");
    expect(html).not.toContain(">Rights statement");
  });

  it("says where a work's date comes from, with the sources its record cites", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0196" }),
      })
    );
    expect(html).toContain(
      'About the date: <span lang="en-US">The gallery&#x27;s list dates the photograph 1975; a museum dates its print 1978.</span> Sources: '
    );
    // A source with an https address is linked; one without is named.
    expect(html).toMatch(
      /<a href="https:\/\/arweave\.net\/token-metadata" rel="noreferrer"[^>]*>Token metadata<\/a>; Object entry\./u
    );
    // The title's source, one source, then the date's.
    expect(html).toContain(
      'About the title: <span lang="en-US">The title is the token&#x27;s name.</span> Source: '
    );
    expect(html.indexOf("About the title")).toBeLessThan(
      html.indexOf("About the date")
    );
    // The note sits with the object data, above the Record.
    expect(html.indexOf("About the date")).toBeLessThan(
      html.indexOf("Rights record")
    );
    // A work whose record gives no account shows none.
    const plain = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(plain).not.toContain("About the date");
    expect(plain).not.toContain("About the title");
  });

  it("puts a work that is not in the Collection under its acquisition", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0009" }),
      })
    );
    expect(html).toContain('href="/museum/network/acquisitions"');
    expect(html).toContain(
      'href="/museum/network/acquisitions/keys-and-gates"'
    );
    expect(html).not.toContain('href="/museum/network/collection"');
    // A copyright line alone still gives a Rights row.
    expect(html).toContain(">Rights<");
    expect(html).toContain("© Example Artist 2025");
  });

  it("gives the work's platform project in the Record, after the token", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0029" }),
      })
    );
    expect(html).toContain(">Project</dt>");
    expect(html).toContain(
      // On screen a short contract name, each detail and the mark stay whole,
      // through no-break spaces.
      "Art Blocks project 0 on the contract “Sothebys\u00a0Gen\u00a0Art” ("
    );
    // The address is short on screen, in full on hover and for screen readers.
    expect(html).toContain(
      '<span aria-hidden="true" title="0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d">0xe034…aa5d</span>'
    );
    expect(html).toMatch(
      /<span class="tw-sr-only"> (?:<!-- -->)?0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d<\/span>\) ·\u00a0Engine/u
    );
    expect(html).not.toMatch(/Art[ \u00a0]Blocks[ \u00a0]500/u);
    expect(html).not.toContain("etherscan.io/address");
    expect(html.indexOf(">Token</dt>")).toBeLessThan(
      html.indexOf(">Project</dt>")
    );
    expect(html.indexOf(">Project</dt>")).toBeGreaterThan(
      html.indexOf(">Record</h2>")
    );
  });

  it("gives no project row when the record names no project", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(html).not.toContain(">Project</dt>");
    expect(html).not.toContain("Art Blocks project");
  });

  it("runs a generator first and shows its still below, labelled", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0029" }),
      })
    );
    const frame = html.indexOf("<iframe");
    const still = html.indexOf("Still from the generator");
    expect(frame).toBeGreaterThan(-1);
    expect(still).toBeGreaterThan(frame);
    expect(html).toContain("Generator page");
    expect(html).toContain("Full screen");
    expect(html).not.toContain("Live view");
  });

  it("runs a generator page the token plays and shows its still below", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0129" }),
      })
    );
    const frame = html.indexOf("<iframe");
    expect(frame).toBeGreaterThan(-1);
    expect(html.indexOf("Still from the generator")).toBeGreaterThan(frame);
    // It runs as a generator, so its link names the generator page.
    expect(html).toContain("Generator page");
    expect(html).not.toContain("Full page");
  });

  it("plays a video muted with its controls, and frames an HTML work", async () => {
    const videoHtml = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0119" }),
      })
    );
    expect(videoHtml).toMatch(
      /<video[^>]*controls=""[^>]*muted=""[^>]*playsinline/iu
    );
    expect(videoHtml).toContain('preload="metadata"');
    expect(videoHtml).toContain('src="https://arweave.net/tx19/work.mp4"');
    const bookHtml = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0204" }),
      })
    );
    expect(bookHtml).toContain(
      'src="https://ipfs.io/ipfs/bafybook/index.html"'
    );
    expect(bookHtml).toContain('sandbox="allow-scripts"');
    expect(bookHtml).toContain("Full page");
    expect(bookHtml).not.toContain("Generator page");
    // A book is a document, not a generator: no "still from the generator".
    expect(bookHtml).not.toContain("Still from the generator");
    const retainedHtml = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0205" }),
      })
    );
    // Read in the browser from a working gateway, never framed from Pinata.
    expect(retainedHtml).not.toContain("mypinata.cloud");
    expect(retainedHtml).toContain(
      "The book loads from the Museum&#x27;s own copies of its files."
    );
  });

  it("says in the Record block that a video or HTML work plays without the still-image check", async () => {
    const page = async (workId: string) =>
      renderToStaticMarkup(
        await MuseumWorkPage({ params: Promise.resolve({ workId }) })
      );
    const check =
      "The browser checks each still image against its record before showing it.";
    const videoHtml = await page("6529NM-W-0119");
    expect(videoHtml).toContain(`${check} The video plays without that check.`);
    for (const workId of ["6529NM-W-0204", "6529NM-W-0205", "6529NM-W-0029"]) {
      expect(await page(workId)).toContain(
        `${check} This work runs without that check.`
      );
    }
    // A still alone is checked, so its page has no such line.
    expect(await page("6529NM-W-0196")).not.toContain(check);
    // The line sits in the Record block, after the page's own media.
    expect(videoHtml.indexOf(check)).toBeGreaterThan(
      videoHtml.indexOf('id="record"')
    );
  });

  it("answers an unknown work with not found, and titles a known one", async () => {
    await expect(
      MuseumWorkPage({ params: Promise.resolve({ workId: "nope" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    const metadata = await workMetadata({
      params: Promise.resolve({ workId: "6529NM-W-0001" }),
    });
    expect(String(metadata.title)).toContain("CENTURY #31, Casey Reas");
  });

  it("offers a retry when the registry cannot be read", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(html).toContain("Try again");
  });
});

describe("Collection and Series pages", () => {
  it("lists every work with its count and the filters the works support", async () => {
    const html = renderToStaticMarkup(
      await MuseumCollectionPage({ searchParams: Promise.resolve({}) })
    );
    expect(html).toContain(">Collection</h1>");
    // The open-call pick with no status is not a holding.
    expect(html).toContain("7 works");
    expect(html).not.toContain("Gate of Dusk");
    expect(html).toContain("<summary");
    expect(html).toContain(">Filter</summary>");
    expect(html).toContain("All artists");
    expect(html).toContain("Only works coming to the Collection");
    expect(html).not.toContain("All series");
  });

  it("filters by the address", async () => {
    const html = renderToStaticMarkup(
      await MuseumCollectionPage({
        searchParams: Promise.resolve({ coming: "1" }),
      })
    );
    expect(html).toContain("1 of 7 works");
    expect(html).toContain("Filter (1)");
    expect(html).toContain("Take the Key!");
    expect(html).not.toContain("CENTURY #31");
  });

  it("shows a series with its works and record", async () => {
    const html = renderToStaticMarkup(
      await MuseumSeriesPage({ params: Promise.resolve({ slug: "century" }) })
    );
    expect(html).toContain(">CENTURY</h1>");
    // A series names its works by status card by card, so its heading
    // claims no Collection membership for works that may be coming.
    expect(html).toContain('id="works"');
    expect(html).toContain(">Works</h2>");
    expect(html).toContain("In the Collection");
    expect(html).toContain('"@type":"Collection"');
    // Works first, then the essay with its contents.
    expect(html.indexOf(">Works</h2>")).toBeLessThan(
      html.indexOf("About the series")
    );
    expect(html).toContain('href="#essay-method"');
  });

  it("gives the series' platform project under its artists", async () => {
    const html = renderToStaticMarkup(
      await MuseumSeriesPage({ params: Promise.resolve({ slug: "century" }) })
    );
    expect(html).toContain(
      "Art Blocks project 100 on the contract “Art\u00a0Blocks” ("
    );
    expect(html).toContain(
      'title="0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270">0xa7d8…d270</span>'
    );
    expect(html).toMatch(
      /0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270<\/span>\) ·\u00a0Curated\u00a0Series\u00a03 ·\u00a0Art\u00a0Blocks\u00a0500/u
    );
    const line = html.indexOf("Art Blocks project 100");
    expect(line).toBeGreaterThan(html.indexOf(">Casey Reas</a>"));
    expect(line).toBeLessThan(html.indexOf("</header>"));
    expect(line).toBeLessThan(html.indexOf(">Works</h2>"));
    // The series page has no Project row in its Record.
    expect(html).not.toContain(">Project</dt>");
  });

  it("shows no project line for a series whose record names none", async () => {
    jest.mocked(getCatalogue).mockResolvedValue({
      status: "ready",
      catalogue: {
        ...catalogue,
        seriesBySlug: (slug: string) =>
          slug === "century" ? { ...century, platformProject: null } : null,
      } as unknown as Catalogue,
    });
    const html = renderToStaticMarkup(
      await MuseumSeriesPage({ params: Promise.resolve({ slug: "century" }) })
    );
    expect(html).toContain(">CENTURY</h1>");
    expect(html).not.toContain("Art Blocks project");
  });

  it("starts a card's generator only in the browser, once the card is in view", async () => {
    const html = renderToStaticMarkup(
      await MuseumCollectionPage({ searchParams: Promise.resolve({}) })
    );
    // The frame mounts when the card scrolls near (LiveThumbnail's tests),
    // under reduced motion too; the server sends the empty square only.
    expect(html).not.toContain(
      'src="https://generator.artblocks.io/1/0xa7d8/100000031"'
    );
    expect(html).not.toContain("Shown running on the work&#x27;s page");
  });
});
