import { renderHook } from "@testing-library/react";
import type { DropMutationBody } from "@/components/waves/create-drop-content/drop-submission.types";
import { useDropEnqueue } from "@/components/waves/create-drop-content/useDropEnqueue";
import { ApiDropType } from "@/generated/models/ApiDropType";

let mockPollSend: jest.Mock | null = null;
let mockPollStage: string | null = null;

jest.mock("@/components/waves/create-drop-content/useChainPollSender", () => ({
  useChainPollSender: () => ({ stage: mockPollStage, send: mockPollSend }),
}));

const body = (
  dropType: ApiDropType,
  extra: Record<string, unknown> = {}
): DropMutationBody => ({
  dropId: null,
  drop: { wave_id: "wave-1", drop_type: dropType, ...extra } as never,
});
const withPoll = { poll: { options: new Set(["Red", "Blue"]) } };

const render = () => {
  const props = {
    refusePausedDrop: jest.fn((_body: DropMutationBody) => false),
    sendChainEntry: null,
    queueDrop: jest.fn((_body: DropMutationBody) => true),
    onDropAddedToQueue: jest.fn(),
    markChatSubmitted: jest.fn(),
    unreadDividerContext: null,
  };
  return { props, hook: renderHook(() => useDropEnqueue(props)) };
};

beforeEach(() => {
  mockPollSend = null;
  mockPollStage = null;
});

describe("useDropEnqueue", () => {
  it("sends a chat message with a poll through the poll sender when new polls go to the 6529 Network", async () => {
    mockPollSend = jest.fn(async () => true);
    mockPollStage = "wallet";
    const { props, hook } = render();
    const poll = body(ApiDropType.Chat, withPoll);

    await expect(hook.result.current.enqueueDrop(poll)).resolves.toBe(true);
    expect(mockPollSend).toHaveBeenCalledWith(poll);
    expect(props.queueDrop).not.toHaveBeenCalled();
    expect(props.markChatSubmitted).toHaveBeenCalledTimes(1);
    expect(hook.result.current.chainPollStage).toBe("wallet");
  });

  it("keeps the draft when the poll sender refuses at once", () => {
    mockPollSend = jest.fn(() => false);
    const { props, hook } = render();

    expect(
      hook.result.current.enqueueDrop(body(ApiDropType.Chat, withPoll))
    ).toBe(false);
    expect(props.onDropAddedToQueue).not.toHaveBeenCalled();
    expect(props.markChatSubmitted).not.toHaveBeenCalled();
  });

  it("queues a poll on 6529.io when new polls don't go to the 6529 Network", () => {
    const { props, hook } = render();
    const poll = body(ApiDropType.Chat, withPoll);

    expect(hook.result.current.enqueueDrop(poll)).toBe(true);
    expect(props.queueDrop).toHaveBeenCalledWith(poll);
  });

  it("queues a chat message without a poll on 6529.io either way", () => {
    mockPollSend = jest.fn(async () => true);
    const { props, hook } = render();
    const chat = body(ApiDropType.Chat);

    expect(hook.result.current.enqueueDrop(chat)).toBe(true);
    expect(props.queueDrop).toHaveBeenCalledWith(chat);
    expect(mockPollSend).not.toHaveBeenCalled();
  });

  it("sends nothing the move refuses", () => {
    mockPollSend = jest.fn(async () => true);
    const { props, hook } = render();
    props.refusePausedDrop.mockReturnValue(true);

    expect(
      hook.result.current.enqueueDrop(body(ApiDropType.Chat, withPoll))
    ).toBe(false);
    expect(mockPollSend).not.toHaveBeenCalled();
    expect(props.queueDrop).not.toHaveBeenCalled();
  });
});
