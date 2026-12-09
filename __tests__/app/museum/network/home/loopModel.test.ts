import {
  ballotOf,
  chosenOf,
  donorFromCredit,
  fundersFromCredit,
  loopStories,
  loopWays,
  openingStory,
  recordExcerpt,
  storyOf,
  tokenParts,
} from "@/app/museum/network/_home/loopModel";
import { decisionsByHref } from "@/app/museum/network/_home/homeModel";
import type {
  AcquisitionPath,
  Catalogue,
  CatalogueAcquisition,
  CatalogueDecision,
  CatalogueTally,
  CatalogueVote,
  CatalogueWork,
  PathStep,
} from "@/lib/museum/catalogue/types";
import { heroImage } from "./fixture";

const CONTRACT = "0x4866b2e8b8f0e1e6f5bbde8a6b9e6c3b1c0db0ca";
const SAFE = "0xBecfa2ba5A782d11E1a0E821E8f2e30B6684178C";

function loopWork(
  id: string,
  options: {
    readonly status?: CatalogueWork["status"];
    readonly token?: boolean;
    readonly image?: boolean;
  } = {}
): CatalogueWork {
  return {
    id,
    href: `/museum/network/works/${id}`,
    title: `Title ${id}`,
    artists: [
      { label: "Gregory Crewdson", href: "/museum/network/artists/gc" },
    ],
    date: "2002",
    dateNote: null,
    status: options.status === undefined ? "inCollection" : options.status,
    creditLine: "Gift of punk6529, 2026",
    image: options.image === false ? null : heroImage(id),
    token:
      options.token === false
        ? null
        : {
            caip19: `eip155:1/erc721:${CONTRACT}/56`,
            href: `https://etherscan.io/nft/${CONTRACT}/56`,
          },
    proof: {
      subjectId: `0x${"e5".repeat(32)}`,
      recordType: "PRV_ENTITY",
      kind: "work",
      versionCount: 3,
      sequence: 40,
      releaseId: 3,
      digest: `0x${"af".repeat(32)}`,
      cid: "bafkreirecord",
      transactionHash: `0x${"12".repeat(32)}`,
      blockNumber: 12_280_800,
    },
    subject: {
      canonicalizationLiteral: "RFC8785-JCS",
      version: {
        version: 3,
        cid: `0x01551220${"ab".repeat(32)}`,
        contentHash: {
          algorithm: 1,
          digest: `0x${"af".repeat(32)}`,
          canonicalizationId: "0x00",
        },
      },
      content: {
        kind: "json",
        payload: {
          about: [{ ref: `eip155:1/erc721:${CONTRACT}/56`, role: "primary" }],
          body: {
            identifiers: [{ scheme: "caip19", value: "x" }],
            label: { en: `Title ${id}` },
          },
          evidence: [{ ref: "https://example.org/not-shown" }],
        },
      },
    },
  } as unknown as CatalogueWork;
}

function decision(
  id: string,
  options: Partial<
    Pick<
      CatalogueDecision,
      "type" | "decidedBy" | "outcome" | "voters" | "date"
    >
  > = {}
): CatalogueDecision {
  return {
    id,
    href: `/museum/network/decisions/${id}`,
    title: `Decision ${id}`,
    titled: true,
    ownTitle: true,
    type: options.type ?? "giftAcceptance",
    decidedBy: options.decidedBy ?? "network",
    outcome: options.outcome === undefined ? "adopted" : options.outcome,
    museumActed: true,
    date: options.date === undefined ? "2026-11-06" : options.date,
    voters: options.voters === undefined ? 45 : options.voters,
    tally: null,
    wave: null,
    statement: null,
    works: [],
    text: null,
    acquisitions: [],
    policies: [],
    proof: { subjectId: `0x${"de".repeat(32)}` },
  } as unknown as CatalogueDecision;
}

function step(
  kind: PathStep["step"],
  options: Partial<PathStep> = {}
): PathStep {
  return {
    step: kind,
    date: "2026-09-02",
    evidence: null,
    transactionHash: null,
    work: null,
    amountWei: null,
    ...options,
  };
}

function acquisitionOf(
  slug: string,
  path: AcquisitionPath | null,
  works: readonly CatalogueWork[],
  decisions: readonly CatalogueDecision[],
  extra: Partial<CatalogueAcquisition> = {}
): CatalogueAcquisition {
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    title: `Acquisition ${slug}`,
    accessionNumber: null,
    status: "inCollection",
    path,
    source: path === "gift" ? { label: "punk6529", href: "/punk6529" } : null,
    decisions: decisions.map((item) => ({
      label: item.title,
      href: item.href,
    })),
    steps: [],
    funding: null,
    works,
    artists: [],
    texts: [],
    statements: [],
    records: [],
    date: null,
    proof: {},
    ...extra,
  } as unknown as CatalogueAcquisition;
}

function catalogueOf(
  acquisitions: readonly CatalogueAcquisition[],
  decisions: readonly CatalogueDecision[],
  records: readonly unknown[] = []
): Catalogue {
  return {
    acquisitions,
    decisions,
    source: { custodyAccount: SAFE, registryAddress: null },
    view: { snapshot: { records } },
  } as unknown as Catalogue;
}

describe("tokenParts", () => {
  it("reads the contract and token number from a CAIP-19 address", () => {
    expect(tokenParts(`eip155:1/erc721:${CONTRACT}/56`)).toEqual({
      contract: CONTRACT,
      tokenId: "56",
    });
  });

  it("refuses anything else", () => {
    expect(tokenParts("eip155:1/erc721:0x12/56")).toBeNull();
    expect(tokenParts("not a token")).toBeNull();
  });
});

describe("chosenOf", () => {
  const work = loopWork("w1");

  it("names the Network's vote on a gift", () => {
    const vote = decision("1623969");
    const gift = acquisitionOf("a", "gift", [work], [vote]);
    expect(chosenOf(gift, decisionsByHref([vote]))).toMatchObject({
      kind: "vote",
      decision: { href: vote.href, voters: 45, date: "2026-11-06" },
    });
  });

  it("names an approval in advance when no vote on the gift itself exists", () => {
    const preapproval = decision("1052156", {
      type: "approval",
      date: "2026-06-05",
      voters: 21,
    });
    const gift = acquisitionOf("a", "gift", [work], [preapproval]);
    expect(chosenOf(gift, decisionsByHref([preapproval]))).toMatchObject({
      kind: "advance",
      decision: { date: "2026-06-05" },
    });
  });

  it("names the approving vote of a purchase", () => {
    const approval = decision("1336667", { type: "approval" });
    const purchase = acquisitionOf(
      "a",
      "communityPurchase",
      [work],
      [approval]
    );
    expect(chosenOf(purchase, decisionsByHref([approval]))?.kind).toBe("vote");
  });

  it("names the vote on the Meme Card that paid for a work", () => {
    const approval = decision("1400081", { type: "approval", voters: 81 });
    const funded = acquisitionOf("a", "memeCardFunding", [work], [approval]);
    expect(chosenOf(funded, decisionsByHref([approval]))).toMatchObject({
      kind: "memeCard",
      decision: { voters: 81 },
    });
  });

  it("names a program for an open call", () => {
    const approval = decision("9", { type: "approval" });
    const call = acquisitionOf("a", "openCall", [work], [approval]);
    expect(chosenOf(call, decisionsByHref([approval]))?.kind).toBe("program");
  });

  it("gives nothing when only the Museum decided, or the vote failed", () => {
    const museum = decision("m", { decidedBy: "museum" });
    const lost = decision("l", { outcome: "notAdopted" });
    const gift = acquisitionOf("a", "gift", [work], [museum, lost]);
    expect(chosenOf(gift, decisionsByHref([museum, lost]))).toBeNull();
  });
});

describe("storyOf", () => {
  const vote = decision("1623969");

  function story(
    work: CatalogueWork,
    extra: Partial<CatalogueAcquisition> = {}
  ) {
    const gift = acquisitionOf("a", "gift", [work], [vote], extra);
    return storyOf(
      catalogueOf([gift], [vote]),
      gift,
      work,
      decisionsByHref([vote])
    );
  }

  it("follows a work in the Collection with an image, a token and a vote", () => {
    const result = story(loopWork("w1"));
    expect(result).toMatchObject({
      id: "w1",
      way: "gift",
      artists: "Gregory Crewdson",
      token: { contract: CONTRACT, tokenId: "56" },
      holder: SAFE,
      paid: { kind: "gift", donor: "punk6529" },
      record: {
        version: 3,
        versionCount: 3,
        releaseId: 3,
        blockNumber: 12_280_800,
      },
    });
    expect(result?.record.check).toMatchObject({
      algorithm: 1,
      canonicalizationLiteral: "RFC8785-JCS",
    });
  });

  it("takes the deed of gift, not another signed statement, as the gift's deed", () => {
    const signed = (instrument: string | null, signedOn: string) => ({
      title: "A statement",
      instrument,
      message: "I, punk6529, ...",
      signature: "0x01",
      scheme: "eip191",
      signer: SAFE,
      signerNames: ["punk6529.eth"],
      signedOn,
      sources: [],
    });
    const deed = signed("deed_of_gift", "2026-11-29");
    const funds = signed("signed_statement", "2026-11-30");
    expect(
      story(loopWork("w1"), {
        statements: [funds, deed],
      } as unknown as Partial<CatalogueAcquisition>)?.deed
    ).toMatchObject({ signedOn: "2026-11-29", signerName: "punk6529.eth" });
    expect(
      story(loopWork("w1"), {
        statements: [funds],
      } as unknown as Partial<CatalogueAcquisition>)?.deed
    ).toBeNull();
  });

  it("passes over works that cannot travel every station", () => {
    expect(story(loopWork("w1", { status: "coming" }))).toBeNull();
    expect(story(loopWork("w1", { token: false }))).toBeNull();
    expect(story(loopWork("w1", { image: false }))).toBeNull();
  });

  it("keeps the work's own transactions and the transfer into the Safe", () => {
    const work = loopWork("w1");
    const other = { label: "Other", href: "/museum/network/works/w2" };
    const result = story(work, {
      steps: [
        step("paid", {
          transactionHash: "0xaa",
          amountWei: "459000000000000000",
        }),
        step("received", {
          transactionHash: "0xbb",
          work: { label: "w1", href: work.href },
        }),
        step("received", { transactionHash: "0xcc", work: other }),
        // Once a transfer names the work, one that names none is not its.
        step("received", { transactionHash: "0xdd" }),
        step("voted", { transactionHash: null }),
      ],
    });
    expect(result?.transactions.map((item) => item.hash)).toEqual([
      "0xaa",
      "0xbb",
    ]);
    expect(result?.received?.hash).toBe("0xbb");
    // The face counts every transfer into the Safe, the other works' too.
    expect(result?.arrivals).toHaveLength(3);
  });

  it("takes none of several transfers that name no work for the work's own", () => {
    const work = loopWork("w1");
    const several = story(work, {
      steps: [
        step("received", { transactionHash: "0x01" }),
        step("received", { transactionHash: "0x02" }),
      ],
    });
    expect(several?.transactions.map((item) => item.hash)).toEqual([
      "0x01",
      "0x02",
    ]);
    expect(several?.received).toBeNull();
    expect(several?.arrivals).toEqual(["2026-09-02", "2026-09-02"]);
    const one = story(work, {
      steps: [step("received", { transactionHash: "0x01" })],
    });
    expect(one?.received?.hash).toBe("0x01");
  });

  it("reads a community purchase's price from its single payment", () => {
    const approval = decision("1336667", { type: "approval" });
    const work = loopWork("w1");
    const purchase = acquisitionOf(
      "a",
      "communityPurchase",
      [work],
      [approval],
      {
        steps: [
          step("paid", {
            transactionHash: "0xaa",
            amountWei: "459000000000000000",
          }),
        ],
      }
    );
    const result = storyOf(
      catalogueOf([purchase], [approval]),
      purchase,
      work,
      decisionsByHref([approval])
    );
    expect(result?.paid).toEqual({
      kind: "communityPurchase",
      contributors: null,
      priceWei: "459000000000000000",
    });
  });
});

describe("credit lines", () => {
  it("reads a gift's donor when the records give no donor page", () => {
    expect(donorFromCredit("Gift of punk6529, 2026")).toBe("punk6529");
    expect(
      donorFromCredit(
        "Gift of punk6529, 2026; deed of gift signed 29 November 2026"
      )
    ).toBe("punk6529");
    expect(donorFromCredit("Purchase organized by Shelby, 2026")).toBeNull();
    expect(donorFromCredit(null)).toBeNull();
  });

  it("reads the funders a credit line names beside the Meme Card", () => {
    expect(
      fundersFromCredit(
        "Purchased with the proceeds of Meme Card #550, proposed by RegularDad, and a contribution from MadaCollects, 2026"
      )
    ).toEqual(["MadaCollects"]);
    expect(
      fundersFromCredit("Purchased with contributions from A and B, 2026")
    ).toEqual(["A", "B"]);
    expect(fundersFromCredit("Gift of punk6529, 2026")).toEqual([]);
  });

  it("puts a credited funder beside the Meme Card on the story", () => {
    const approval = decision("1400081", { type: "approval" });
    const work = {
      ...loopWork("w1"),
      creditLine:
        "Purchased with the proceeds of Meme Card #550, proposed by RegularDad, and a contribution from MadaCollects, 2026",
    } as CatalogueWork;
    const funded = acquisitionOf("a", "memeCardFunding", [work], [approval]);
    const story = storyOf(
      catalogueOf([funded], [approval]),
      funded,
      work,
      decisionsByHref([approval])
    );
    expect(story?.paid).toMatchObject({
      kind: "memeCardFunding",
      funders: ["MadaCollects"],
    });
  });

  it("names a funder known only by its account from the credit line", () => {
    const approval = decision("1400081", { type: "approval" });
    const work = {
      ...loopWork("w1"),
      creditLine:
        "Purchased with the proceeds of Meme Card #550, proposed by RegularDad, and a contribution from MadaCollects, 2026",
    } as CatalogueWork;
    const funded = acquisitionOf("a", "memeCardFunding", [work], [approval]);
    const withAccount = {
      ...funded,
      funding: {
        contributors: null,
        totalWei: "2513665000000000000",
        priceWei: "3010000000000000000",
        funders: [
          {
            label: "0x89900edbf6B88e99aD849Ea34d6e3dF969631380",
            href: null,
            amountWei: "500000000000000000",
          },
        ],
        fundedWei: "3013665000000000000",
        memeCard: null,
      },
    } as CatalogueAcquisition;
    const story = storyOf(
      catalogueOf([withAccount], [approval]),
      withAccount,
      work,
      decisionsByHref([approval])
    );
    expect(story?.paid).toMatchObject({
      kind: "memeCardFunding",
      funders: ["MadaCollects"],
      priceWei: "3010000000000000000",
    });
  });
});

describe("ballotOf", () => {
  function tally(
    votes: readonly Pick<CatalogueVote, "direction" | "counted">[],
    totals: { tdhAgainst?: number; storedTotal?: number } = {}
  ): CatalogueTally {
    return {
      votes: votes.map((vote) => ({ ...vote, cast: vote.counted })),
      tdhFor: 0,
      tdhAgainst: totals.tdhAgainst ?? 0,
      storedTotal: totals.storedTotal ?? 0,
    } as unknown as CatalogueTally;
  }

  it("draws one dot per vote the Wave counted, largest first", () => {
    expect(
      ballotOf(
        tally(
          [
            { direction: "for", counted: 100 },
            { direction: "for", counted: 300 },
            { direction: "against", counted: 50 },
            { direction: "for", counted: 0 },
            { direction: "withdrawn", counted: 0 },
          ],
          { tdhAgainst: 50, storedTotal: 349 }
        )
      )
    ).toEqual({
      voters: [
        { weight: 300, against: false },
        { weight: 100, against: false },
        { weight: 50, against: true },
      ],
      total: null,
      anyAgainst: true,
    });
  });

  it("gives the Wave's own total when no one voted against", () => {
    expect(
      ballotOf(
        tally([{ direction: "for", counted: 97358432 }], {
          storedTotal: 97358417,
        })
      )
    ).toEqual({
      voters: [{ weight: 97358432, against: false }],
      total: 97358417,
      anyAgainst: false,
    });
  });

  it("gives nothing until the registry holds the tally", () => {
    expect(ballotOf(null)).toBeNull();
  });
});

describe("loopStories", () => {
  it("carries at most six works a way, and only ways that have one", () => {
    const vote = decision("1");
    const works = Array.from({ length: 9 }, (_, index) =>
      loopWork(`g${index}`)
    );
    const gift = acquisitionOf("gift", "gift", works, [vote]);
    const approval = decision("2", { type: "approval" });
    const purchase = acquisitionOf(
      "purchase",
      "communityPurchase",
      [loopWork("p1")],
      [approval]
    );
    const coming = acquisitionOf(
      "call",
      "openCall",
      [loopWork("o1", { status: "coming" })],
      [approval]
    );
    const catalogue = catalogueOf([gift, purchase, coming], [vote, approval]);
    const stories = loopStories(catalogue, () => 0);
    expect(stories.filter((item) => item.way === "gift")).toHaveLength(6);
    expect(loopWays(stories)).toEqual(["gift", "communityPurchase"]);
  });
});

describe("openingStory", () => {
  it("opens on a work other than the hero's first", () => {
    const vote = decision("1");
    const gift = acquisitionOf(
      "gift",
      "gift",
      [loopWork("a"), loopWork("b")],
      [vote]
    );
    const stories = loopStories(catalogueOf([gift], [vote]), () => 0);
    expect(openingStory(stories, () => 0, "a")?.id).toBe("b");
    expect(openingStory([], () => 0)).toBeNull();
  });
});

describe("recordExcerpt", () => {
  it("prints a few of the record's own fields as stored", () => {
    const excerpt = recordExcerpt({
      about: [{ ref: "eip155:1/erc721:0x1/2", role: "primary" }],
      body: { label: { en: "CENTURY #31" }, identifiers: [] },
      evidence: [{ ref: "https://example.org" }],
    });
    expect(excerpt).toContain('"role": "primary"');
    expect(excerpt).toContain('"en": "CENTURY #31"');
    expect(excerpt).not.toContain("evidence");
    expect(recordExcerpt(null)).toBeNull();
  });
});
