import { render, renderHook, screen } from "@testing-library/react";
import { useMintCountdownState } from "@/hooks/useMintCountdownState";
import { Time } from "@/helpers/time";
import NowMintingCountdown from "@/components/home/now-minting/NowMintingCountdown";

let mockIsIos = false;

jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({ country: "US" }),
}));

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: mockIsIos }),
}));

jest.mock("@/hooks/useManifoldClaim", () => ({
  ManifoldClaimStatus: {
    UPCOMING: "upcoming",
    ACTIVE: "active",
    ENDED: "ended",
  },
  ManifoldPhase: {
    ALLOWLIST: "Allowlist",
    PUBLIC: "Public Phase",
  },
  useManifoldClaim: jest.fn(),
}));

const { useManifoldClaim, ManifoldClaimStatus, ManifoldPhase } =
  jest.requireMock("@/hooks/useManifoldClaim") as {
    useManifoldClaim: jest.Mock;
    ManifoldClaimStatus: {
      UPCOMING: "upcoming";
      ACTIVE: "active";
      ENDED: "ended";
    };
    ManifoldPhase: {
      ALLOWLIST: "Allowlist";
      PUBLIC: "Public Phase";
    };
  };

beforeEach(() => {
  mockIsIos = false;
  jest.spyOn(Date, "now").mockReturnValue(150 * 1000);
});

afterEach(() => {
  jest.restoreAllMocks();
  useManifoldClaim.mockReset();
});

test("shows the next meme phase countdown after an allowlist phase ends", () => {
  useManifoldClaim.mockReturnValue({
    claim: {
      status: ManifoldClaimStatus.ENDED,
      phase: ManifoldPhase.ALLOWLIST,
      startDate: 100,
      endDate: 140,
      isSoldOut: false,
      isFinalized: true,
      isDropComplete: false,
      nextMemePhase: {
        id: "1",
        name: "Phase 1 (Allowlist)",
        type: ManifoldPhase.ALLOWLIST,
        start: Time.seconds(200),
        end: Time.seconds(300),
      },
    },
  });

  const { result } = renderHook(() =>
    useMintCountdownState(1, {
      contract: "0x1",
      chainId: 1,
    })
  );

  expect(result.current).toEqual({
    type: "countdown",
    countdown: {
      title: "Phase 1 (Allowlist) Starts In",
      targetDate: 200,
      showAllowlistInfo: true,
      showMintBtn: true,
      isActive: false,
    },
  });
});

test("keeps the next meme phase countdown inactive until the claim advances", () => {
  jest.spyOn(Date, "now").mockReturnValue(250 * 1000);

  useManifoldClaim.mockReturnValue({
    claim: {
      status: ManifoldClaimStatus.ENDED,
      phase: ManifoldPhase.ALLOWLIST,
      startDate: 100,
      endDate: 140,
      isSoldOut: false,
      isFinalized: true,
      isDropComplete: false,
      nextMemePhase: {
        id: "1",
        name: "Phase 1 (Allowlist)",
        type: ManifoldPhase.ALLOWLIST,
        start: Time.seconds(200),
        end: Time.seconds(300),
      },
    },
  });

  const { result } = renderHook(() =>
    useMintCountdownState(1, {
      contract: "0x1",
      chainId: 1,
    })
  );

  expect(result.current).toEqual({
    type: "countdown",
    countdown: {
      title: "Phase 1 (Allowlist) Starts In",
      targetDate: 200,
      showAllowlistInfo: true,
      showMintBtn: false,
      isActive: false,
    },
  });
});

test.each([
  { variant: "home", mintInBrowser: false, hideMintBtn: false, visible: false },
  { variant: "home", mintInBrowser: true, hideMintBtn: false, visible: true },
  { variant: "home", mintInBrowser: true, hideMintBtn: true, visible: false },
  {
    variant: "default",
    mintInBrowser: true,
    hideMintBtn: false,
    visible: false,
  },
] as const)(
  "gates the iOS mint control ($variant, $mintInBrowser, $hideMintBtn)",
  ({ variant, mintInBrowser, hideMintBtn, visible }) => {
    mockIsIos = true;
    useManifoldClaim.mockReturnValue({
      claim: {
        status: ManifoldClaimStatus.ACTIVE,
        phase: ManifoldPhase.PUBLIC,
        startDate: 100,
        endDate: 200,
      },
    });
    render(
      <NowMintingCountdown
        variant={variant}
        nftId={1}
        contract="0x1"
        chainId={1}
        mintInBrowser={mintInBrowser}
        hideMintBtn={hideMintBtn}
      />
    );
    expect(
      screen.queryByRole("link", { name: "Mint" })
    ).not.toBeInTheDocument();
    const button = screen.queryByRole("button", { name: /Mint on 6529.io/ });
    if (visible) {
      expect(button).toBeInTheDocument();
    } else {
      expect(button).not.toBeInTheDocument();
    }
  }
);
