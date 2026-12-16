import { render, screen } from "@testing-library/react";
import IdentityMade from "@/components/user/identity-page/IdentityMade";
import {
  readsChain,
  useChainIdentityOf,
  useIdentityValidators,
  useMade,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: jest.fn(() => true),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useMade: jest.fn(),
}));

const identityOf = jest.mocked(useChainIdentityOf);
const made = jest.mocked(useMade);

describe("IdentityMade", () => {
  beforeEach(() => {
    jest.mocked(readsChain).mockReturnValue(true);
    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    jest
      .mocked(useIdentityValidators)
      .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  });

  it("counts the works and collections made on the chain, in plain words", () => {
    made.mockReturnValue(settled({ works: 1, collections: 1 }) as never);
    const { rerender } = render(
      <IdentityMade profile={apiIdentity("northlight")} />
    );
    expect(
      screen.getByRole("heading", { name: "Made on the 6529 Network" })
    ).toBeInTheDocument();
    expect(screen.getByText("1 work in 1 collection")).toBeInTheDocument();

    made.mockReturnValue(settled({ works: 12, collections: 3 }) as never);
    rerender(<IdentityMade profile={apiIdentity("northlight")} />);
    expect(screen.getByText("12 works in 3 collections")).toBeInTheDocument();
  });

  it("says when nothing is made yet", () => {
    made.mockReturnValue(settled({ works: 0, collections: 0 }) as never);
    render(<IdentityMade profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("Nothing made on the 6529 Network yet.")
    ).toBeInTheDocument();
  });

  it("shows nothing for an identity not on the chain, or when the build reads no chain", () => {
    made.mockReturnValue(settled(undefined) as never);
    identityOf.mockReturnValue(settled(null) as never);
    const { container, rerender } = render(
      <IdentityMade profile={apiIdentity("quietharbor")} />
    );
    expect(container).toBeEmptyDOMElement();

    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    jest.mocked(readsChain).mockReturnValue(false);
    rerender(<IdentityMade profile={apiIdentity("northlight")} />);
    expect(container).toBeEmptyDOMElement();
  });
});
