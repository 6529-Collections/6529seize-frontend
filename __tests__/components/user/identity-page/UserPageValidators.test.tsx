import { render, screen, within } from "@testing-library/react";
import UserPageValidators from "@/components/user/identity-page/UserPageValidators";
import {
  readsChain,
  useChainIdentityOf,
  useIdentityValidators,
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
}));

const identityOf = jest.mocked(useChainIdentityOf);
const validatorsOf = jest.mocked(useIdentityValidators);

describe("UserPageValidators", () => {
  beforeEach(() => {
    jest.mocked(readsChain).mockReturnValue(true);
  });

  it("shows the count, the wallet that stands for the identity and each validator", () => {
    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    render(<UserPageValidators profile={apiIdentity("northlight")} />);

    expect(
      screen.getByText("northlight runs 2 validators on the 6529 Network.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The wallet that stands for northlight on the 6529 Network"
      )
    ).toBeInTheDocument();
    expect(screen.getByText("0xa1c4…9f02")).toBeInTheDocument();
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("9f3a2c71")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("50%")).toBeInTheDocument();
    expect(within(table).getByText("Named on")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("Fri 20 Nov 2026")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("c7d2e9a4")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Tue 1 Dec 2026")).toBeInTheDocument();
    // The tab's heading carries no validator mark of its own.
    expect(
      screen.getByRole("heading", { name: "Validators", level: 2 })
    ).toBeInTheDocument();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
  });

  it("marks validating today, awards and days as Coming", () => {
    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    const { container } = render(
      <UserPageValidators profile={apiIdentity("northlight")} />
    );
    expect(container.querySelectorAll("[data-coming]")).toHaveLength(3);
    expect(screen.getByText("Validating today")).toBeInTheDocument();
  });

  it("says plainly when the identity runs none", () => {
    identityOf.mockReturnValue(settled(chainIdentity("quietharbor")) as never);
    validatorsOf.mockReturnValue(
      settled({ standsFor: null, validators: [] }) as never
    );
    render(<UserPageValidators profile={apiIdentity("quietharbor")} />);
    expect(
      screen.getByText("quietharbor runs no validator on the 6529 Network.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
  });

  it("says when the identity isn't on the 6529 chain, and when the build reads no chain", () => {
    identityOf.mockReturnValue(settled(null) as never);
    validatorsOf.mockReturnValue(settled(undefined) as never);
    const { rerender } = render(
      <UserPageValidators profile={apiIdentity("quietharbor")} />
    );
    expect(
      screen.getByText("quietharbor has no identity on the 6529 Network yet.")
    ).toBeInTheDocument();
    jest.mocked(readsChain).mockReturnValue(false);
    rerender(<UserPageValidators profile={apiIdentity("quietharbor")} />);
    expect(
      screen.getByText("This site doesn't read the 6529 Network yet.")
    ).toBeInTheDocument();
  });

  it("offers Try again when the read fails", () => {
    const failed = { ...settled(undefined), isError: true, isSuccess: false };
    identityOf.mockReturnValue(failed as never);
    validatorsOf.mockReturnValue(settled(undefined) as never);
    render(<UserPageValidators profile={apiIdentity("northlight")} />);
    screen.getByRole("button", { name: "Try again" }).click();
    expect(failed.refetch).toHaveBeenCalled();
  });
});
