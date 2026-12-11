import { render, screen } from "@testing-library/react";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";
import { ChainSinceLine } from "@/components/user/identity-page/IdentityHeaderChain";
import {
  readsChain,
  useChainIdentityOf,
  useChainSince,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: () => true,
}));

jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: jest.fn(() => true),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useChainSince: jest.fn(),
}));

const since = jest.mocked(useChainSince);

describe("ChainSinceLine", () => {
  beforeEach(() => {
    jest.mocked(readsChain).mockReturnValue(true);
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chainIdentity("northlight")) as never);
    jest
      .mocked(useIdentityValidators)
      .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  });

  it("says when the identity came onto the chain, dated as Validator since is", () => {
    since.mockReturnValue(settled(north.createdMs) as never);
    render(<ChainSinceLine profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("On the chain since November 13, 2026")
    ).toBeInTheDocument();
  });

  // The chain's time is 03:23 UTC on 13 Nov, still 12 Nov in Los Angeles;
  // the line writes the UTC day in every zone, as "Validator since" does.
  it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
    "writes the UTC day in %s",
    (zone) => {
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        since.mockReturnValue(settled(north.createdMs) as never);
        render(<ChainSinceLine profile={apiIdentity("northlight")} />);
        expect(
          screen.getByText("On the chain since November 13, 2026")
        ).toBeInTheDocument();
      } finally {
        restoreTimeZone();
      }
    }
  );

  it("is an item of the header's meta row, with the same dot as the others", () => {
    since.mockReturnValue(settled(north.createdMs) as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    const text = screen.getByText("On the chain since November 13, 2026");
    const dot = text.previousElementSibling;
    expect(dot?.tagName).toBe("SPAN");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(dot).toHaveClass("tw-rounded-full");
    // Its wrapper draws no box, so the item is the row's flex item.
    expect(container.querySelector("[data-chain-since]")).toHaveClass(
      "tw-contents"
    );
  });

  it("leaves the line out when no time is known", () => {
    since.mockReturnValue(settled(null) as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector("[data-chain-since]")).toBeNull();
    expect(screen.queryByText(/On the chain since/)).not.toBeInTheDocument();
  });
});
