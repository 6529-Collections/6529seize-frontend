import { render, screen } from "@testing-library/react";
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

  it("says when the identity came onto the chain", () => {
    since.mockReturnValue(settled(north.createdMs) as never);
    render(<ChainSinceLine profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("On the chain since 1 Nov 2026")
    ).toBeInTheDocument();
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
