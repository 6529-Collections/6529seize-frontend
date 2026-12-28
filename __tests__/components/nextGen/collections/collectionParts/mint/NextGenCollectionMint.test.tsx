import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { render, screen, waitFor } from "@testing-library/react";
import NextGenCollectionMint from "@/components/nextGen/collections/collectionParts/mint/NextGenCollectionMint";
import { useReadContract } from "wagmi";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";

const mockReplace = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: jest.fn(() => ({
    hideNftPurchasing: false,
    shouldRedirect: false,
  })),
}));

const MockNextGenMint = jest.fn((props: any) => (
  <div data-testid="mint-props">
    {props.mint_price}:{props.burn_amount}
  </div>
));

jest.mock(
  "@/components/nextGen/collections/collectionParts/mint/NextGenMint",
  () => ({
    __esModule: true,
    default: (props: any) => MockNextGenMint(props),
  })
);

jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionHeader",
  () => ({
    __esModule: true,
    default: () => <div data-testid="collection-header" />,
    NextGenBackToCollectionPageLink: () => <div data-testid="back-link" />,
  })
);

jest.mock("wagmi", () => ({ useReadContract: jest.fn() }));

const readMock = useReadContract as jest.Mock;

const collection = { id: 1, name: "My Collection" } as any;

let callIndex: number;

beforeEach(() => {
  jest.clearAllMocks();
  callIndex = 0;
  jest.mocked(useNftPurchasingVisibility).mockReturnValue({
    hideNftPurchasing: false,
    shouldRedirect: false,
    reservesNftPurchasingSpace: false,
  });
});

function setupBurnAndPrice(burnData: any, priceData: any) {
  readMock.mockImplementation(() => {
    return callIndex++ % 2 === 0 ? burnData : priceData;
  });
  render(<NextGenCollectionMint collection={collection} />);
}

describe("NextGenCollectionMint", () => {
  it("reports loading and read failures in the page language without mounting mint actions", () => {
    readMock.mockReturnValue({ isLoading: true });
    const section = () => (
      <RouteLanguageContext.Provider value="fr-FR">
        <NextGenCollectionMint collection={collection} />
      </RouteLanguageContext.Provider>
    );
    const { rerender } = render(section());
    expect(
      screen.getByRole("status", { name: "Chargement des détails du mint" })
    ).toBeInTheDocument();
    readMock.mockReturnValue({ isError: true });
    rerender(section());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Les détails de la frappe n'ont pas pu être chargés."
    );
    expect(MockNextGenMint).not.toHaveBeenCalled();
  });

  it("redirects restricted iOS without calling contract hooks or mounting mint UI", () => {
    jest.mocked(useNftPurchasingVisibility).mockReturnValue({
      hideNftPurchasing: true,
      shouldRedirect: true,
      reservesNftPurchasingSpace: false,
    });
    const { container } = render(
      <NextGenCollectionMint collection={collection} />
    );
    expect(container).toBeEmptyDOMElement();
    expect(readMock).not.toHaveBeenCalled();
    expect(MockNextGenMint).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith(
      "/nextgen/collection/my-collection"
    );
  });
  it("renders mint component with parsed values", async () => {
    setupBurnAndPrice(
      { data: "10", isSuccess: true },
      { data: "5", isSuccess: true }
    );
    await waitFor(() => {
      expect(MockNextGenMint).toHaveBeenLastCalledWith(
        expect.objectContaining({ burn_amount: 10, mint_price: 5n, collection })
      );
    });
    expect(screen.getByTestId("mint-props").textContent).toBe("5:10");
  });

  it("passes the on-chain mint price as an exact bigint", async () => {
    const price = 12345678901234567891n;
    setupBurnAndPrice(
      { data: BigInt(2), isSuccess: true },
      { data: price, isSuccess: true }
    );
    await waitFor(() => {
      expect(MockNextGenMint).toHaveBeenLastCalledWith(
        expect.objectContaining({ burn_amount: 2, mint_price: price })
      );
    });
    // A Number round trip would have rounded this to 12345678901234567000n.
    expect(MockNextGenMint.mock.lastCall?.[0].mint_price).toBe(price);
  });

  it("keeps a decimal string price exact and rejects negative or fractional values", async () => {
    setupBurnAndPrice(
      { data: "1", isSuccess: true },
      { data: "10000000000000001", isSuccess: true }
    );
    await waitFor(() => {
      expect(MockNextGenMint.mock.lastCall?.[0].mint_price).toBe(
        10000000000000001n
      );
    });
  });

  it.each([-5n, "-5", "1.5", Number.NaN, 1.5, null])(
    "treats %p as a zero mint price",
    async (data) => {
      setupBurnAndPrice(
        { data: "1", isSuccess: true },
        { data, isSuccess: true }
      );
      await waitFor(() => {
        expect(MockNextGenMint.mock.lastCall?.[0].mint_price).toBe(0n);
      });
    }
  );

  it("skips rendering when data not loaded", () => {
    setupBurnAndPrice(
      { data: "2", isSuccess: true },
      { data: undefined, isSuccess: false }
    );
    expect(screen.queryByTestId("mint-props")).toBeNull();
  });

  it("falls back to 0 when price not numeric", async () => {
    setupBurnAndPrice(
      { data: "3", isSuccess: true },
      { data: "abc", isSuccess: true }
    );
    await waitFor(() => {
      expect(MockNextGenMint).toHaveBeenLastCalledWith(
        expect.objectContaining({ burn_amount: 3, mint_price: 0n })
      );
    });
    expect(screen.getByTestId("mint-props").textContent).toBe("0:3");
  });

  it("renders refreshed contract values without an effect-lagged frame", () => {
    let burnResult = { data: "10", isSuccess: true };
    let priceResult = { data: "5", isSuccess: true };
    readMock.mockImplementation(({ functionName }) =>
      functionName === "burnAmount" ? burnResult : priceResult
    );

    const { rerender } = render(
      <NextGenCollectionMint collection={collection} />
    );
    expect(screen.getByTestId("mint-props")).toHaveTextContent("5:10");

    burnResult = { data: "12", isSuccess: true };
    priceResult = { data: "7", isSuccess: true };
    rerender(<NextGenCollectionMint collection={collection} />);

    expect(screen.getByTestId("mint-props")).toHaveTextContent("7:12");
  });
});
