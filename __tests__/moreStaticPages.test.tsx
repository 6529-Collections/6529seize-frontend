import GradientsPage from "@/app/6529-gradient/page";
import DisputeResolution from "@/app/dispute-resolution/page";
import PlansPage from "@/app/emma/plans/page";
import MemeLabCollectionPage from "@/app/meme-lab/collection/[collection]/page";
import NotFoundPage from "@/app/not-found";
import { AuthContext } from "@/components/auth/Auth";
import MemeLabCollection from "@/components/memelab/MemeLabCollection";
import { cleanup, render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import React, { useMemo } from "react";

jest.mock("next/dynamic", () => () => {
  const MockDynamicComponent = () => <div data-testid="dynamic" />;
  MockDynamicComponent.displayName = "MockDynamicComponent";
  return MockDynamicComponent;
});
jest.mock("@/components/6529Gradient/6529Gradient", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="gradient" />),
}));
jest.mock("@/components/memelab/MemeLabCollection", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="meme-lab-collection" />),
}));
jest.mock(
  "@/components/distribution-plan-tool/wrapper/DistributionPlanToolWrapper",
  () =>
    function MockDistributionPlanToolWrapper({ children }: any) {
      return <div data-testid="wrapper">{children}</div>;
    }
);
jest.mock(
  "@/components/distribution-plan-tool/plans/DistributionPlanToolPlans",
  () =>
    function MockDistributionPlanToolPlans() {
      return <div data-testid="plans" />;
    }
);
jest.mock(
  "@/components/distribution-plan-tool/create-plan/DistributionPlanToolCreatePlan",
  () =>
    function MockDistributionPlanToolCreatePlan() {
      return <div data-testid="create" />;
    }
);
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
}));

const TestProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const setTitle = jest.fn();
  const authContextValue = useMemo(() => ({ setTitle }), [setTitle]);
  return (
    <AuthContext.Provider value={authContextValue as any}>
      {children}
    </AuthContext.Provider>
  );
};

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: jest.fn(),
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("additional static pages", () => {
  beforeEach(() => {
    (useRouter as jest.Mock).mockReturnValue({
      back: jest.fn(),
      push: jest.fn(),
    });
  });
  afterEach(() => {
    cleanup();
    jest.clearAllMocks();
  });
  it("renders 404 not-found page with proper content", async () => {
    render(
      <TestProvider>
        <NotFoundPage />
      </TestProvider>
    );

    // Check for main error message
    expect(screen.getByText(/404 \| PAGE NOT FOUND/i)).toBeInTheDocument();

    // Check for visual elements
    expect(
      screen.getAllByAltText("").map((img) => img.getAttribute("src"))
    ).toEqual(["/SummerGlasses.svg", "/emojis/sgt_flushed.webp"]);
  });

  it("renders dispute resolution page with legal content", () => {
    render(
      <TestProvider>
        <DisputeResolution />
      </TestProvider>
    );

    // Check for main heading
    expect(
      screen.getByRole("heading", { name: /dispute resolution/i })
    ).toBeInTheDocument();

    // Check for key legal content
    expect(
      screen.getByText(/JAMS, an arbitration organization/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Manhattan County/i)).toBeInTheDocument();

    // Check for back link to Terms of Service
    const backLink = screen.getByRole("link", {
      name: /back to terms of service/i,
    });
    expect(backLink).toBeInTheDocument();
  });

  it("renders gradients page with dynamic component", () => {
    const { container } = render(
      <TestProvider>
        <GradientsPage />
      </TestProvider>
    );

    // Verify the gradient component is rendered
    expect(screen.getByTestId("gradient")).toBeInTheDocument();

    // Verify the page structure
    const mainElement = container.firstElementChild;
    expect(mainElement).toBeInTheDocument();
    expect(mainElement).toHaveClass("main");
  });

  it("renders EMMA plans page with distribution tool components", () => {
    render(
      <TestProvider>
        <PlansPage />
      </TestProvider>
    );

    // Check for main heading
    expect(screen.getByRole("heading", { name: /EMMA/i })).toBeInTheDocument();

    // Check for description
    expect(
      screen.getByText(/The Seize distribution plan tool/i)
    ).toBeInTheDocument();

    // Verify mocked components are rendered
    expect(screen.getByTestId("wrapper")).toBeInTheDocument();
    expect(screen.getByTestId("plans")).toBeInTheDocument();
    expect(screen.getByTestId("create")).toBeInTheDocument();
  });

  it("renders MemeLabCollection with properly formatted collectionName", async () => {
    const Page = await MemeLabCollectionPage({
      params: Promise.resolve({ collection: "test-collection" }),
    });

    const { container } = render(Page);

    // Verify the component was called with the correct props
    const mockMemeLabCollection = MemeLabCollection as jest.Mock;
    expect(mockMemeLabCollection).toHaveBeenCalledTimes(1);

    // Check the first argument (props)
    const callArgs = mockMemeLabCollection.mock.calls[0];
    expect(callArgs[0]).toEqual({
      collectionName: "test collection",
      initialSort: null,
      initialSortDirection: null,
      locale: "en-US",
    });

    // Verify the mocked component renders
    expect(screen.getByTestId("meme-lab-collection")).toBeInTheDocument();

    // Verify the page structure
    const mainElement = container.firstElementChild;
    expect(mainElement).toBeInTheDocument();
    expect(mainElement).toHaveClass("main");
  });

  it.each([
    [{ locale: "es-ES" }, "es-ES"],
    [{}, "en-US"],
  ])(
    "declares the language of the collection content for search params %j",
    async (searchParams, lang) => {
      const Page = await MemeLabCollectionPage({
        params: Promise.resolve({ collection: "test-collection" }),
        searchParams: Promise.resolve(searchParams),
      });

      const { container } = render(Page);

      expect(container.firstElementChild).toHaveAttribute("lang", lang);
    }
  );

  it("handles different collection name formats correctly", async () => {
    const Page = await MemeLabCollectionPage({
      params: Promise.resolve({ collection: "multi-word-collection-name" }),
    });

    render(Page);

    const mockMemeLabCollection = MemeLabCollection as jest.Mock;

    // Check the first argument (props)
    const callArgs = mockMemeLabCollection.mock.calls[0];
    expect(callArgs[0]).toEqual({
      collectionName: "multi word collection name",
      initialSort: null,
      initialSortDirection: null,
      locale: "en-US",
    });
  });
});
