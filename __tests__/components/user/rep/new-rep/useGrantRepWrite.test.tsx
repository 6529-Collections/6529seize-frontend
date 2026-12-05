import { renderHook } from "@testing-library/react";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import { useGrantRepWrite } from "@/components/user/rep/new-rep/useGrantRepWrite";

jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(async () => undefined),
}));

const profile = { query: "rated_one", handle: "rated_one" } as never;

beforeEach(() => jest.clearAllMocks());

it("adds when the rating is final to a 6529 Network save", () => {
  jest.mocked(useChainRatingWriter).mockReturnValue(jest.fn());
  const { result } = renderHook(() => useGrantRepWrite(profile));
  expect(result.current.savedToast).toEqual({
    description:
      "It's on the 6529 Network now and final in about 15 minutes. 6529.io can take a little longer to show it.",
    autoClose: 8_000,
  });
});

it("adds nothing to 6529.io's own save", () => {
  jest.mocked(useChainRatingWriter).mockReturnValue(null);
  const { result } = renderHook(() => useGrantRepWrite(profile));
  expect(result.current.savedToast).toEqual({});
});
