import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { HomeLoop } from "@/app/museum/network/_home/HomeLoop";
import type { LoopStory } from "@/app/museum/network/_home/loopModel";
import { heroImage } from "./fixture";

jest.mock("@/components/museum/catalogue/verifiedImage", () => ({
  useVerifiedImage: () => ({
    state: { kind: "verified", url: "blob:image", width: 1280 },
    retry: () => undefined,
  }),
}));

type FetchedBytes = { accepted: boolean; host: string } | null;
const MATCHING: FetchedBytes = { accepted: true, host: "ipfs.example" };
/** What Check the record's fetch by CID finds; a test may hold it back. */
let mockFetchCid: () => Promise<FetchedBytes> = async () => MATCHING;

jest.mock("@/lib/museum/onchain/ipfs", () => ({
  ...jest.requireActual("@/lib/museum/onchain/ipfs"),
  createCidFetcher: () => () => mockFetchCid(),
}));

const SAFE = "0xBecfa2ba5A782d11E1a0E821E8f2e30B6684178C";

function story(
  id: string,
  way: LoopStory["way"],
  overrides: Partial<LoopStory> = {}
): LoopStory {
  return {
    id,
    way,
    href: `/museum/network/works/${id}`,
    title: `Title ${id}`,
    artists: ["Gregory Crewdson"],
    date: "2002",
    creditLine: null,
    image: heroImage(id),
    imageCid: `bafkrei${id}`,
    acquisition: {
      label: `Acquisition ${id}`,
      href: `/museum/network/acquisitions/${id}`,
    },
    token: {
      caip19: "eip155:1/erc721:0x4866b2e8b8f0e1e6f5bbde8a6b9e6c3b1c0db0ca/56",
      contract: "0x4866b2e8b8f0e1e6f5bbde8a6b9e6c3b1c0db0ca",
      tokenId: "56",
      href: "https://etherscan.io/nft/0x4866b2e8b8f0e1e6f5bbde8a6b9e6c3b1c0db0ca/56",
    },
    holder: SAFE,
    chosen: {
      kind: "vote",
      decision: {
        href: "/museum/network/decisions/1623969",
        type: "giftAcceptance",
        title: "The Assembly Collection",
        titled: true,
        ownTitle: false,
        decidedBy: "network",
        date: "2026-11-06",
        voters: 45,
        outcome: "adopted",
        wave: null,
        recordId: `0x${"de".repeat(32)}`,
        tally: null,
      },
    },
    paid: { kind: "gift", donor: "punk6529" },
    transactions: [],
    received: null,
    arrivals: [],
    deed: null,
    record: {
      subjectId: `0x${"e5".repeat(32)}`,
      version: 3,
      versionCount: 3,
      releaseId: 3,
      blockNumber: 12_280_800,
      digest: `0x${"af".repeat(32)}`,
      cid: "bafkreirecord",
      transactionHash: null,
      check: null,
      excerpt: '{\n  "about": []\n}',
    },
    ...overrides,
  };
}

const STORIES: LoopStory[] = [
  story("g1", "gift"),
  story("g2", "gift"),
  story("p1", "communityPurchase", {
    paid: {
      kind: "communityPurchase",
      contributors: null,
      priceWei: "459000000000000000",
    },
  }),
];

function renderLoop(stories: readonly LoopStory[] = STORIES) {
  return render(
    <HomeLoop
      stories={stories}
      ways={[...new Set(stories.map((item) => item.way))]}
      openingId={stories[0]?.id ?? ""}
      safe={SAFE}
      registry="0xD21b24aE64D82685B0752db11Fe6af473999A55C"
      aboutHref="/museum/network/about"
      waveHref="/waves/museum"
      signersHref="/museum/network/about/signers.json"
    />
  );
}

/**
 * Previous and Next sit beside the counter on phones and beside Proof on
 * wide screens; CSS shows one copy, and jsdom sees both.
 */
function navButton(name: string): HTMLElement {
  const [button] = screen.getAllByRole("button", { name });
  if (button === undefined) throw new Error(`No ${name} button`);
  return button;
}

function headline(): string {
  return screen.getByRole("heading", { level: 2 }).textContent ?? "";
}

afterEach(() => {
  act(() => saveLanguagePreference(null));
});

describe("HomeLoop", () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn(() => new Promise(() => undefined)) as never;
  });

  it("localizes the current work, vote date and generated proof link on a language change", async () => {
    await loadLocaleMessages("de-DE");
    saveLanguagePreference("en-US");
    renderLoop([story("g1", "gift", { artists: ["Ada", "Otto"] })]);
    const work = screen.getByRole("link", { name: /Ada and Otto, Title g1/u });
    act(() => saveLanguagePreference("de-DE"));
    expect(work).toHaveAccessibleName(/Ada und Otto, Title g1/u);
    fireEvent.click(navButton("Nächste Station"));
    fireEvent.click(navButton("Nächste Station"));
    expect(
      screen.getByText(
        "Am 6. November 2026 stimmten 45 Mitglieder darüber ab, gewichtet nach TDH."
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nachweis" }));
    expect(
      screen.getByRole("link", {
        name: "Schenkungsabstimmung: The Assembly Collection",
      })
    ).toHaveAttribute("href", "/museum/network/decisions/1623969");
  });

  it("uses Bengali digits for the station buttons on the tour map", async () => {
    await loadLocaleMessages("bn-BD");
    saveLanguagePreference("bn-BD");
    renderLoop();
    const map = within(screen.getByRole("navigation"));
    expect(map.getByRole("button", { name: /^১ /u })).toBeInTheDocument();
    expect(map.getByRole("button", { name: /^৭ /u })).toBeInTheDocument();
  });

  it("opens on the work, with only the ways the records hold and Surprise me", () => {
    renderLoop();
    expect(headline()).toBe("The museum of the network");
    const group = screen.getByRole("group", { name: "Choose a way in" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Gift", "Community purchase", "Surprise me"]);
    expect(screen.getByText("7 stations")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Title g1/u })).toHaveAttribute(
      "href",
      "/museum/network/works/g1"
    );
  });

  it("moves station by station with the buttons and the arrow keys", () => {
    renderLoop();
    fireEvent.click(navButton("Next station"));
    expect(headline()).toBe("This work lives on Ethereum as a token.");
    expect(screen.getByText("Station 1 of 7")).toBeInTheDocument();
    fireEvent.keyDown(navButton("Next station"), {
      key: "ArrowRight",
    });
    expect(headline()).toBe("The network chose it.");
    expect(
      screen.getByText(
        "On 6 November 2026, 45 members voted on it, weighted by TDH."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "45 voters" })).toBeInTheDocument();
    fireEvent.click(navButton("Previous station"));
    expect(headline()).toBe("This work lives on Ethereum as a token.");
  });

  it("opens each station's proof on tap", () => {
    renderLoop();
    fireEvent.click(navButton("Next station"));
    const proof = screen.getByRole("button", { name: "Proof" });
    expect(proof).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(proof);
    expect(proof).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("link", { name: "The token on Etherscan" })
    ).toHaveAttribute(
      "href",
      "https://etherscan.io/nft/0x4866b2e8b8f0e1e6f5bbde8a6b9e6c3b1c0db0ca/56"
    );
  });

  it("switches the way in at a station and keeps the station", () => {
    renderLoop();
    fireEvent.click(navButton("Next station"));
    fireEvent.click(navButton("Next station"));
    fireEvent.click(navButton("Next station"));
    expect(headline()).toBe("punk6529 gave it to the Museum.");
    const purchase = screen.getByRole("button", { name: "Community purchase" });
    fireEvent.click(purchase);
    expect(purchase).toHaveAttribute("aria-pressed", "true");
    expect(headline()).toBe("Funds pooled by members bought it for 0.459 ETH.");
  });

  it("lists the path of the funds in the order of its records' times", () => {
    renderLoop([
      story("p1", "communityPurchase", {
        paid: {
          kind: "communityPurchase",
          contributors: null,
          priceWei: "459000000000000000",
        },
        transactions: [
          {
            step: "received",
            date: "2026-09-02T13:45:23Z",
            hash: "0xbb",
            amountWei: null,
          },
          {
            step: "paid",
            date: "2026-09-02T13:17:35Z",
            hash: "0xaa",
            amountWei: "459000000000000000",
          },
        ],
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    const steps = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    const paid = steps.findIndex((text) =>
      text.includes("0.459 ETH paid to the seller on 2 September 2026")
    );
    const arrived = steps.findIndex((text) =>
      text.includes("The work arrived on 2 September 2026")
    );
    expect(paid).toBeGreaterThan(-1);
    expect(arrived).toBeGreaterThan(paid);
  });

  it("says about for a price four decimals cannot give, and gives it in full in Proof", () => {
    renderLoop([
      story("p1", "communityPurchase", {
        paid: {
          kind: "communityPurchase",
          contributors: null,
          priceWei: "458999999900000000",
        },
        transactions: [
          {
            step: "paid",
            date: "2026-09-02T13:17:35Z",
            hash: "0xaa",
            amountWei: "458999999900000000",
          },
        ],
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    // 0.4589999999 ETH: four decimals cannot give it, so the face says
    // "about", the path of the funds leaves the figure out, and Proof has it.
    expect(headline()).toBe(
      "Funds pooled by members bought it for about 0.459 ETH."
    );
    expect(
      screen.getByText("Paid to the seller on 2 September 2026")
    ).toBeInTheDocument();
    expect(screen.queryByText(/0\.459 ETH paid/u)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
    expect(screen.getByText("0.4589999999 ETH")).toBeInTheDocument();
  });

  it("gives a day's transfers that name no work one proof line", () => {
    const day = "2026-11-29T09:00:35Z";
    const transfer = (hash: string) => ({
      step: "received" as const,
      date: day,
      hash,
      amountWei: null,
    });
    renderLoop([
      story("g1", "gift", {
        transactions: [transfer("0x01"), transfer("0x02"), transfer("0x03")],
        arrivals: [day, day, day],
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    expect(
      screen.getByText("This work and 2 others arrived on 29 November 2026")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
    expect(
      screen.getByRole("link", {
        name: "3 transfers that day, counted on the acquisition's page",
      })
    ).toHaveAttribute("href", "/museum/network/acquisitions/g1#steps");
    expect(screen.queryAllByText("Transfer into the Safe")).toHaveLength(1);
  });

  it("gives a work moved with others its own arrival and its transfer in Proof", () => {
    // A work of a 160-work gift, named only in a receipt about several works.
    const day = "2026-11-29T10:17:11Z";
    const own = {
      step: "received" as const,
      date: day,
      hash: `0x${"d7".repeat(32)}`,
      amountWei: null,
    };
    renderLoop([
      story("g149", "gift", {
        transactions: [own],
        received: own,
        arrivals: Array.from({ length: 160 }, () => day),
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    expect(
      screen.getByText("This work and 159 others arrived on 29 November 2026")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
    expect(screen.getByText("Transfer into the Safe")).toBeInTheDocument();
    expect(screen.queryByText(/transfers that day/u)).toBeNull();
  });

  it("keeps a proof row for each transfer that names the work or has no date", () => {
    const day = "2026-11-29T09:00:35Z";
    const transfer = (hash: string, date: string | null) => ({
      step: "received" as const,
      date,
      hash,
      amountWei: null,
    });
    // Two transfers that name this work, as copies of an edition sent apart.
    renderLoop([
      story("g1", "gift", {
        transactions: [transfer("0x01", day), transfer("0x02", day)],
        received: transfer("0x02", day),
        arrivals: [day, day],
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
    expect(screen.queryAllByText("Transfer into the Safe")).toHaveLength(2);
    expect(screen.queryByText(/transfers that day/u)).toBeNull();
  });

  it("gives undated transfers that name no work a row each", () => {
    const transfer = (hash: string) => ({
      step: "received" as const,
      date: null,
      hash,
      amountWei: null,
    });
    renderLoop([
      story("g1", "gift", {
        transactions: [transfer("0x01"), transfer("0x02")],
      }),
    ]);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
    expect(screen.queryAllByText("Transfer into the Safe")).toHaveLength(2);
    expect(screen.queryByText(/transfers that day/u)).toBeNull();
  });

  it("starts the tour at the first station when a way is chosen at the opening", () => {
    renderLoop();
    fireEvent.click(screen.getByRole("button", { name: "Gift" }));
    expect(headline()).toBe("This work lives on Ethereum as a token.");
    expect(
      screen.getByRole("img", { name: "Photograph g2" })
    ).toBeInTheDocument();
  });

  it("switches off the 6529.io door and keeps the others", () => {
    renderLoop();
    for (let index = 0; index < 6; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    expect(headline()).toBe("Any site can open it.");
    const toggle = screen.getByRole("button", { name: "Switch off 6529.io" });
    fireEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: "Switch 6529.io back on" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Switched off")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Without 6529.io, the record is still in the registry on Ethereum and its image is still on IPFS, where any other site or program can read and check them."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("A plain web page")).toBeInTheDocument();
  });

  it("offers the ways not yet seen on the last station", () => {
    renderLoop();
    for (let index = 0; index < 7; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    expect(headline()).toBe(
      "Every museum in history has had an owner. This one has a network."
    );
    expect(
      screen.getByRole("link", { name: /Join the vote/u })
    ).toHaveAttribute("href", "/waves/museum");
    fireEvent.click(
      screen.getByRole("button", {
        name: /Follow another way in: Community purchase/u,
      })
    );
    expect(headline()).toBe("This work lives on Ethereum as a token.");
    expect(
      screen.getByRole("img", { name: "Photograph p1" })
    ).toBeInTheDocument();
  });

  it("reads the Safe's signers once the tour nears the Held station", async () => {
    const report = {
      safe: SAFE,
      threshold: 2,
      block: "26560123",
      identitiesRead: true,
      signers: Array.from({ length: 7 }, (_, index) => ({
        address: `0x${String(index).repeat(40)}`,
        ens: null,
        identity:
          index === 0
            ? { handle: "nws_maybe", displayName: null, picture: null }
            : null,
      })),
      change: null,
    };
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ status: "ready", report }),
    })) as never;
    renderLoop();
    for (let index = 0; index < 4; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    await act(async () => undefined);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("Any 2 of the Safe's 7 signers can act")
    ).toBeInTheDocument();
    expect(screen.getByText("nws_maybe")).toBeInTheDocument();
    expect(screen.getByText("and 4 more")).toBeInTheDocument();
  });

  it("shows the Safe while the signers cannot be read, and reads them again", async () => {
    jest.useFakeTimers();
    try {
      const read = jest.fn(async () => ({
        ok: false,
        json: async () => ({ status: "unavailable" }),
      }));
      globalThis.fetch = read as never;
      renderLoop();
      for (let index = 0; index < 4; index += 1) {
        fireEvent.click(navButton("Next station"));
      }
      await act(async () => undefined);
      expect(read).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/^The Museum's Safe/u)).toBeInTheDocument();
      expect(screen.queryByText(/could not be read/u)).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(10_000);
      });
      expect(read).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  /**
   * Puts the tour in view, on a repeat visit, so it waits for Play. Returns
   * the function that undoes both.
   */
  function inViewOnRepeatVisit(): () => void {
    const observer = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      constructor(private readonly report: IntersectionObserverCallback) {}
      observe() {
        this.report(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        );
      }
      disconnect() {
        return undefined;
      }
    } as unknown as typeof IntersectionObserver;
    window.localStorage.setItem("museum.home.loop.played", "1");
    return () => {
      window.localStorage.removeItem("museum.home.loop.played");
      globalThis.IntersectionObserver = observer;
    };
  }

  function press(name: string) {
    const [button] = screen.getAllByRole("button", { name });
    if (button === undefined) throw new Error(`No ${name} button`);
    fireEvent.click(button);
  }

  it("plays on the first press of Play when the tour waits, as on a repeat visit", () => {
    jest.useFakeTimers();
    const restore = inViewOnRepeatVisit();
    try {
      renderLoop();
      act(() => {
        jest.advanceTimersByTime(30_000);
      });
      expect(headline()).toBe("The museum of the network");
      press("Play the tour");
      expect(
        screen.getAllByRole("button", { name: "Pause the tour" })
      ).not.toHaveLength(0);
      act(() => {
        jest.advanceTimersByTime(8000);
      });
      expect(headline()).toBe("This work lives on Ethereum as a token.");
    } finally {
      restore();
      jest.useRealTimers();
    }
  });

  it("stops a moving tour on Pause", () => {
    jest.useFakeTimers();
    const restore = inViewOnRepeatVisit();
    try {
      renderLoop();
      press("Play the tour");
      act(() => {
        jest.advanceTimersByTime(8000);
      });
      expect(headline()).toBe("This work lives on Ethereum as a token.");
      press("Pause the tour");
      act(() => {
        jest.advanceTimersByTime(8000);
      });
      expect(headline()).toBe("This work lives on Ethereum as a token.");
      expect(
        screen.getAllByRole("button", { name: "Play the tour" })
      ).not.toHaveLength(0);
    } finally {
      restore();
      jest.useRealTimers();
    }
  });

  const check = {
    algorithm: 1,
    digest: `0x${"af".repeat(32)}`,
    canonicalizationLiteral: "",
    cid: "0x01",
  };
  const withCheck = (item: LoopStory): LoopStory => ({
    ...item,
    record: { ...item.record, check },
  });

  /** Opens the record station's proof for the first work. */
  function openRecordProof() {
    renderLoop(STORIES.map(withCheck));
    for (let index = 0; index < 5; index += 1) {
      fireEvent.click(navButton("Next station"));
    }
    fireEvent.click(screen.getByRole("button", { name: "Proof" }));
  }

  it("starts a new work's record unchecked when the way in changes", async () => {
    openRecordProof();
    fireEvent.click(screen.getByRole("button", { name: "Check the record" }));
    expect(
      await screen.findByText(
        "The bytes from ipfs.example match the digest that 6529.io's server read for the record from the registry on Ethereum. This browser checked them and did not read the registry itself."
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Community purchase" }));
    expect(screen.getByRole("button", { name: "Proof" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(screen.queryByText(/^The bytes from \S+ match/u)).toBeNull();
  });

  it("names the host whose bytes do not match the digest", async () => {
    mockFetchCid = async () => ({ accepted: false, host: "ipfs.example" });
    try {
      openRecordProof();
      fireEvent.click(screen.getByRole("button", { name: "Check the record" }));
      expect(
        await screen.findByText(
          "The bytes from ipfs.example do not match the digest that 6529.io's server read for the record from the registry on Ethereum. This browser checked them and did not read the registry itself."
        )
      ).toBeInTheDocument();
    } finally {
      mockFetchCid = async () => MATCHING;
    }
  });

  it("lets no check still running answer for the next work", async () => {
    let release: (found: FetchedBytes) => void = () => undefined;
    const held = jest.fn(
      () =>
        new Promise<FetchedBytes>((resolve) => {
          release = resolve;
        })
    );
    mockFetchCid = held;
    try {
      openRecordProof();
      fireEvent.click(screen.getByRole("button", { name: "Check the record" }));
      expect(screen.getByRole("button", { name: "Checking" })).toBeDisabled();
      await waitFor(() => expect(held).toHaveBeenCalledTimes(1));
      fireEvent.click(
        screen.getByRole("button", { name: "Community purchase" })
      );
      expect(
        screen.getByRole("button", { name: "Check the record" })
      ).toBeEnabled();
      await act(async () => {
        release(MATCHING);
      });
      expect(screen.queryByText(/^The bytes from \S+ match/u)).toBeNull();
    } finally {
      mockFetchCid = async () => MATCHING;
    }
  });

  it("does not move on by itself when the tour is not in view", () => {
    jest.useFakeTimers();
    try {
      renderLoop();
      act(() => {
        jest.advanceTimersByTime(30_000);
      });
      expect(headline()).toBe("The museum of the network");
    } finally {
      jest.useRealTimers();
    }
  });
});
