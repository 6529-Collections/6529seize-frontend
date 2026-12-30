import { chainGateway } from "@/lib/chain-identity/gateway";
import { renderHook } from "@testing-library/react";
import {
  useIdentityControl,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import type { ChainIdentityRead } from "@/lib/identity-page/chainReads";

const mockUseQuery = jest.fn((_options: unknown) => ({ data: undefined }));
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: (options: unknown) => mockUseQuery(options),
}));

type IntervalOf = (query: {
  readonly state: {
    readonly status: string;
    readonly data?: { readonly devices: number | null };
  };
}) => number | false;

it("asks for the signing rules again in a moment after a failed read, and only then", () => {
  renderHook(() => useIdentityControl(`0x${"ab".repeat(32)}`));
  const options = mockUseQuery.mock.calls.at(-1)?.[0] as {
    readonly refetchInterval: IntervalOf;
  };
  expect(options.refetchInterval({ state: { status: "error" } })).toBe(10_000);
  expect(options.refetchInterval({ state: { status: "success" } })).toBe(false);
  expect(options.refetchInterval({ state: { status: "pending" } })).toBe(false);
  // A read whose devices didn't read is asked again too.
  expect(
    options.refetchInterval({
      state: { status: "success", data: { devices: null } },
    })
  ).toBe(10_000);
  expect(
    options.refetchInterval({
      state: { status: "success", data: { devices: 2 } },
    })
  ).toBe(false);
});

it("reads the validators again when another wallet stands for the identity", () => {
  const keyFor = (seat: string | null, fallback: string | null) => {
    renderHook(() =>
      useIdentityValidators({
        principalId: `0x${"ab".repeat(32)}`,
        wallets: [`0x${"11".repeat(20)}`, `0x${"22".repeat(20)}`],
        validatorSeat: seat === null ? null : { account: seat },
        seatDefault: fallback === null ? null : { account: fallback },
      } as unknown as ChainIdentityRead)
    );
    return JSON.stringify(
      (mockUseQuery.mock.calls.at(-1)?.[0] as { queryKey: unknown }).queryKey
    );
  };
  const first = keyFor(`0x${"11".repeat(20)}`, null);
  expect(keyFor(`0x${"11".repeat(20)}`, null)).toBe(first);
  expect(keyFor(`0x${"22".repeat(20)}`, null)).not.toBe(first);
  // With none named, the one that stands for it by default.
  const unnamed = keyFor(null, `0x${"11".repeat(20)}`);
  expect(unnamed).not.toBe(first);
  expect(keyFor(null, `0x${"22".repeat(20)}`)).not.toBe(unnamed);
});

it("starts the validator request only for a live query and still asks for head", async () => {
  const principal = "0x" + "ac".repeat(32);
  const unavailable = new Error("temporarily unavailable");
  const read = jest
    .spyOn(chainGateway, "getIdentityValidators")
    .mockRejectedValue(unavailable);
  try {
    renderHook(() => useIdentityValidators(null, principal));
    const { queryFn } = mockUseQuery.mock.calls.at(-1)?.[0] as {
      queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
    };
    const cancelled = new AbortController();
    const first = queryFn({ signal: cancelled.signal });
    cancelled.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(read).not.toHaveBeenCalled();

    const { signal } = new AbortController();
    await expect(queryFn({ signal })).rejects.toBe(unavailable);
    expect(read).toHaveBeenCalledWith(principal, signal, "head");
  } finally {
    read.mockRestore();
  }
});
