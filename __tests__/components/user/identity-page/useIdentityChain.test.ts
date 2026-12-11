import { renderHook } from "@testing-library/react";
import { useIdentityControl } from "@/components/user/identity-page/useIdentityChain";

const mockUseQuery = jest.fn((_options: unknown) => ({ data: undefined }));
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: (options: unknown) => mockUseQuery(options),
}));

type IntervalOf = (query: {
  readonly state: { readonly status: string };
}) => number | false;

it("asks for the signing rules again in a moment after a failed read, and only then", () => {
  renderHook(() => useIdentityControl(`0x${"ab".repeat(32)}`));
  const options = mockUseQuery.mock.calls.at(-1)?.[0] as {
    readonly refetchInterval: IntervalOf;
  };
  expect(options.refetchInterval({ state: { status: "error" } })).toBe(10_000);
  expect(options.refetchInterval({ state: { status: "success" } })).toBe(false);
  expect(options.refetchInterval({ state: { status: "pending" } })).toBe(false);
});
