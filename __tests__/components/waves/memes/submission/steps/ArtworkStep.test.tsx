import type { ComponentProps } from "react";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ArtworkStep from "@/components/waves/memes/submission/steps/ArtworkStep";
import type { TraitsData } from "@/components/waves/memes/submission/types/TraitsData";
import type { InteractiveMediaMimeType } from "@/components/waves/memes/submission/constants/media";

const mockArtworkDetails = jest.fn((props: any) => (
  <div data-testid="details" onClick={() => props.onTitleChange("t")} />
));
const mockArtworkFile = jest.fn((props: any) => (
  <div data-testid="file">{props.missingMediaError}</div>
));

jest.mock(
  "@/components/waves/memes/MemesArtSubmissionFile",
  () => (props: any) => mockArtworkFile(props)
);
jest.mock(
  "@/components/waves/memes/submission/details/ArtworkDetails",
  () => (props: any) => mockArtworkDetails(props)
);
jest.mock("@/components/waves/memes/MemesArtSubmissionTraits", () => () => (
  <div data-testid="traits" />
));
jest.mock(
  "@/components/waves/memes/submission/ui/SubmissionProgress",
  () => () => <div data-testid="progress" />
);
jest.mock("@/components/utils/button/PrimaryButton", () => (props: any) => (
  <button
    data-testid="submit"
    disabled={props.disabled}
    title={props.title}
    onClick={props.onClicked}
  >
    {props.children}
  </button>
));
jest.mock("@/components/waves/memes/submission/validation", () => ({
  useTraitsValidation: () => ({
    errors: {},
    validateAll: () => ({ isValid: true }),
    focusFirstInvalidField: jest.fn(),
    markFieldTouched: jest.fn(),
    isValid: true,
    submitAttempted: false,
  }),
}));

function createTraits(): TraitsData {
  return {
    title: "",
    description: "",
    artist: "a",
    seizeArtistProfile: "",
    palette: "p",
    style: "",
    jewel: "",
    superpower: "",
    dharma: "",
    gear: "",
    clothing: "",
    element: "",
    mystery: "",
    secrets: "",
    weapon: "",
    home: "",
    parent: "",
    sibling: "",
    food: "",
    drink: "",
    bonus: "",
    boost: "",
    punk6529: false,
    gradient: false,
    movement: false,
    dynamic: false,
    interactive: false,
    collab: false,
    om: false,
    threeD: false,
    pepe: false,
    gm: false,
    summer: false,
    tulip: false,
    memeName: "Use a Hardware Wallet",
    pointsPower: 1,
    pointsWisdom: 2,
    pointsLoki: 3,
    pointsSpeed: 4,
  };
}

const createProps = (
  override: Partial<ComponentProps<typeof ArtworkStep>> = {}
) => ({
  traits: createTraits(),
  artworkUploaded: false,
  artworkUrl: "",
  uploadError: null,
  setArtworkUploaded: () => {},
  handleFileSelect: () => {},
  mediaSource: "upload" as const,
  setMediaSource: () => {},
  externalHash: "",
  externalProvider: "ipfs" as const,
  externalConstructedUrl: "",
  externalPreviewUrl: "",
  externalMimeType: "text/html" as InteractiveMediaMimeType,
  externalError: null as string | null,
  externalValidationStatus: "idle" as const,
  isExternalMediaValid: false,
  onExternalHashChange: () => {},
  onExternalProviderChange: () => {},
  onExternalMimeTypeChange: (_value: InteractiveMediaMimeType) => {},
  onClearExternalMedia: () => {},
  onSubmit: () => {},
  updateTraitField: () => {},
  setTraits: () => {},
  isAdditionalActionPromised: false,
  onAdditionalActionPromisedChange: () => {},
  additionalActionPlan: "",
  onAdditionalActionPlanChange: () => {},
  ...override,
});

describe("ArtworkStep", () => {
  beforeEach(() => {
    mockArtworkDetails.mockClear();
    mockArtworkFile.mockClear();
  });

  it("renders responsive content container with mobile scroll and desktop split behavior", () => {
    render(<ArtworkStep {...createProps()} />);
    const contentContainer = screen.getByTestId("artwork-step-content");
    expect(contentContainer).toHaveClass("tw-overflow-y-auto");
  });

  it("opens with an agreement note above the media, inside the step's scroll area", () => {
    render(
      <ArtworkStep
        {...createProps({ agreementNote: <p>Agreed when submitting.</p> })}
      />
    );
    const note = screen.getByText("Agreed when submitting.");
    expect(screen.getByTestId("artwork-step-content")).toContainElement(note);
    expect(
      note.compareDocumentPosition(screen.getByTestId("file")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("keeps Continue actionable and surfaces missing artwork", () => {
    const onSubmit = jest.fn();
    render(<ArtworkStep {...createProps({ onSubmit })} />);

    const submit = screen.getByTestId("submit");
    expect(submit).not.toBeDisabled();
    expect(submit).not.toHaveAttribute("title");

    fireEvent.click(submit);

    expect(
      screen.getByText("Select artwork or choose Interactive HTML.")
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("enables submit when complete", () => {
    const traits = createTraits();
    traits.title = "t";
    traits.description = "d";
    traits.style = "s";
    traits.jewel = "j";
    traits.superpower = "sp";
    traits.dharma = "dh";
    traits.gear = "g";
    traits.clothing = "c";
    traits.element = "e";
    traits.mystery = "m";
    traits.secrets = "se";
    traits.weapon = "w";
    traits.home = "h";
    traits.parent = "pa";
    traits.sibling = "si";
    traits.food = "f";
    traits.drink = "dr";
    traits.bonus = "b";
    traits.boost = "bo";
    render(
      <ArtworkStep
        {...createProps({ traits, artworkUploaded: true, artworkUrl: "url" })}
      />
    );
    expect(screen.getByTestId("submit")).not.toBeDisabled();
  });

  it("calls onSubmit when submit clicked", () => {
    const traits = createTraits();
    Object.keys(traits).forEach((k) => {
      if (typeof (traits as any)[k] === "string") (traits as any)[k] = "x";
    });
    const onSubmit = jest.fn();
    render(
      <ArtworkStep
        {...createProps({
          traits: { ...traits, title: "t", description: "d" },
          artworkUploaded: true,
          artworkUrl: "u",
          onSubmit,
        })}
      />
    );
    screen.getByTestId("submit").click();
    expect(onSubmit).toHaveBeenCalled();
  });

  it("disables cancel during upload phase", () => {
    const traits = createTraits();
    traits.title = "t";
    traits.description = "d";
    const onCancel = jest.fn();
    render(
      <ArtworkStep
        {...createProps({
          traits,
          artworkUploaded: true,
          artworkUrl: "url",
          onCancel,
          submissionPhase: "uploading",
        })}
      />
    );
    const btn = screen.getByRole("button", { name: /cancel/i });
    expect(btn).toBeDisabled();
  });

  it("opts ArtworkDetails into the additional action promise checkbox", () => {
    const onAdditionalActionPromisedChange = jest.fn();

    render(
      <ArtworkStep
        {...createProps({
          isAdditionalActionPromised: true,
          onAdditionalActionPromisedChange,
        })}
      />
    );

    expect(mockArtworkDetails).toHaveBeenCalled();
    const detailsProps = mockArtworkDetails.mock.calls[0]?.[0];
    expect(detailsProps).toEqual(
      expect.objectContaining({
        showAdditionalActionPromised: true,
        isAdditionalActionPromised: true,
        onAdditionalActionPromisedChange,
      })
    );
  });
});
