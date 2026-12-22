import { DELEGATION_ABI } from "@/abis/abis";
import { AuthContext } from "@/components/auth/Auth";
import { PRIMARY_ADDRESS_USE_CASE } from "@/components/delegation/delegation-constants";
import UserPageIdentityStatementsConsolidatedAddressesItem from "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddressesItem";
import {
  DELEGATION_ALL_ADDRESS,
  DELEGATION_CONTRACT,
  NEVER_DATE,
} from "@/constants/constants";
import { act, fireEvent, render, screen } from "@testing-library/react";

jest.useFakeTimers();

const mockCopy = jest.fn();
const mockWrite = jest.fn();

jest.mock("react-use", () => ({
  useCopyToClipboard: () => [null, mockCopy],
}));

jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => true,
}));

jest.mock("wagmi", () => ({
  useWriteContract: () => ({
    writeContract: mockWrite,
    data: undefined,
    isPending: false,
  }),
  useWaitForTransactionReceipt: () => ({
    isLoading: false,
    data: undefined,
    error: undefined,
  }),
}));

function renderComponent(props: any = {}) {
  const wallet = { wallet: "0x1234567890abcdef", display: "Disp", tdh: 0 };
  const onToggleOpen = jest.fn();
  return render(
    <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
      <UserPageIdentityStatementsConsolidatedAddressesItem
        address={wallet}
        primaryAddress={null}
        canEdit={false}
        isOpen={false}
        onToggleOpen={onToggleOpen}
        {...props}
      />
    </AuthContext.Provider>
  );
}

describe("UserPageIdentityStatementsConsolidatedAddressesItem", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (window as any).matchMedia = jest
      .fn()
      .mockImplementation((query: string) => ({
        matches: query === "(any-pointer: coarse)",
        addListener: jest.fn(),
        removeListener: jest.fn(),
      }));
  });

  it("opens wallet links in a new tab without toggling the row", () => {
    const onToggleOpen = jest.fn();
    renderComponent({ onToggleOpen });
    const etherscan = screen.getByRole("link", { name: "Open on Etherscan" });
    const openSea = screen.getByRole("link", { name: "Open on OpenSea" });
    expect(etherscan).toHaveAttribute(
      "href",
      "https://etherscan.io/address/0x1234567890abcdef"
    );
    expect(openSea).toHaveAttribute(
      "href",
      "https://opensea.io/0x1234567890abcdef"
    );
    for (const link of [etherscan, openSea]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      fireEvent.click(link);
    }
    expect(onToggleOpen).not.toHaveBeenCalled();
  });

  it("is collapsed by default", () => {
    renderComponent();
    expect(screen.queryByText(/full address/i)).not.toBeInTheDocument();
  });

  it("calls toggle callback from header and chevron", () => {
    const onToggleOpen = jest.fn();
    renderComponent({ onToggleOpen });

    fireEvent.click(
      screen.getByRole("button", { name: /0x1234…cdef.*Show wallet details/ })
    );
    const chevrons = screen.getAllByRole("button", {
      name: "Show wallet details",
    });
    for (const chevron of chevrons) {
      fireEvent.click(chevron);
    }
    expect(onToggleOpen).toHaveBeenCalledTimes(3);
  });

  it.each(["northlight.eth", ""])(
    "announces the primary wallet with display name '%s'",
    (display) => {
      const wallet = "0x1234567890abcdef";
      renderComponent({
        address: { wallet, display, tdh: 0 },
        primaryAddress: wallet,
      });
      const rowToggle = screen.getByRole("button", {
        name: /Primary.*Show wallet details/,
      });
      expect(rowToggle).toHaveAccessibleName(/0x1234…cdef/);
      if (display) {
        expect(rowToggle).toHaveAccessibleName(/northlight\.eth/);
      }
      for (const chevron of screen.getAllByRole("button", {
        name: "Show wallet details",
      })) {
        expect(chevron).toHaveAccessibleDescription(/Primary/);
        expect(chevron).toHaveAccessibleDescription(/0x1234…cdef/);
      }
    }
  );

  it("shows and copies the full address and ENS name without toggling the row", () => {
    const onToggleOpen = jest.fn();
    const address = {
      wallet: "0x1234567890abcdef",
      display: "northlight.eth",
      tdh: 0,
    };
    renderComponent({ address, isOpen: true, onToggleOpen });

    expect(screen.getByText("0x1234…cdef")).toBeInTheDocument();
    const copyAddress = screen.getByRole("button", {
      name: "Copy full address",
    });
    const copyEns = screen.getByRole("button", { name: "Copy ENS name" });
    expect(copyAddress).toHaveTextContent(address.wallet);
    expect(copyEns).toHaveTextContent(address.display);

    fireEvent.click(copyAddress);
    expect(mockCopy).toHaveBeenLastCalledWith(address.wallet);
    fireEvent.click(copyEns);
    expect(mockCopy).toHaveBeenLastCalledWith(address.display);
    expect(onToggleOpen).not.toHaveBeenCalled();
  });

  it("clears touch feedback when a press does not produce a copy", () => {
    renderComponent({ isOpen: true });
    const copyButton = screen.getByRole("button", {
      name: "Copy full address",
    });

    const pointerDown = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(pointerDown, "pointerType", { value: "touch" });
    fireEvent(copyButton, pointerDown);
    expect(screen.getByText("Copied!")).toBeInTheDocument();
    expect(mockCopy).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1800);
    });

    expect(screen.queryByText("Copied!")).not.toBeInTheDocument();
  });

  it("hides ens block when display is missing", () => {
    renderComponent({
      isOpen: true,
      address: { wallet: "0x1234567890abcdef", display: "", tdh: 0 },
    });

    expect(screen.queryByText(/ens name/i)).not.toBeInTheDocument();
  });

  it("assigns primary address when clicked", () => {
    const onToggleOpen = jest.fn();
    renderComponent({ canEdit: true, onToggleOpen });

    fireEvent.click(screen.getByRole("button", { name: "Set primary" }));

    expect(onToggleOpen).not.toHaveBeenCalled();
    expect(mockWrite).toHaveBeenCalledWith({
      address: DELEGATION_CONTRACT.contract,
      abi: DELEGATION_ABI,
      chainId: DELEGATION_CONTRACT.chain_id,
      functionName: "registerDelegationAddress",
      args: [
        DELEGATION_ALL_ADDRESS,
        "0x1234567890abcdef",
        NEVER_DATE,
        PRIMARY_ADDRESS_USE_CASE.use_case,
        true,
        0,
      ],
    });
  });
});
