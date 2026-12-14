import { fireEvent, render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import IdentityNeedsYou from "@/components/user/identity-page/IdentityNeedsYou";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import {
  useChainIdentityOf,
  useIdentityValidators,
  useWaitingApprovals,
  useWalletHoldings,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_HOLDINGS,
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: jest.fn(() => false),
  isIdentityPageXtdhHidden: jest.fn(() => false),
}));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useWalletHoldings: jest.fn(),
  useWaitingApprovals: jest.fn(),
}));

const auth = jest.mocked(useAuth);
const holdings = jest.mocked(useWalletHoldings);
const approvals = jest.mocked(useWaitingApprovals);

beforeEach(() => {
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  holdings.mockReturnValue(settled(NORTH_HOLDINGS) as never);
  approvals.mockReturnValue(
    settled([
      {
        sharedWallet: north.sharedWallet as `0x${string}`,
        sharedHandle: null,
        proposalId: PROPOSAL_ID,
        approvedSoFar: 1,
        amount: "250",
        recipient: {
          kind: "wallet",
          wallet: "0x51a7e3c09b2d4f6a8e1c3b5d7f9a2c4e6b8d0f13",
        },
      },
    ]) as never
  );
});

const PROPOSAL_ID = `0x${"5a".repeat(32)}`;

const approvalWith = (
  amount: string | null,
  recipient:
    | { kind: "wallet"; wallet: `0x${string}` }
    | { kind: "identity" }
    | null,
  approvedSoFar = 1
) =>
  approvals.mockReturnValue(
    settled([
      {
        sharedWallet: north.sharedWallet as `0x${string}`,
        sharedHandle: null,
        proposalId: PROPOSAL_ID,
        approvedSoFar,
        amount,
        recipient,
      },
    ]) as never
  );

describe("IdentityNeedsYou", () => {
  it("names an identity as the recipient, and leaves out an amount it couldn't read", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    approvalWith("250", { kind: "identity" });
    const { unmount } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(
      screen.getByText(
        "A payment of 250.00 $fake6529 from shared wallet 0x8a2f…61b9 to an identity waits for your approval. 1 member has approved so far."
      )
    ).toBeInTheDocument();
    unmount();
    approvalWith(null, { kind: "identity" });
    const { unmount: unmountTo } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(
      screen.getByText(
        "A payment from shared wallet 0x8a2f…61b9 to an identity waits for your approval. 1 member has approved so far."
      )
    ).toBeInTheDocument();
    unmountTo();
    approvalWith("250", null);
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText(
        "A payment of 250.00 $fake6529 from shared wallet 0x8a2f…61b9 waits for your approval. 1 member has approved so far."
      )
    ).toBeInTheDocument();
  });

  it.each([
    [0, ""],
    [1, ". 1 member has approved so far."],
    [2, ". 2 members have approved so far."],
  ])(
    "says how many members have approved so far, and nothing at 0: %i",
    (count, after) => {
      auth.mockReturnValue({
        connectedProfile: apiIdentity("northlight"),
      } as never);
      approvalWith(
        "250",
        {
          kind: "wallet",
          wallet: "0x51a7e3c09b2d4f6a8e1c3b5d7f9a2c4e6b8d0f13",
        },
        count
      );
      render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
      const row = document.querySelectorAll("[data-needs-row]")[1];
      expect(
        row?.querySelector("span, p")?.textContent ?? row?.textContent
      ).toContain(
        `A payment of 250.00 $fake6529 from shared wallet 0x8a2f…61b9 to 0x51a7…0f13 waits for your approval${after}`
      );
      // Never a count of what's needed, as in "1 of 1".
      expect(row?.textContent).not.toMatch(/\d of \d/);
      if (count === 0) {
        expect(row?.textContent).not.toMatch(/approved so far/);
      }
    }
  );

  it("names the shared wallet by its handle when it has one", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    approvals.mockReturnValue(
      settled([
        {
          sharedWallet: north.sharedWallet as `0x${string}`,
          sharedHandle: "harborfund",
          proposalId: PROPOSAL_ID,
          approvedSoFar: 0,
          amount: "250",
          recipient: null,
        },
      ]) as never
    );
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText(
        "A payment of 250.00 $fake6529 from shared wallet harborfund waits for your approval"
      )
    ).toBeInTheDocument();
  });

  it("keeps the payment's row without its amount when it couldn't be read", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    approvals.mockReturnValue(
      settled([
        {
          sharedWallet: north.sharedWallet as `0x${string}`,
          sharedHandle: null,
          proposalId: PROPOSAL_ID,
          approvedSoFar: 1,
          amount: null,
          recipient: null,
        },
      ]) as never
    );
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText(
        "A payment from shared wallet 0x8a2f…61b9 waits for your approval. 1 member has approved so far."
      )
    ).toBeInTheDocument();
  });

  it("lists $fake6529 to claim and a shared wallet's payment on your own identity", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(
      screen.getByRole("heading", { name: "Anything that needs you" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("25.00 $fake6529 waits for 0xa1c4…9f02 to claim")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "A payment of 250.00 $fake6529 from shared wallet 0x8a2f…61b9 to 0x51a7…0f13 waits for your approval. 1 member has approved so far."
      )
    ).toBeInTheDocument();
    // The shipped build has no screen for either: each row says so on
    // its own line, with no button.
    const rows = document.querySelectorAll("[data-needs-row]");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Claim it in the validator app");
    expect(rows[1]).toHaveTextContent("Approve it in the validator app");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("with the Transactions page on, Claim leads there; approvals still go to the validator app", () => {
    jest.mocked(isTransactionsPageOn).mockReturnValue(true);
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    const rows = document.querySelectorAll("[data-needs-row]");
    expect(screen.getByRole("link", { name: "Claim" })).toHaveAttribute(
      "href",
      "/transactions/claim"
    );
    expect(rows[0]?.querySelector("a")).not.toBeNull();
    expect(rows[1]).toHaveTextContent("Approve it in the validator app");
    expect(rows[1]?.querySelector("a")).toBeNull();
    jest.mocked(isTransactionsPageOn).mockReturnValue(false);
  });

  it("shows nothing to a visitor or on someone else's identity, and reads nothing for them", () => {
    auth.mockReturnValue({ connectedProfile: null } as never);
    const { container, rerender } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
    expect(holdings).toHaveBeenLastCalledWith([]);
    expect(approvals).toHaveBeenLastCalledWith([], false);

    auth.mockReturnValue({
      connectedProfile: apiIdentity("quietharbor"),
    } as never);
    rerender(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing on your own identity when nothing waits", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    holdings.mockReturnValue(
      settled(NORTH_HOLDINGS.map((row) => ({ ...row, waiting: "0" }))) as never
    );
    approvals.mockReturnValue(settled([]) as never);
    const { container } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ["the holdings", "holdings"],
    ["the payments", "approvals"],
  ])(
    "says on your own identity when %s couldn't be read, with Try again",
    (_, which) => {
      auth.mockReturnValue({
        connectedProfile: apiIdentity("northlight"),
      } as never);
      const refetch = jest.fn();
      const failed = {
        data: undefined,
        isPending: false,
        isSuccess: false,
        isError: true,
        refetch,
      };
      if (which === "holdings") {
        holdings.mockReturnValue(failed as never);
        approvals.mockReturnValue(settled([]) as never);
      } else {
        holdings.mockReturnValue(
          settled(
            NORTH_HOLDINGS.map((row) => ({ ...row, waiting: "0" }))
          ) as never
        );
        approvals.mockReturnValue(failed as never);
      }
      render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't read what waits for you on the 6529 Network."
      );
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(refetch).toHaveBeenCalledTimes(1);
    }
  );
});
