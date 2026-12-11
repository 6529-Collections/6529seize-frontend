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
    expect(screen.getByText("2 wallets sign together")).toBeInTheDocument();
    expect(screen.getByText("2 of 3 wallets")).toBeInTheDocument();
    expect(screen.getByText("Set")).toBeInTheDocument();
    expect(screen.getByText("2 devices act for you")).toBeInTheDocument();
    expect(screen.getByText("On for 1")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Recovery contacts")).toBeInTheDocument();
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
