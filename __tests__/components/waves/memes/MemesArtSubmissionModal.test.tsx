import {
  fireEvent,
  act,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import MemesArtSubmissionModal from "@/components/waves/memes/MemesArtSubmissionModal";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { refreshEditedDrop } from "@/hooks/competitions/refreshEditedDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { fetchDropMetadataByIdV2 } from "@/services/api/wave-drops-v2-api";
import * as draftStorage from "@/components/waves/memes/submission/hooks/useMemesSubmissionDraft";
import { getArtworkDraft } from "@/components/waves/memes/submission/hooks/artworkSubmissionDraft";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";

const mockAuthState: {
  connectedProfile: { id: string } | null;
  fetchingProfile: boolean;
} = { connectedProfile: { id: "artist" }, fetchingProfile: false };

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuthState,
}));
jest.mock("@/components/header/user/HeaderUserConnect", () => ({
  __esModule: true,
  default: ({ label }: { label: string }) => <button>{label}</button>,
}));

jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchDropMetadataByIdV2: jest.fn(),
}));

const mockContainer = jest.fn(
  (_props: {
    readonly sourceDrop?: ExtendedDrop | undefined;
    readonly wave: ApiWave;
  }) => <div data-testid="container" />
);

function render(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderComponent(ui, {
    wrapper: ({ children }: React.PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
const mockSubmissionTarget = jest.fn();
jest.mock("@/hooks/competitions/useCompetitionSubmissionWave", () => ({
  useCompetitionSubmissionWave: (wave: ApiWave, enabled: boolean) =>
    mockSubmissionTarget(wave, enabled),
}));

jest.mock(
  "@/components/waves/memes/submission/MemesArtSubmissionContainer",
  () => ({
    __esModule: true,
    default: (props: {
      readonly sourceDrop?: ExtendedDrop | undefined;
      readonly wave: ApiWave;
    }) => mockContainer(props),
  })
);

describe("MemesArtSubmissionModal", () => {
  const wave = { id: "w", participation: { terms: "" } } as any;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    mockAuthState.connectedProfile = { id: "artist" };
    mockAuthState.fetchingProfile = false;
    jest
      .spyOn(draftStorage, "readMemesSubmissionDraft")
      .mockResolvedValue(null);
    mockSubmissionTarget.mockReturnValue({
      wave,
      pending: false,
      retry: jest.fn(),
    });
    mockContainer.mockClear();
    jest.mocked(fetchDropMetadataByIdV2).mockReset();
  });

  it("keeps a failed draft read closed to edits until retry restores the saved artwork", async () => {
    const draft = getArtworkDraft({
      ...createInitialState({}),
      hasStartedArtwork: true,
      selectedFile: new File(["artwork"], "saved.png", { type: "image/png" }),
    });
    if (!draft) throw new Error("Expected a populated artwork draft");
    jest
      .mocked(draftStorage.readMemesSubmissionDraft)
      .mockRejectedValueOnce(new Error("Read unavailable"))
      .mockResolvedValueOnce({ draft, savedOnDevice: true });
    render(<MemesArtSubmissionModal isOpen wave={wave} onClose={jest.fn()} />);

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This device couldn’t load your saved draft."
    );
    expect(mockContainer).not.toHaveBeenCalled();
    expect(draftStorage.readMemesSubmissionDraft).toHaveBeenCalledTimes(1);

    await userEvent.click(retry);
    await screen.findByTestId("container");
    expect(mockContainer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        restoredDraft: {
          draft,
          savedOnDevice: true,
          filePreview: expect.any(String),
        },
      })
    );
    expect(draftStorage.readMemesSubmissionDraft).toHaveBeenCalledTimes(2);
  });

  it("requires a profile before artwork entry and keeps authenticated scopes separate", async () => {
    mockAuthState.connectedProfile = null;
    const { rerender } = render(
      <MemesArtSubmissionModal isOpen wave={wave} onClose={jest.fn()} />
    );
    expect(
      screen.getByRole("button", { name: "Connect Wallet" })
    ).toBeVisible();
    expect(mockContainer).not.toHaveBeenCalled();
    expect(draftStorage.readMemesSubmissionDraft).not.toHaveBeenCalled();

    mockAuthState.connectedProfile = { id: "artist" };
    rerender(
      <MemesArtSubmissionModal isOpen wave={wave} onClose={jest.fn()} />
    );
    await screen.findByTestId("container");
    expect(draftStorage.readMemesSubmissionDraft).toHaveBeenLastCalledWith({
      key: JSON.stringify([
        "memes-submission-draft-v1",
        "w",
        null,
        "artist",
        null,
      ]),
      persistent: true,
    });

    mockAuthState.connectedProfile = { id: "other-artist" };
    rerender(
      <MemesArtSubmissionModal isOpen wave={wave} onClose={jest.fn()} />
    );
    await waitFor(() =>
      expect(draftStorage.readMemesSubmissionDraft).toHaveBeenLastCalledWith({
        key: JSON.stringify([
          "memes-submission-draft-v1",
          "w",
          null,
          "other-artist",
          null,
        ]),
        persistent: true,
      })
    );
  });

  it("shows the modal frame and close button while checking the saved draft", async () => {
    let finishRead: (value: null) => void = () => undefined;
    const pendingDraft = new Promise<null>((resolve) => {
      finishRead = resolve;
    });
    jest
      .spyOn(draftStorage, "readMemesSubmissionDraft")
      .mockReturnValue(pendingDraft);
    const onClose = jest.fn();
    render(<MemesArtSubmissionModal isOpen wave={wave} onClose={onClose} />);

    expect(screen.queryByTestId("container")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Submit Work to The Memes",
      })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => finishRead(null));
    expect(screen.getByTestId("container")).toBeInTheDocument();
  });

  it("waits for complete metadata before initializing a resubmission and retries failures", async () => {
    const sourceDrop = {
      id: "source-1",
      metadata: [],
      is_additional_action_promised: true,
    } as unknown as ExtendedDrop;
    const metadata = [
      {
        data_key: "additional_action_plan",
        data_value: "The saved artist plan",
      },
    ];
    jest
      .mocked(fetchDropMetadataByIdV2)
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValueOnce(metadata);
    render(
      <MemesArtSubmissionModal
        isOpen={true}
        wave={wave}
        onClose={jest.fn()}
        sourceDrop={sourceDrop}
      />
    );
    expect(screen.queryByTestId("container")).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog", {
      name: "Resubmit Work to The Memes",
    });
    expect(
      within(dialog).getByRole("heading", {
        name: "Resubmit Work to The Memes",
      })
    ).toBeInTheDocument();
    const status = within(dialog).getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
    const loading = within(dialog).getByText("Loading the saved submission…");
    expect(loading).toBe(status);
    const retry = await screen.findByRole("button", {
      name: "Retry loading submission",
    });
    expect(within(dialog).getByRole("status")).toBe(status);
    expect(
      within(dialog).getByText(
        "The saved submission could not be loaded. Retry before editing to preserve its fields."
      )
    ).toBe(status);
    const close = within(dialog).getByRole("button", { name: "Close" });
    for (const button of [retry, close]) {
      expect(button).toHaveClass(
        "tw-max-w-full",
        "tw-whitespace-normal",
        "tw-[overflow-wrap:anywhere]"
      );
      expect(status).not.toContainElement(button);
    }
    expect(mockContainer).not.toHaveBeenCalled();
    await userEvent.click(retry);
    await screen.findByTestId("container");
    expect(within(dialog).getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("The saved submission has loaded.");
    expect(retry).not.toBeInTheDocument();
    expect(close).not.toBeInTheDocument();
    expect(mockContainer).toHaveBeenLastCalledWith(
      expect.objectContaining({ sourceDrop: { ...sourceDrop, metadata } })
    );
    expect(fetchDropMetadataByIdV2).toHaveBeenCalledWith(
      expect.objectContaining({ dropId: "source-1", throwOnError: true })
    );
  });

  it("keeps an edit's success screen and auto-close when the saved metadata is written", async () => {
    const sourceDrop = {
      id: "drop-1",
      metadata: [],
    } as unknown as ExtendedDrop;
    const before = [{ data_key: "title", data_value: "Before" }];
    const after = [{ data_key: "title", data_value: "After" }];
    jest
      .mocked(fetchDropMetadataByIdV2)
      .mockResolvedValueOnce(before)
      .mockResolvedValue(after);
    let mounts = 0;
    mockContainer.mockImplementation((props: any) => {
      // The real container: a successful save shows its success state, then
      // closes after 1.2 s (MemesArtSubmissionContainer auto-close).
      const client = useQueryClient();
      const [saved, setSaved] = React.useState(false);
      React.useEffect(() => {
        mounts += 1;
      }, []);
      React.useEffect(() => {
        if (!saved) return;
        const timer = setTimeout(props.onClose, 1200);
        return () => clearTimeout(timer);
      }, [saved, props.onClose]);
      return (
        <div data-testid="container">
          {saved ? "Saved" : "Editing"}
          <button
            type="button"
            onClick={async () => {
              // What a successful edit runs (useCompetitionEntrySubmit).
              await refreshEditedDrop(
                client,
                "w",
                { entryId: "entry-1", dropId: "drop-1" },
                { metadata: after } as never
              );
              setSaved(true);
            }}
          >
            save
          </button>
        </div>
      );
    });
    const onClose = jest.fn();
    render(
      <MemesArtSubmissionModal
        isOpen={true}
        wave={wave}
        onClose={onClose}
        sourceDrop={sourceDrop}
        editing
      />
    );
    const container = await screen.findByTestId("container");
    expect(container).toHaveTextContent("Editing");
    await userEvent.click(screen.getByRole("button", { name: "save" }));
    // The form never fell back to its loading state: same container, success
    // shown, and the auto-close fires.
    expect(screen.getByTestId("container")).toHaveTextContent("Saved");
    expect(screen.queryByRole("status")).not.toHaveTextContent(
      "Loading the saved submission…"
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), {
      timeout: 3000,
    });
    expect(mounts).toBe(1);
    expect(mockContainer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sourceDrop: { ...sourceDrop, metadata: after },
      })
    );
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <MemesArtSubmissionModal isOpen={false} wave={wave} onClose={jest.fn()} />
    );
    expect(container.firstChild).toBeNull();
    expect(mockSubmissionTarget).toHaveBeenCalledWith(wave, false);
  });

  it("does not call onClose on Escape when closed", () => {
    const onClose = jest.fn();
    render(
      <MemesArtSubmissionModal isOpen={false} wave={wave} onClose={onClose} />
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls onClose on Escape when open", async () => {
    const onClose = jest.fn();
    render(
      <MemesArtSubmissionModal isOpen={true} wave={wave} onClose={onClose} />
    );

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("calls onClose when backdrop clicked", async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(
      <MemesArtSubmissionModal isOpen={true} wave={wave} onClose={onClose} />
    );
    await user.click(screen.getByTestId("memes-art-submission-modal-backdrop"));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders above the mobile drop detail layer with an accessible name", () => {
    render(
      <MemesArtSubmissionModal isOpen={true} wave={wave} onClose={jest.fn()} />
    );

    expect(
      screen.getByRole("dialog", { name: "Submit Work to The Memes" })
    ).toHaveClass("tw-z-[1020]");
    const panel = screen.getByTestId("memes-art-submission-modal-panel");
    const heading = within(panel).getByRole("heading", {
      name: "Submit Work to The Memes",
    });
    expect(heading).toBeVisible();
    expect(heading).not.toHaveClass("tw-sr-only");
  });

  it("uses keyboard-aware mobile viewport height constraints", () => {
    render(
      <MemesArtSubmissionModal isOpen={true} wave={wave} onClose={jest.fn()} />
    );
    const panel = screen.getByTestId("memes-art-submission-modal-panel");
    expect(panel).toHaveClass(
      "tw-h-[min(var(--dialog-viewport-height,100dvh),calc(100dvh-var(--native-keyboard-inset-bottom,0px)))]"
    );
    expect(panel).toHaveClass(
      "tw-max-h-[min(var(--dialog-viewport-height,100dvh),calc(100dvh-var(--native-keyboard-inset-bottom,0px)))]"
    );
  });

  it("passes the resolved competition target to the submission container", async () => {
    const scopedWave = {
      ...wave,
      competition: { id: "selected", wave_id: wave.id },
    };
    mockSubmissionTarget.mockReturnValue({
      wave: scopedWave,
      pending: false,
      retry: jest.fn(),
    });
    render(<MemesArtSubmissionModal isOpen wave={wave} onClose={jest.fn()} />);
    expect(mockSubmissionTarget).toHaveBeenCalledWith(wave, true);
    await screen.findByTestId("container");
    expect(mockContainer).toHaveBeenCalledWith(
      expect.objectContaining({ wave: scopedWave })
    );
  });

  it("keeps the loading state while the native target is unresolved", () => {
    const onClose = jest.fn();
    mockSubmissionTarget.mockReturnValue({
      wave: null,
      pending: true,
      retry: jest.fn(),
    });
    render(<MemesArtSubmissionModal isOpen wave={wave} onClose={onClose} />);
    expect(mockContainer).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Submit Work to The Memes",
      })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
