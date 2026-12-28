import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { renderHook } from "@testing-library/react";
import { useMintCountdownState } from "@/hooks/useMintCountdownState";
import { Time } from "@/helpers/time";

jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({ country: "US" }),
}));

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: false }),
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
  jest.spyOn(Date, "now").mockReturnValue(150 * 1000);
});

afterEach(() => {
  jest.restoreAllMocks();
  useManifoldClaim.mockReset();
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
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

test("keeps the active deadline and the translated public phase together", () => {
  jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
  useManifoldClaim.mockReturnValue({
    claim: {
      status: ManifoldClaimStatus.ACTIVE,
      phase: ManifoldPhase.PUBLIC,
      startDate: 100,
      endDate: 300,
    },
  });
  const { result } = renderHook(() =>
    useMintCountdownState(1, { contract: "0x1", chainId: 1 })
  );
  expect(result.current).toMatchObject({
    type: "countdown",
    countdown: {
      title: "Öffentliche Phase endet in",
      targetDate: 300,
      isActive: true,
    },
  });
});
test("keeps an upcoming allowlist phase number in the translated heading", () => {
  jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
  useManifoldClaim.mockReturnValue({
    claim: {
      status: ManifoldClaimStatus.ENDED,
      phase: ManifoldPhase.ALLOWLIST,
      isFinalized: true,
      nextMemePhase: {
        name: "Phase 2 (Allowlist)",
        type: ManifoldPhase.ALLOWLIST,
        start: Time.seconds(200),
      },
    },
  });
  const { result } = renderHook(() =>
    useMintCountdownState(1, { contract: "0x1", chainId: 1 })
  );
  expect(result.current).toMatchObject({
    type: "countdown",
    countdown: {
      title: "Phase 2 (Allowlist) beginnt in",
      targetDate: 200,
      isActive: false,
      showAllowlistInfo: true,
    },
  });
});
