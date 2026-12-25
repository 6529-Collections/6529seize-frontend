import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemesArtResubmitAction } from "@/components/waves/memes/submission/MemesArtResubmitAction";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWave } from "@/hooks/useWave";

jest.mock("@/hooks/drops/useDropInteractionRules");
jest.mock("@/hooks/useWave");
jest.mock("react-tooltip", () => ({
  Tooltip: ({ children }: any) => children,
}));

const mockMemesArtSubmissionModal = jest.fn((props: any) =>
  props.isOpen ? (
    <div data-testid="resubmit-modal">
      <button type="button" onClick={props.onClose}>
        close
      </button>
      <button type="button" onClick={props.onSourceDropDeleted}>
        source deleted
      </button>
    </div>
  ) : null
);

jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => ({
  __esModule: true,
  default: (props: any) => mockMemesArtSubmissionModal(props),
}));

const mockUseDropInteractionRules =
  useDropInteractionRules as jest.MockedFunction<
    typeof useDropInteractionRules
  >;
const mockUseWave = useWave as jest.MockedFunction<typeof useWave>;

const drop = {
  id: "drop-1",
  drop_type: ApiDropType.Participatory,
} as any;
const wave = { id: "wave-1" } as any;

const mockParticipation = (overrides: Record<string, boolean> = {}) => {
  mockUseWave.mockReturnValue({
    participation: {
      canSubmitNow: true,
      hasReachedLimit: false,
      isEligible: true,
      isWithinPeriod: true,
      ...overrides,
    },
  } as any);
};

describe("MemesArtResubmitAction", () => {
  beforeEach(() => {
    mockUseDropInteractionRules.mockReturnValue({
      canDelete: true,
      isAuthor: true,
      isWinner: false,
    } as any);
    mockParticipation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each(["button", "menu", "icon"] as const)(
    "localizes the %s title without changing the action",
    async (variant) => {
      const onOpenModal = jest.fn();
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <MemesArtResubmitAction
            drop={drop}
            wave={wave}
            variant={variant}
            onOpenModal={onOpenModal}
          />
        </RouteLanguageContext.Provider>
      );
      const action = screen.getByRole("button", {
        name: variant === "menu" ? "Resoumettre" : "Resoumettre le Drop",
      });
      expect(action).toHaveAttribute("title", "Resoumettre");
      await userEvent.click(action);
      expect(onOpenModal).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    {
      variant: "menu",
      state: { isWithinPeriod: false, isEligible: false },
      reason: "Les soumissions ne sont pas ouvertes pour le moment.",
    },
    {
      variant: "button",
      state: { isEligible: false },
      reason:
        "Votre profil ne remplit pas les conditions pour soumettre une œuvre dans cette Wave.",
    },
    {
      variant: "icon",
      state: {},
      reason: "Vous ne pouvez pas resoumettre cette œuvre pour le moment.",
    },
  ] as const)(
    "explains a disabled $variant in French without opening a modal",
    async ({ variant, state, reason }) => {
      mockParticipation({ canSubmitNow: false, ...state });
      const onOpenModal = jest.fn();
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <MemesArtResubmitAction
            drop={drop}
            wave={wave}
            variant={variant}
            onOpenModal={onOpenModal}
          />
        </RouteLanguageContext.Provider>
      );
      const action = screen.getByRole("button", { name: /Resoumettre/ });
      expect(action).toHaveAttribute("title", reason);
      if (variant === "icon") {
        expect(action).toHaveAttribute("aria-description", reason);
      } else {
        expect(action).toHaveAccessibleDescription(reason);
        expect(screen.getByText(reason)).toBeVisible();
      }
      await userEvent.click(action);
      expect(onOpenModal).not.toHaveBeenCalled();
      expect(mockMemesArtSubmissionModal).not.toHaveBeenCalled();
    }
  );

  it("delegates modal opening when an external opener is provided", async () => {
    const onOpenModal = jest.fn();

    render(
      <MemesArtResubmitAction
        drop={drop}
        wave={wave}
        variant="menu"
        onOpenModal={onOpenModal}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /resubmit/i }));

    expect(onOpenModal).toHaveBeenCalledTimes(1);
    expect(mockMemesArtSubmissionModal).not.toHaveBeenCalled();
    expect(screen.queryByTestId("resubmit-modal")).not.toBeInTheDocument();
  });

  it("does not delegate modal opening when resubmit is disabled", async () => {
    const onOpenModal = jest.fn();
    mockParticipation({ canSubmitNow: false, hasReachedLimit: true });

    render(
      <MemesArtResubmitAction
        drop={drop}
        wave={wave}
        variant="menu"
        onOpenModal={onOpenModal}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /resubmit/i }));

    expect(onOpenModal).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "You have reached the submission limit. Resubmit needs a free slot because it keeps your original entry."
      )
    ).toBeVisible();
  });

  it("keeps the internal modal path and forwards source-delete callbacks", async () => {
    const onSourceDropDeleted = jest.fn();

    render(
      <MemesArtResubmitAction
        drop={drop}
        wave={wave}
        variant="button"
        onSourceDropDeleted={onSourceDropDeleted}
      />
    );

    expect(mockMemesArtSubmissionModal).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: /resubmit drop/i })
    );

    expect(mockMemesArtSubmissionModal).toHaveBeenCalledWith(
      expect.objectContaining({ isOpen: true })
    );

    await userEvent.click(
      screen.getByRole("button", { name: /source deleted/i })
    );

    expect(screen.getByTestId("resubmit-modal")).toBeInTheDocument();
    expect(onSourceDropDeleted).toHaveBeenCalledTimes(1);
  });
});
