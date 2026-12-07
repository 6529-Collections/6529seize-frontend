import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { DraftGroupsStep } from "@/components/competitions/CompetitionDraftEditorSteps";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";

// Each group picker as a create button and the error it is given.
jest.mock("@/components/waves/create-wave/groups/CreateWaveGroup", () => ({
  __esModule: true,
  default: ({
    groupType,
    onInlineGroupCreate,
    errorMessage,
  }: {
    readonly groupType: string;
    readonly onInlineGroupCreate?: (payload: unknown) => Promise<unknown>;
    readonly errorMessage: string | null;
  }) => (
    <section aria-label={groupType}>
      <button
        type="button"
        onClick={() => void onInlineGroupCreate?.({ name: "New group" })}
      >
        Create and use
      </button>
      {errorMessage && <p role="alert">{errorMessage}</p>}
    </section>
  ),
}));
jest.mock("@/components/waves/WaveAccessPreview", () => ({
  __esModule: true,
  default: () => null,
}));

const GROUP_CREATE_OFF =
  "New groups can't be made on this page for a wave on the 6529 Network yet. Pick an existing group.";

const wave = {
  chat: { enabled: true, scope: { group: null } },
} as unknown as ApiWave;
const controller = {
  config: {
    overview: { name: "Pick of the week", type: ApiWaveType.Approve },
    groups: { canView: null, canDrop: null, canVote: null, canChat: null },
  },
  groupsCache: {},
  onGroupSelect: jest.fn(),
  onGroupMatchView: jest.fn(),
} as unknown as ComponentProps<typeof DraftGroupsStep>["controller"];

const renderStep = (onChain: boolean, create: jest.Mock) =>
  render(
    <DraftGroupsStep
      locale="en-US"
      wave={wave}
      controller={controller}
      onChain={onChain}
      onInlineGroupCreate={create}
    />
  );

/** Presses the create button in the picker for `groupType`. */
const createIn = (groupType: string) =>
  fireEvent.click(
    within(screen.getByRole("region", { name: groupType })).getByRole(
      "button",
      { name: "Create and use" }
    )
  );

it("answers a new group's create button on the 6529 Network, in that picker only", async () => {
  const create = jest.fn();
  renderStep(true, create);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  createIn("CAN_VOTE");

  const vote = screen.getByRole("region", { name: "CAN_VOTE" });
  expect(await screen.findByRole("alert")).toHaveTextContent(GROUP_CREATE_OFF);
  expect(vote).toContainElement(screen.getByRole("alert"));
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect(create).not.toHaveBeenCalled();
});

it("leaves a new group to 6529.io where writes stay there", () => {
  const create = jest.fn().mockResolvedValue(null);
  renderStep(false, create);

  createIn("CAN_DROP");

  expect(create).toHaveBeenCalledWith({ name: "New group" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
