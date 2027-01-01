import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import ChainIdentityHandle from "@/components/chain-identity/ChainIdentityHandle";
import { chainGateway } from "@/lib/chain-identity/gateway";

jest.mock("react-use", () => {
  const React = require("react") as typeof import("react");
  return {
    useDebounce(fn: () => void, _ms: number, deps: readonly unknown[]) {
      React.useEffect(fn, deps);
      return [() => true, () => undefined];
    },
  };
});

let mockRuleVersion: number | null = 20;

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  useChainRuleVersion: () => mockRuleVersion,
}));

jest.mock("@/components/chain-identity/useChainAction", () => ({
  useChainAction: () => ({
    busy: false,
    state: { kind: "idle" },
    prepare: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
  }),
}));

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: {
    getHandle: jest.fn(),
  },
}));

const WALLET = "0x00000000000000000000000000000000000000aa" as Hex;
const PRINCIPAL = ("0x" + "11".repeat(32)) as Hex;
const CONFIG = {} as Config;

function renderHandleForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ChainIdentityHandle
        wallet={WALLET}
        config={CONFIG}
        principalId={PRINCIPAL}
        currentHandle={null}
        claim={null}
        onChanged={jest.fn()}
      />
    </QueryClientProvider>
  );
}

describe("ChainIdentityHandle over-length input handling (#5776)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRuleVersion = 20;
  });

  it("keeps a pasted 17-character regular handle and marks it invalid instead of truncating", async () => {
    const user = userEvent.setup();
    renderHandleForm();

    const input = screen.getByLabelText(/new handle/i);
    await user.click(input);
    await user.paste("abcdefghijklmnopq");

    expect(input).toHaveValue("abcdefghijklmnopq");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /claim handle/i })).toBeDisabled();
    expect(chainGateway.getHandle).not.toHaveBeenCalled();
  });

  it("keeps a pasted 16-character T- handle under Rule 21 and marks it invalid", async () => {
    mockRuleVersion = 21;
    const user = userEvent.setup();
    renderHandleForm();

    const input = screen.getByLabelText(/new handle/i);
    await user.click(input);
    await user.paste("T-abcdefghijklmn");

    expect(input).toHaveValue("T-abcdefghijklmn");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /claim handle/i })).toBeDisabled();
    expect(chainGateway.getHandle).not.toHaveBeenCalled();
  });

  it("still checks and enables a valid 15-character T- handle under Rule 21", async () => {
    mockRuleVersion = 21;
    (chainGateway.getHandle as jest.Mock).mockResolvedValue({
      handle: "t-abcdefghijklm",
      available: true,
      status: "free",
      claimable: true,
    });

    const user = userEvent.setup();
    renderHandleForm();

    const input = screen.getByLabelText(/new handle/i);
    await user.click(input);
    await user.paste("T-abcdefghijklm");

    expect(input).toHaveValue("T-abcdefghijklm");
    expect(input).toHaveAttribute("aria-invalid", "false");

    await waitFor(
      () => {
        expect(chainGateway.getHandle).toHaveBeenCalledWith(
          "t-abcdefghijklm",
          expect.anything(),
          PRINCIPAL
        );
      },
      { timeout: 2500 }
    );
    await waitFor(
      () => {
        expect(
          screen.getByRole("button", { name: /claim handle/i })
        ).toBeEnabled();
      },
      { timeout: 2500 }
    );
  });
});
