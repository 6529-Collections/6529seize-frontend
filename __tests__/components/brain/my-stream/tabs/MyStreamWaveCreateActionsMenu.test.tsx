import { render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MyStreamWaveCreateActionsMenu, {
  useWaveCreateMenuActions,
} from "@/components/brain/my-stream/tabs/MyStreamWaveCreateActionsMenu";
import { useAuth } from "@/components/auth/Auth";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";

const createWaveModalMock = jest.fn();
let mockCreationPaused = false;
let mockCreationOnChain = false;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useWaveCreationPaused: () => mockCreationPaused,
  useWaveCreationOnChain: () => mockCreationOnChain,
}));
jest.mock("@/hooks/useIsMobileLayoutViewport", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/compact-menu", () => ({
  CompactMenu: (props: any) => (
    <div>
      <button
        className={props.triggerClassName}
        aria-label={props["aria-label"]}
      >
        {props.trigger}
      </button>
      {props.items.map((item: any) => (
        <button key={item.id} onClick={item.onSelect}>
          {item.label}
        </button>
      ))}
    </div>
  ),
}));

jest.mock("@/components/brain/my-stream/MyStreamActionTooltip", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock(
  "@/components/brain/my-stream/tabs/MyStreamWaveCurationCreateDialog",
  () => ({
    __esModule: true,
    default: () => <div data-testid="curation-dialog" />,
  })
);

jest.mock("@/components/waves/create-wave/LazyCreateWaveModal", () => ({
  __esModule: true,
  default: (props: any) => {
    createWaveModalMock(props);
    return props.isOpen ? <div data-testid="subwave-modal" /> : null;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;

const createWave = ({
  eligible = true,
  parentWave = null,
  adminGroupId = "parent-admin-group",
  viewGroupId = null,
  includeAdminGroup = true,
  includeWaveConfig = true,
}: {
  readonly eligible?: boolean;
  readonly parentWave?: object | null;
  readonly adminGroupId?: string | null;
  readonly viewGroupId?: string | null;
  readonly includeAdminGroup?: boolean;
  readonly includeWaveConfig?: boolean;
} = {}) =>
  ({
    id: "parent-wave",
    name: "Parent Wave",
    parent_wave: parentWave,
    visibility: { scope: { group: viewGroupId ? { id: viewGroupId } : null } },
    chat: { scope: { group: { is_direct_message: false } } },
    wave: includeWaveConfig
      ? {
          authenticated_user_eligible_for_admin: eligible,
          admin_group: includeAdminGroup
            ? {
                group: adminGroupId
                  ? {
                      id: adminGroupId,
                      name: "Parent admins",
                      is_hidden: false,
                    }
                  : null,
              }
            : null,
        }
      : undefined,
  }) as any;

describe("MyStreamWaveCreateActionsMenu", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreationPaused = false;
    mockCreationOnChain = false;
    jest.mocked(useIsMobileLayoutViewport).mockReturnValue(false);
    mockedUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice" },
      activeProfileProxy: null,
    });
  });

  it("keeps new subwave and says why it can't open while new waves are paused for the move", () => {
    mockCreationPaused = true;
    const setToast = jest.fn();
    mockedUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice" },
      activeProfileProxy: null,
      setToast,
    });
    const { result } = renderHook(() =>
      useWaveCreateMenuActions({ wave: createWave(), mobile: false })
    );
    const subwave = result.current.items.find(
      ({ id }) => id === "create-subwave"
    );
    if (!subwave || !("onSelect" in subwave) || !subwave.onSelect) {
      throw new Error("expected the new subwave item");
    }
    subwave.onSelect();
    expect(setToast).toHaveBeenCalledWith({
      message:
        "New waves aren't open yet while waves move to the 6529 Network.",
      type: "warning",
    });
    render(<>{subwave.label}</>);
    expect(
      screen.getByText(
        "New waves aren't open yet while waves move to the 6529 Network."
      )
    ).toBeInTheDocument();
    expect(result.current.items.length).toBeGreaterThan(1);
  });

  it("keeps subwave permission independent when curation creation moves to the tab row", () => {
    const { result, rerender } = renderHook(
      ({ eligible }) =>
        useWaveCreateMenuActions({
          wave: createWave({ eligible }),
          mobile: true,
          includeCuration: false,
        }),
      { initialProps: { eligible: true } }
    );
    expect(result.current.items.map(({ id }) => id)).toEqual([
      "create-subwave",
    ]);
    rerender({ eligible: false });
    expect(result.current.items).toEqual([]);
  });

  it("offers only curation and subwave actions to an eligible root-wave admin", async () => {
    render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave()}
        onCreated={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button", { name: "Open create menu" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^New curation/ })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^New decision/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^New subwave/ }));

    expect(screen.getByTestId("subwave-modal")).toBeInTheDocument();
    expect(createWaveModalMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        parentWaveId: "parent-wave",
        parentWaveName: "Parent Wave",
        parentAdminGroupId: "parent-admin-group",
        parentViewGroupId: null,
      })
    );
  });

  it.each(["desktop", "mobile"] as const)(
    "passes the exact parent view group into %s subwave creation",
    async (variant) => {
      render(
        <MyStreamWaveCreateActionsMenu
          wave={createWave({ viewGroupId: "parent-view-group" })}
          onCreated={jest.fn()}
          variant={variant}
        />
      );

      if (variant === "mobile") {
        await userEvent.click(
          screen.getByRole("button", { name: "Open create menu" })
        );
      }
      await userEvent.click(
        screen.getByRole("button", { name: /^New subwave/ })
      );

      await screen.findByTestId("subwave-modal");
      expect(createWaveModalMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          isOpen: true,
          parentViewGroupId: "parent-view-group",
          parentAdminGroupId: "parent-admin-group",
        })
      );
    }
  );

  it.each([
    ["an active proxy", { activeProfileProxy: { id: "proxy" } }, createWave()],
    ["a nested wave", {}, createWave({ parentWave: { id: "root" } })],
    ["no reusable admin group", {}, createWave({ adminGroupId: null })],
    ["no admin-group payload", {}, createWave({ includeAdminGroup: false })],
  ])("hides subwave creation for %s", (_label, authOverride, wave) => {
    mockedUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice" },
      activeProfileProxy: null,
      ...authOverride,
    });

    render(<MyStreamWaveCreateActionsMenu wave={wave} onCreated={jest.fn()} />);

    expect(screen.queryByRole("button", { name: /^New subwave/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: /^New curation/ })
    ).toBeInTheDocument();
  });

  it.each([
    ["no reusable admin group", createWave({ adminGroupId: null })],
    ["no admin-group payload", createWave({ includeAdminGroup: false })],
  ])(
    "offers a new subwave with %s once new waves are made on the 6529 Network, where the network checks who manages the parent",
    async (_label, wave) => {
      mockCreationOnChain = true;
      // Moved waves pause 6529.io's own creation; the chain path doesn't.
      mockCreationPaused = true;
      const user = userEvent.setup();
      render(
        <MyStreamWaveCreateActionsMenu wave={wave} onCreated={jest.fn()} />
      );

      await user.click(screen.getByRole("button", { name: /^New subwave/ }));

      await screen.findByTestId("subwave-modal");
      expect(createWaveModalMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ isOpen: true, parentAdminGroupId: null })
      );
    }
  );

  it("offers no subwave of a subwave on the 6529 Network either", () => {
    mockCreationOnChain = true;
    render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave({ parentWave: { id: "root" } })}
        onCreated={jest.fn()}
      />
    );
    expect(screen.queryByRole("button", { name: /^New subwave/ })).toBeNull();
  });

  it("renders no create control without admin eligibility", () => {
    const { container } = render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave({ eligible: false })}
        onCreated={jest.fn()}
      />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders no create control without a wave config payload", () => {
    const { container } = render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave({ includeWaveConfig: false })}
        onCreated={jest.fn()}
      />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("uses a 44px touch target in the mobile tab row", () => {
    render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave()}
        variant="mobile"
        onCreated={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button", { name: "Open create menu" })
    ).toHaveClass("tw-min-h-11");
  });

  it.each(["desktop", "mobile"] as const)(
    "keeps decision creation out of the %s wave menu",
    async (variant) => {
      render(
        <MyStreamWaveCreateActionsMenu
          wave={createWave()}
          variant={variant}
          onCreated={jest.fn()}
        />
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Open create menu" })
      );
      expect(
        screen.queryByRole("button", { name: "New decision" })
      ).not.toBeInTheDocument();
    }
  );

  it("opens a concise sheet on mobile web and hands off after it closes", async () => {
    jest.mocked(useIsMobileLayoutViewport).mockReturnValue(true);
    render(
      <MyStreamWaveCreateActionsMenu
        wave={createWave()}
        onCreated={jest.fn()}
      />
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Open create menu" })
    );
    expect(screen.getByRole("dialog", { name: "Create" })).toBeInTheDocument();
    expect(screen.queryByText("Parent Wave")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: /^New curation/ })
    );
    await screen.findByTestId("curation-dialog");
    expect(screen.queryByRole("dialog", { name: "Create" })).toBeNull();
  });
});
