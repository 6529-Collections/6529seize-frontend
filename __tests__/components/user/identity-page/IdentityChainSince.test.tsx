import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";
import {
  ChainSinceLine,
  IdentityHeaderRing,
} from "@/components/user/identity-page/IdentityHeaderChain";
import UserPageHeaderName from "@/components/user/user-page-header/name/UserPageHeaderName";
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

const mockHydrated = jest.fn(() => true);
jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: () => mockHydrated(),
}));

// The header row's other parts, drawn plainly.
jest.mock(
  "@/components/user/user-page-header/name/UserPageHeaderNameWrapper",
  () => ({
    __esModule: true,
    default: (props: { children: ReactNode }) => <div>{props.children}</div>,
  })
);
jest.mock(
  "@/components/user/user-page-header/name/classification/UserPageClassificationWrapper",
  () => ({
    __esModule: true,
    default: (props: { children: ReactNode }) => <div>{props.children}</div>,
  })
);
jest.mock(
  "@/components/user/utils/user-cic-type/UserCICTypeIconWrapper",
  () => ({ __esModule: true, default: () => <div /> })
);
jest.mock(
  "@/components/user/user-page-header/name/ProfileCurationBadge",
  () => ({
    __esModule: true,
    default: () => <div />,
  })
);

jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: jest.fn(() => true),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useChainSince: jest.fn(),
}));

const since = jest.mocked(useChainSince);

/** A read that is out: no answer yet, and fetching. */
const fetching = {
  data: undefined,
  isPending: true,
  isLoading: true,
  isSuccess: false,
  isError: false,
  refetch: jest.fn(),
};

/** A read that won't run: no answer, and not fetching. */
const idle = { ...fetching, isLoading: false };

/** A read that failed, its retries done. */
const failed = {
  ...fetching,
  isPending: false,
  isLoading: false,
  isError: true,
  error: new Error("gateway: status of 503"),
};

const PLACEHOLDER = "[data-chain-since-placeholder]";

describe("ChainSinceLine", () => {
  beforeEach(() => {
    mockHydrated.mockReturnValue(true);
    jest.mocked(readsChain).mockReturnValue(true);
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chainIdentity("northlight")) as never);
    jest
      .mocked(useIdentityValidators)
      .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  });

  it("says when the identity came onto the chain, using the same format as the validator date", () => {
    since.mockReturnValue(settled(north.createdMs) as never);
    render(<ChainSinceLine profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("On the 6529 Network since Nov 13, 2026")
    ).toBeInTheDocument();
  });

  // "September", the widest month written in full, would make the line too
  // wide for one line on a 320px phone.
  it("writes September short too, so no month widens the line", () => {
    since.mockReturnValue(settled(Date.UTC(2026, 8, 10, 3, 23)) as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector("[data-chain-since]")!.textContent).toBe(
      "On the 6529 Network since Sep 10, 2026"
    );
  });

  // The chain's time is 03:23 UTC on 13 Nov, still 12 Nov in Los Angeles;
  // the line writes the UTC day in every zone, like the validator date.
  it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
    "writes the UTC day in %s",
    (zone) => {
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        since.mockReturnValue(settled(north.createdMs) as never);
        render(<ChainSinceLine profile={apiIdentity("northlight")} />);
        expect(
          screen.getByText("On the 6529 Network since Nov 13, 2026")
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
    const text = screen.getByText("On the 6529 Network since Nov 13, 2026");
    const dot = text.closest("p")!.previousElementSibling;
    expect(dot?.tagName).toBe("SPAN");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(dot).toHaveClass("tw-rounded-full");
    // Unlike the placeholder's, the date's item is read aloud.
    const item =
      container.querySelector("[data-chain-since]")!.firstElementChild;
    expect(item).not.toHaveAttribute("aria-hidden");
    // Its wrapper draws no box, so the item is the row's flex item.
    expect(container.querySelector("[data-chain-since]")).toHaveClass(
      "tw-contents"
    );
  });

  it("gives the line the placeholder's width, whatever the date", () => {
    since.mockReturnValue(settled(north.createdMs) as never);
    const { container, unmount } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    const line = screen.getByText("On the 6529 Network since Nov 13, 2026");
    // A set width that gives way to a narrower row, not a minimum width,
    // which would hold the item wider than a narrow phone.
    expect(line).toHaveClass("tw-w-[21em]", "tw-max-w-full");
    expect(line.className).not.toMatch(/tw-min-w-/);
    // The width is measured with proportional digits: tabular ones would
    // make the widest date wider than the box.
    expect(line).not.toHaveClass("tw-tabular-nums");
    expect(container.querySelector("[data-chain-since]")!.textContent).toBe(
      "On the 6529 Network since Nov 13, 2026"
    );
    unmount();

    since.mockReturnValue(fetching as never);
    const held = render(<ChainSinceLine profile={apiIdentity("northlight")} />);
    const bar = held.container.querySelector(`${PLACEHOLDER} p > span`);
    // One shared width: the date never makes the item wider or narrower.
    expect(bar).toHaveClass("tw-w-[21em]", "tw-max-w-full");
  });

  it("leaves the line out when no time is known", () => {
    since.mockReturnValue(settled(null) as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector("[data-chain-since]")).toBeNull();
    expect(container.querySelector(PLACEHOLDER)).toBeNull();
    expect(
      screen.queryByText(/On the 6529 Network since/)
    ).not.toBeInTheDocument();
  });

  it("holds the line's place while the chain read is out, with nothing to read", () => {
    since.mockReturnValue(fetching as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector("[data-chain-since]")).toBeNull();
    const slot = container.querySelector(PLACEHOLDER);
    expect(slot).not.toBeNull();
    // No words at all, so nothing reads it as a date: only the meta
    // item's dot and a plain bar show.
    expect(slot!.textContent).toBe("");
    expect(slot).toHaveClass("tw-contents");
    const dot = slot!.querySelector("span.tw-rounded-full");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    const bar = slot!.querySelector("p > span");
    expect(bar).not.toBeNull();
    expect(bar!.childNodes).toHaveLength(0);
    // Screen readers skip the wrapper and the item itself.
    expect(slot).toHaveAttribute("aria-hidden", "true");
    expect(slot!.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("leaves the placeholder out once the identity read fails", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue(failed as never);
    since.mockReturnValue(idle as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector(PLACEHOLDER)).toBeNull();
    expect(container.querySelector("[data-chain-since]")).toBeNull();
  });

  it("leaves the placeholder out once the date read fails", () => {
    since.mockReturnValue(failed as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector(PLACEHOLDER)).toBeNull();
    expect(container.querySelector("[data-chain-since]")).toBeNull();
  });

  it("holds the place before the page hydrates, as the server draws it", () => {
    mockHydrated.mockReturnValue(false);
    // Before hydration the page asks the chain nothing.
    since.mockReturnValue(idle as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector(PLACEHOLDER)).not.toBeNull();
  });

  it("holds the place while the identity read is out", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue(fetching as never);
    since.mockReturnValue(idle as never);
    const { container } = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(container.querySelector(PLACEHOLDER)).not.toBeNull();
  });

  it("holds no place where the chain won't answer", () => {
    since.mockReturnValue(idle as never);
    // An identity that isn't on the chain.
    jest.mocked(useChainIdentityOf).mockReturnValue(settled(null) as never);
    const notOnChain = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(notOnChain.container.querySelector(PLACEHOLDER)).toBeNull();
    notOnChain.unmount();

    // A build that doesn't read the chain, even before hydration.
    jest.mocked(readsChain).mockReturnValue(false);
    mockHydrated.mockReturnValue(false);
    const noGateway = render(
      <ChainSinceLine profile={apiIdentity("northlight")} />
    );
    expect(noGateway.container.querySelector(PLACEHOLDER)).toBeNull();
  });

  it("keeps the header row's order and the slot's box from placeholder to date", () => {
    const profile = {
      ...apiIdentity("northlight"),
      classification: ApiProfileClassification.Pseudonym,
      validator_since: Date.UTC(2026, 10, 20),
    };
    const header = () => (
      <UserPageHeaderName
        profile={profile}
        canEdit={false}
        mainAddress={north.primary}
        level={134}
        profileEnabledAt="2023-01-09T15:20:00.000Z"
        metaAccessory={<ChainSinceLine profile={profile} />}
      />
    );
    const following = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    since.mockReturnValue(fetching as never);
    const { container, rerender } = render(header());
    const site = screen.getByText(/^On 6529\.io since /);
    const validator = screen.getByText(
      "Validator on record since Nov 20, 2026"
    );
    const placeholder = container.querySelector(PLACEHOLDER)!;
    expect(placeholder).not.toBeNull();
    expect(following(site, placeholder)).toBe(true);
    expect(following(placeholder, validator)).toBe(true);
    // The row's text names no chain date until the chain gives one.
    expect(container.textContent).not.toContain("On the 6529 Network since");
    const placeholderBox = placeholder.firstElementChild!.className;

    since.mockReturnValue(settled(north.createdMs) as never);
    rerender(header());
    expect(container.querySelector(PLACEHOLDER)).toBeNull();
    const line = container.querySelector("[data-chain-since]")!;
    expect(line).toHaveTextContent("On the 6529 Network since Nov 13, 2026");
    expect(following(site, line)).toBe(true);
    expect(following(line, validator)).toBe(true);
    // The date takes the placeholder's box: the same meta item, so the
    // same height and the same dot.
    expect(line.firstElementChild!.className).toBe(placeholderBox);
  });
});

describe("IdentityHeaderRing", () => {
  beforeEach(() => {
    mockHydrated.mockReturnValue(true);
    jest.mocked(useChainIdentityOf).mockReturnValue(fetching as never);
    jest.mocked(useIdentityValidators).mockReturnValue(idle as never);
  });

  /** The wide ring's height and the caption's room, as first drawn. */
  const ringOf = () => {
    const { container, unmount } = render(
      <IdentityHeaderRing
        profile={apiIdentity("northlight")}
        name="northlight"
      />
    );
    const ring = {
      height: container
        .querySelector('[data-identity-ring="wide"]')
        ?.getAttribute("height"),
      room: container.querySelector("[data-ring-caption-room]") !== null,
    };
    unmount();
    return ring;
  };

  it("holds room for validator dots and their count only where the site asks the chain", () => {
    jest.mocked(readsChain).mockReturnValue(true);
    const asked = ringOf();
    jest.mocked(readsChain).mockReturnValue(false);
    const notAsked = ringOf();
    expect(asked.room).toBe(true);
    expect(notAsked.room).toBe(false);
    expect(Number(notAsked.height)).toBeLessThan(Number(asked.height));
  });
});
