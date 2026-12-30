import { renderHook } from "@testing-library/react";
import type { DropMutationBody } from "@/components/waves/create-drop-content/drop-submission.types";
import { useDropEnqueue } from "@/components/waves/create-drop-content/useDropEnqueue";
import { ApiDropType } from "@/generated/models/ApiDropType";

let mockPollSend: jest.Mock | null = null;
let mockPollStage: string | null = null;

// Only the hook is replaced; useDropEnqueue still asks the module's own
// isChatPollDrop whether a send carries a new poll.
jest.mock("@/components/waves/create-drop-content/useChainPollSender", () => ({
  ...jest.requireActual(
    "@/components/waves/create-drop-content/useChainPollSender"
  ),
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
    onReplyQueuedWithDraft: jest.fn(),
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
  it("expands the queued reply without closing an unfinished draft", () => {
    const { props, hook } = render();
    const reply = {
      ...body(ApiDropType.Chat),
      hasUnsentReplyText: () => true,
    };
    expect(hook.result.current.enqueueDrop(reply)).toBe(true);
    expect(props.onReplyQueuedWithDraft).toHaveBeenCalledTimes(1);
    expect(props.onDropAddedToQueue).not.toHaveBeenCalled();
    expect(props.markChatSubmitted).toHaveBeenCalledTimes(1);
  });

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

  it("keeps the reply target and the draft until the poll is made", async () => {
    let finish: (made: boolean) => void = () => undefined;
    mockPollSend = jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        })
    );
    const { props, hook } = render();

    const sent = hook.result.current.enqueueDrop(
      body(ApiDropType.Chat, withPoll)
    );
    // The wallet prompt is still open.
    expect(props.onDropAddedToQueue).not.toHaveBeenCalled();
    expect(props.markChatSubmitted).not.toHaveBeenCalled();

    finish(true);
    await expect(sent).resolves.toBe(true);
    expect(props.onDropAddedToQueue).toHaveBeenCalledTimes(1);
    expect(props.markChatSubmitted).toHaveBeenCalledTimes(1);
  });

  it("keeps the reply target and the draft when the poll isn't made", async () => {
    mockPollSend = jest.fn(async () => false);
    const { props, hook } = render();

    await expect(
      hook.result.current.enqueueDrop(body(ApiDropType.Chat, withPoll))
    ).resolves.toBe(false);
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
