import { render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import UserPageControl from "@/components/user/identity-page/UserPageControl";
import {
  useChainIdentityOf,
  useIdentityControl,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_CONTROL,
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: () => true,
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useIdentityControl: jest.fn(),
}));

const auth = jest.mocked(useAuth);
const control = jest.mocked(useIdentityControl);

beforeEach(() => {
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  control.mockReturnValue(settled(NORTH_CONTROL) as never);
});

describe("UserPageControl", () => {
  it("shows your own signing rules, recovery, devices and Auto-approve, read-only", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(control).toHaveBeenLastCalledWith(north.principalId);
    expect(
      screen.getByText("Not merged into another identity")
    ).toBeInTheDocument();
    // The fixture's rule: any one of its two wallets signs.
    expect(screen.getByText("Any one of 2 wallets signs")).toBeInTheDocument();
    // Under the policy, seniority changes no wallet: no such line.
    expect(
      screen.queryByText("Wallets that can change your wallets")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("2 of 3 wallets")).not.toBeInTheDocument();
    expect(screen.getByText("Set")).toBeInTheDocument();
    expect(screen.getByText("2 devices act for you")).toBeInTheDocument();
    expect(screen.getByText("On for 1 of 2 devices")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.getByText("Recovery contacts for the identity")
    ).toBeInTheDocument();
  });

  it("names the wallets that can change your wallets while no policy is in force", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        control: {
          ...NORTH_CONTROL.control!,
          decides: true,
          policyInForce: false,
        },
        rules: null,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("Wallets that can change your wallets")
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 3 wallets")).toBeInTheDocument();
    // The next row says who changes your wallets, so this one says only
    // that there are no rules.
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(
      screen.queryByText("None: any one of your wallets signs alone")
    ).not.toBeInTheDocument();
  });

  it("says any one wallet signs alone where neither rules nor the wallets' standing decide", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        control: {
          ...NORTH_CONTROL.control!,
          controlRule: false,
          decides: false,
          policyInForce: false,
        },
        rules: null,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("None: any one of your wallets signs alone")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Wallets that can change your wallets")
    ).not.toBeInTheDocument();
  });

  it.each([
    [{ kind: "all", n: 3 }, "3 wallets sign together"],
    [{ kind: "atLeast", k: 2, n: 3 }, "2 of 3 wallets sign"],
    [{ kind: "any", n: 2 }, "Any one of 2 wallets signs"],
    [{ kind: "all", n: 1 }, "1 wallet signs"],
    [{ kind: "other" }, "Set; see them in the validator app"],
  ])("words the signing rule %j as %s", (signing, words) => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        rules: { signing, recovery: false },
        devices: 1,
        autoApprove: 1,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.getByText("On for 1 of 1 device")).toBeInTheDocument();
  });

  it("says the devices couldn't be read when only that read failed, and keeps the signing rules", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({ ...NORTH_CONTROL, devices: null, autoApprove: null }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.getByText("Any one of 2 wallets signs")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This page couldn't read your devices or their Auto-approve. It asks again in a moment."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("Auto-approve")).not.toBeInTheDocument();
    expect(
      screen.queryByText((text) => text.includes("signing rules"))
    ).not.toBeInTheDocument();
  });

  it("shows a visitor only whether the identity is merged, and reads no control", () => {
    auth.mockReturnValue({ connectedProfile: null } as never);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(control).toHaveBeenLastCalledWith(null);
    expect(
      screen.getByText("Not merged into another identity")
    ).toBeInTheDocument();
    expect(screen.queryByText("Signing rules")).not.toBeInTheDocument();
    expect(screen.queryByText("Recovery code")).not.toBeInTheDocument();
    expect(screen.queryByText("Recovery contacts")).not.toBeInTheDocument();
    expect(screen.getByText("Groups")).toBeInTheDocument();
  });
});
