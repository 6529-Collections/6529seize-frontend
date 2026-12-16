import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import CreateWave from "@/components/waves/create-wave/CreateWave";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

let mockDesktopUnsupported = false;
const mockSubmissionParams = jest.fn();
const mockStepProps = jest.fn();

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: false }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useWaveCreationOnChain: () => true,
  useWaveCreationPaused: () => false,
}));
jest.mock("@/components/waves-move/WavesMoveNotice", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ contentContainerStyle: {} }),
  useLayoutViewportLock: jest.fn(),
}));
jest.mock("@/components/waves/create-wave/hooks/useMemeCardCount", () => ({
  useMemeCardCount: () => ({ data: null, isError: false }),
}));
jest.mock(
  "@/components/waves/create-wave/hooks/useWaveGroupValidation",
  () => ({
    useWaveGroupValidation: () => ({ isFetching: false }),
  })
);
jest.mock(
  "@/components/waves/create-wave/hooks/useKeyboardFocusScroll",
  () => ({
    __esModule: true,
    default: () => {},
  })
);
jest.mock(
  "@/components/waves/create-wave/hooks/useCreateWaveSubmission",
  () => ({
    useCreateWaveSubmission: (params: unknown) => {
      mockSubmissionParams(params);
      return {
        submitting: false,
        chainStage: null,
        desktopUnsupported: mockDesktopUnsupported,
        onComplete: jest.fn(),
        onInlineGroupCreate: jest.fn(),
        subwaveAccessConfirmation: { isOpen: false },
      };
    },
  })
);
jest.mock("@/components/waves/create-wave/CreateWaveLayout", () => ({
  __esModule: true,
  default: ({
    children,
    footerNote,
  }: {
    children: ReactNode;
    footerNote: ReactNode;
  }) => (
    <>
      {children}
      <div data-testid="footer-note">{footerNote}</div>
    </>
  ),
}));
jest.mock("@/components/waves/create-wave/CreateWaveStepContent", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockStepProps(props);
    return null;
  },
}));
jest.mock(
  "@/components/waves/create-wave/overview/CreateWaveQuickChat",
  () => ({
    CreateWaveQuickChatHeader: jest.requireMock(
      "@/components/waves/create-wave/CreateWaveStepContent"
    ).default,
    CreateWaveQuickChatOptions: () => null,
  })
);
jest.mock(
  "@/components/waves/create-wave/description/CreateWaveDescription",
  () => ({
    __esModule: true,
    default: () => null,
  })
);

const profile = {
  handle: "alice",
  id: "alice-id",
  primary_wallet: "0x0000000000000000000000000000000000000529",
} as ApiIdentity;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockDesktopUnsupported = false;
});

describe("CreateWave once new waves are made on the 6529 Network", () => {
  it("explains on the first step when Desktop cannot sign this request", () => {
    mockDesktopUnsupported = true;
    render(<CreateWave profile={profile} onBack={jest.fn()} />);
    expect(screen.getByTestId("footer-note")).toHaveTextContent(
      "This version of 6529 Desktop can't sign a new wave. Update 6529 Desktop or open 6529.io in your browser."
    );
    expect(screen.getByTestId("footer-note")).not.toHaveTextContent(
      "Your wallet signs it"
    );
  });

  it("says in a browser that the wave is made on the 6529 Network and has a fee", () => {
    render(<CreateWave profile={profile} onBack={jest.fn()} />);
    expect(screen.getByTestId("footer-note")).toHaveTextContent(
      "This wave is made on the 6529 Network. Your wallet signs it, and it has a fee."
    );
  });

  it("tells the groups that a create press makes no group, and why", () => {
    render(<CreateWave profile={profile} onBack={jest.fn()} />);
    expect(mockStepProps).toHaveBeenCalledWith(
      expect.objectContaining({
        inlineGroupCreateOff:
          "New groups can't be made here for a wave on the 6529 Network yet. Pick an existing group, or leave it empty.",
      })
    );
  });

  it("leaves its own page once a wave is made, where nothing else closes it", () => {
    const onBack = jest.fn();
    render(<CreateWave profile={profile} onBack={onBack} />);
    expect(mockSubmissionParams).toHaveBeenLastCalledWith(
      expect.objectContaining({ onLeave: onBack })
    );
  });

  it("leaves it to the modal's own close when there is one", () => {
    render(
      <CreateWave profile={profile} onBack={jest.fn()} onSuccess={jest.fn()} />
    );
    expect(mockSubmissionParams).toHaveBeenLastCalledWith(
      expect.objectContaining({ onLeave: undefined })
    );
  });
});
