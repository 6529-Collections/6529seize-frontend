import RecipientSelector from "@/components/common/RecipientSelector";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useIdentity } from "@/hooks/useIdentity";
import { getUserProfile } from "@/helpers/server.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

const alice = "0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed";
const aliceChecksummed = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const other = "0xfb6916095ca1df60bb79ce92ce3ea74c37c5d359";
const otherChecksummed = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";
const stranger = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const strangerChecksummed = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

// What GET /identities returns for the search, and the result built from it.
const aliceIdentity = {
  id: "alice",
  chain_id: null,
  handle: "alice",
  normalised_handle: "alice",
  primary_wallet: alice,
  consolidation_key: `${alice}-${other}`,
  display: "alice.eth",
  level: 3,
  tdh: 10,
  cic: 1,
  pfp: null,
} as ApiIdentity;
const aliceResult: CommunityMemberMinimal = {
  profile_id: "alice",
  chain_id: null,
  handle: "alice",
  normalised_handle: "alice",
  wallet: alice,
  primary_wallet: alice,
  display: "alice",
  level: 3,
  tdh: 10,
  cic_rating: 1,
  pfp: null,
};

const mockEnsAddress = jest.fn();

jest.mock("wagmi", () => ({
  useEnsAddress: (parameters: { name?: string; chainId: number }) =>
    mockEnsAddress(parameters),
}));
jest.mock("@/hooks/useDebouncedValue", () => ({
  useDebouncedValue: <T,>(value: T) => value,
}));
jest.mock("@/hooks/useIdentity", () => ({ useIdentity: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/helpers/server.helpers", () => ({ getUserProfile: jest.fn() }));
jest.mock("@/components/nft-transfer/TransferModalPfp", () => () => null);

function Harness({
  onProfile,
  onWallet,
}: {
  readonly onProfile: jest.Mock;
  readonly onWallet: jest.Mock;
}) {
  const [profile, setProfile] = useState<CommunityMemberMinimal | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  return (
    <RecipientSelector
      open
      selectedProfile={profile}
      selectedWallet={wallet}
      onProfileSelect={(next) => {
        onProfile(next);
        setProfile(next);
      }}
      onWalletSelect={(next) => {
        onWallet(next);
        setWallet(next);
      }}
    />
  );
}

async function search(value: string) {
  const onProfile = jest.fn();
  const onWallet = jest.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <Harness onProfile={onProfile} onWallet={onWallet} />
    </QueryClientProvider>
  );
  await act(async () => {
    fireEvent.change(screen.getByRole("textbox", { name: "Recipient" }), {
      target: { value },
    });
  });
  await screen.findAllByText(/alice/);
  return { onProfile, onWallet };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(commonApiFetch).mockResolvedValue([aliceIdentity]);
  jest.mocked(useIdentity).mockImplementation(({ handleOrWallet }) => ({
    profile: handleOrWallet
      ? ({
          id: "alice",
          wallets: [
            { wallet: other, display: "alice.eth", tdh: 0 },
            { wallet: alice, display: "alice-vault", tdh: 0 },
          ],
        } as unknown as ApiIdentity)
      : null,
    isLoading: false,
  }));
});

it("auto-selects an ENS result only when the name resolves to its wallet", async () => {
  mockEnsAddress.mockReturnValue({
    data: aliceChecksummed,
    isLoading: false,
    isError: false,
  });
  const { onProfile, onWallet } = await search("Alice.eth");

  expect(mockEnsAddress).toHaveBeenCalledWith({
    name: "alice.eth",
    chainId: 1,
  });
  expect(onProfile).toHaveBeenCalledWith(aliceResult);
  // The resolved wallet is chosen, not the wallet whose label matches.
  expect(onWallet).toHaveBeenLastCalledWith(alice);
  expect(onWallet).not.toHaveBeenCalledWith(other);
});

it("auto-selects the resolved wallet when it is another wallet of the same profile", async () => {
  mockEnsAddress.mockReturnValue({
    data: otherChecksummed,
    isLoading: false,
    isError: false,
  });
  const { onProfile, onWallet } = await search("alice.eth");

  expect(onProfile).toHaveBeenCalledWith(aliceResult);
  expect(onWallet).toHaveBeenLastCalledWith(other);
  expect(onWallet).not.toHaveBeenCalledWith(alice);
});

it.each([
  [
    "resolves to an address outside the profile",
    { data: stranger, isLoading: false, isError: false },
    `alice.eth resolves on Ethereum to ${strangerChecksummed}, which is not a wallet of the results below.`,
  ],
  [
    "does not resolve",
    { data: null, isLoading: false, isError: false },
    "alice.eth does not resolve on Ethereum.",
  ],
  [
    "cannot be checked right now",
    { data: undefined, isLoading: false, isError: true },
    "alice.eth could not be checked on Ethereum right now, so nothing was selected.",
  ],
])(
  "does not auto-select when the name %s, and says so",
  async (_label, ensState, message) => {
    mockEnsAddress.mockReturnValue(ensState);
    const { onProfile, onWallet } = await search("alice.eth");

    expect(onProfile).not.toHaveBeenCalled();
    expect(onWallet).not.toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent(message);
    expect(screen.getByText(aliceChecksummed)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /alice/ }));
    expect(onProfile).toHaveBeenCalledWith(aliceResult);
  }
);

it("waits for the lookup before selecting anything", async () => {
  mockEnsAddress.mockReturnValue({
    data: undefined,
    isLoading: true,
    isError: false,
  });
  const { onProfile } = await search("alice.eth");

  expect(onProfile).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("keeps exact address search auto-selection unchanged", async () => {
  mockEnsAddress.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  });
  const { onProfile, onWallet } = await search(alice);

  expect(mockEnsAddress).toHaveBeenLastCalledWith({
    name: undefined,
    chainId: 1,
  });
  expect(commonApiFetch).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: "identities",
      params: { search: alice, limit: "10" },
    })
  );
  expect(onProfile).toHaveBeenCalledWith({
    ...aliceResult,
    display: "alice.eth",
  });
  expect(onWallet).toHaveBeenLastCalledWith(alice);
});

it("auto-selects an exact address that is not the identity's main wallet", async () => {
  mockEnsAddress.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  });
  const { onProfile, onWallet } = await search(otherChecksummed);

  expect(onProfile).toHaveBeenCalledWith({
    ...aliceResult,
    display: "alice.eth",
    wallet: other,
  });
  expect(onWallet).toHaveBeenLastCalledWith(other);
});

it("does not select an identity that does not own the searched address", async () => {
  mockEnsAddress.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  });
  // The search answers with an identity that has no such wallet, so the
  // address is looked up on its own.
  jest.mocked(getUserProfile).mockResolvedValue({
    id: null,
    handle: null,
    normalised_handle: null,
    primary_wallet: stranger,
    display: "not-alice.eth",
    level: 0,
    tdh: 0,
    cic: 0,
    pfp: null,
  } as ApiIdentity);
  const { onProfile } = await search(stranger);

  expect(getUserProfile).toHaveBeenCalledWith({ user: stranger, headers: {} });
  expect(onProfile).toHaveBeenCalledWith(
    expect.objectContaining({ profile_id: null, wallet: stranger })
  );
  expect(onProfile).not.toHaveBeenCalledWith(
    expect.objectContaining({ profile_id: "alice" })
  );
});

it("keeps handle search as an explicit pick", async () => {
  mockEnsAddress.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  });
  const { onProfile } = await search("alice");
  const summary = await screen.findByText("Found 1 result");
  expect(summary).toHaveAttribute("aria-live", "polite");
  expect(summary).toHaveAttribute("aria-atomic", "true");
  expect(summary).toHaveAttribute("aria-busy", "false");

  expect(onProfile).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.queryByText(aliceChecksummed)).not.toBeInTheDocument();
});
