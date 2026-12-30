import { renderHook } from "@testing-library/react";
import { useGrantRepWrite } from "@/components/user/rep/new-rep/useGrantRepWrite";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ChainOperationError } from "@/lib/chain-identity/operation";

jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: () => null,
}));

it.each([
  ["NO_WALLET", "wallet"],
  ["OTHER_IDENTITY_WALLET", "wallet"],
  ["WRONG_WALLET", "wallet"],
  ["PROXY_ACTIVE", "save"],
])("a %s refusal is a %s error", (name, field) => {
  const { result } = renderHook(() =>
    useGrantRepWrite({ query: "bob" } as ApiIdentity)
  );
  expect(
    result.current.failureField(
      new ChainOperationError("signer_mismatch", "refused", name)
    )
  ).toBe(field);
});

it("any other failure is a save error", () => {
  const { result } = renderHook(() =>
    useGrantRepWrite({ query: "bob" } as ApiIdentity)
  );
  expect(result.current.failureField(new Error("offline"))).toBe("save");
});
