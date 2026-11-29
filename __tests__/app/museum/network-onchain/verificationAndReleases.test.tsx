// "How this is checked" and the Releases list as rendered from a snapshot, for release 1 alone,
// release 2 midway through publishing, and release 2 complete.
import { render, screen, within } from "@testing-library/react";
import { Releases } from "@/app/museum/network-onchain/_components/OnchainReleases";
import { Verification } from "@/app/museum/network-onchain/_components/Verification";
import { onchainMuseumView } from "@/app/museum/network-onchain/_components/view";
import {
  fixtureStore,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import { withRelease2 } from "@/__tests__/fixtures/museum-onchain-profile/release2";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import { buildOnchainMuseum } from "@/lib/museum/onchain/museum";
import type { RegistrySnapshot } from "@/lib/museum/onchain/registry";

async function viewOf(
  snapshot: RegistrySnapshot,
  store = fixtureStore(),
  source: "chain" | "fixture" = "fixture"
) {
  const museum = await buildOnchainMuseum(
    snapshot,
    storeFetcher(store),
    0,
    source
  );
  return onchainMuseumView(museum);
}

function releaseItem(id: number): HTMLElement {
  const heading = screen.getByRole("heading", { name: `Release ${id}` });
  return heading.closest("li")!;
}

const PROFILE = /in the 6529 provenance profile, (versions? [\d., and]+)\./u;

function profilePhrase(): string {
  const text = screen.getByText(PROFILE).textContent ?? "";
  return text.match(PROFILE)![1]!;
}

describe("How this is checked", () => {
  it("names version 1.1 for release 1, as the page reads today", async () => {
    render(
      <Verification
        view={await viewOf(fixtureRegistrySnapshot(profileFixture))}
      />
    );
    expect(profilePhrase()).toBe("version 1.1");
  });

  it("names both versions while release 2 is being published", async () => {
    const { snapshot, store } = withRelease2({ updated: 5, sealed: false });
    render(<Verification view={await viewOf(snapshot, store)} />);
    expect(profilePhrase()).toBe("versions 1.1 and 1.2");
  });

  it("names version 1.2 once release 2 has replaced every version", async () => {
    const { snapshot, store } = withRelease2();
    render(<Verification view={await viewOf(snapshot, store)} />);
    expect(profilePhrase()).toBe("version 1.2");
  });
});

describe("Releases", () => {
  it("keeps release 1's count after release 2 supersedes every subject", async () => {
    const { snapshot, store } = withRelease2();
    render(<Releases view={await viewOf(snapshot, store)} />);
    // Fifteen fixture subjects, one of them a text, in each release.
    for (const id of [1, 2]) {
      expect(
        within(releaseItem(id)).getByText(/^15 records, 1 of them a text/u)
      ).toBeTruthy();
    }
  });

  it("counts release 2's new versions so far while it is open", async () => {
    const { snapshot, store } = withRelease2({ updated: 5, sealed: false });
    render(<Releases view={await viewOf(snapshot, store)} />);
    expect(
      within(releaseItem(1)).getByText(/^15 records, 1 of them a text/u)
    ).toBeTruthy();
    // The five subjects updated so far are none of them texts.
    expect(
      within(releaseItem(2)).getByText(
        /^5 records: works, artists, accessions and the relations between them/u
      )
    ).toBeTruthy();
  });

  it("names the file index of an open release that has no records yet", async () => {
    const { snapshot, store } = withRelease2({ updated: 0, sealed: false });
    render(<Releases view={await viewOf(snapshot, store)} />);
    expect(
      within(releaseItem(2)).getByText(/^No new records: the file index/u)
    ).toBeTruthy();
    expect(within(releaseItem(2)).queryByText(/^0 records/u)).toBeNull();
  });

  it("says an open release with no records and no file index holds none yet", async () => {
    const { snapshot, store } = withRelease2({ updated: 0, sealed: false });
    const [release1, release2] = snapshot.releases;
    const noIndex = {
      ...snapshot,
      releases: [release1!, { ...release2!, rootCid: "0x" as const }],
    };
    render(<Releases view={await viewOf(noIndex, store)} />);
    expect(
      within(releaseItem(2)).getByText(/^No records published in it yet/u)
    ).toBeTruthy();
    expect(within(releaseItem(2)).queryByText(/^0 records/u)).toBeNull();
  });
});

describe("the release check's label", () => {
  it("states what was expected and what was found when it fails", async () => {
    // Fifteen of the 589 subjects, read as the chain would be.
    render(
      <Verification
        view={await viewOf(
          fixtureRegistrySnapshot(profileFixture),
          fixtureStore(),
          "chain"
        )}
      />
    );
    // The accepted count comes from ONCHAIN_MUSEUM_SOURCE: one number, or two
    // adjacent ones joined by "or".
    const { min, max }: { min: number; max: number } =
      ONCHAIN_MUSEUM_SOURCE.expected.releases;
    const range = min === max ? `${min}` : `${min} or ${max}`;
    expect(
      screen.getByText(
        `The registry should hold the 589 records the Museum published, in ${range} releases; it has 15 records in one release`
      )
    ).toBeTruthy();
  });
});
