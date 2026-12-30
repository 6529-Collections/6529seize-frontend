import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PublicClient } from "viem";
import ProfileRegistrations from "@/app/provenance/governance/_components/ProfileRegistrations";
import { registryPins } from "@/lib/provenance-core/config/registries";
import { readOverview } from "@/lib/provenance-core/registry";
import { makeClient } from "@/lib/provenance-governance/browserClient";

// The endpoint stays real; only the client it would build is a stand-in.
jest.mock("@/lib/provenance-governance/browserClient", () => ({
  ...jest.requireActual("@/lib/provenance-governance/browserClient"),
  makeClient: jest.fn(() => ({ stands: "for the source client" })),
}));
jest.mock("@/lib/provenance-core/registry", () => ({
  readOverview: jest.fn(async () => ({})),
  readRegistrations: jest.fn(async () => ({})),
}));
jest.mock("@/lib/provenance-site/registrations", () => ({
  registrationPlan: () => ({
    actions: [],
    counts: { canonicalizations: 0, recordTypes: 0, schemas: 0 },
    conflicts: [],
  }),
}));

describe("ProfileRegistrations", () => {
  it("reads the registrations to copy from the Museum's mainnet registry through mainnet's public endpoint", async () => {
    const user = userEvent.setup();
    const target = registryPins[1]!;
    const targetClient = {
      stands: "for the target client",
    } as unknown as PublicClient;
    const onAdd = jest.fn();
    render(
      <ProfileRegistrations pin={target} client={targetClient} onAdd={onAdd} />
    );

    await user.click(
      screen.getByRole("button", { name: "Add the profile registrations" })
    );
    await screen.findByText(
      "This registry already holds every registration the Museum's registry holds."
    );

    expect(makeClient).toHaveBeenCalledTimes(1);
    expect(makeClient).toHaveBeenCalledWith(
      1,
      "https://ethereum-rpc.publicnode.com"
    );
    const sourceClient = jest.mocked(makeClient).mock.results[0]!.value;
    expect(readOverview).toHaveBeenCalledWith(
      sourceClient,
      "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707",
      { chainId: 1 }
    );
    expect(readOverview).toHaveBeenCalledWith(targetClient, target.registry, {
      chainId: 11155111,
    });
    expect(onAdd).not.toHaveBeenCalled();
  });
});
