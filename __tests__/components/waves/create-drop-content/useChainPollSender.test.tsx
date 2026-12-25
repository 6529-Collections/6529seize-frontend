import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import {
  chainPollPreparing,
  isChatPollDrop,
  messageNamingPoll,
  pollQuestionOf,
  resetChainPollsForTests,
  useChainPollDraftRefusal,
  useChainPollSender,
  withoutPoll,
} from "@/components/waves/create-drop-content/useChainPollSender";
import type {
  DropErrorReport,
  DropMutationBody,
} from "@/components/waves/create-drop-content/drop-submission.types";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import * as localeDictionaries from "@/i18n/localeDictionaries";
import type { SupportedLocale } from "@/i18n/locales";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import {
  ChainPollPendingError,
  writeChainPollCreate,
  type ChainPollReceipt,
} from "@/lib/chain-waves/pollWriters";

let mockLocale: SupportedLocale = "en-US";
let mockActive = true;
let mockWriteCheck: "known" | "checking" | "unavailable" = "known";
const mockSetToast = jest.fn();

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainPollsActive: () => mockActive,
}));
jest.mock("@/components/waves-move/WavesMoveScope", () => ({
  useWavesMoveWriteCheck: () => mockWriteCheck,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => "0x1111111111111111111111111111111111111111",
}));
// The wallet connected now, which a kept poll belongs to.
let mockAccount: string | undefined;
jest.mock("wagmi/actions", () => ({
  ...jest.requireActual("wagmi/actions"),
  getAccount: () => ({ address: mockAccount }),
}));
let mockInDesktop = false;
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockInDesktop,
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  scheduleIndexRefresh: jest.fn(),
}));
jest.mock("@/lib/chain-waves/pollWriters", () => ({
  ...jest.requireActual("@/lib/chain-waves/pollWriters"),
  writeChainPollCreate: jest.fn(),
}));

const write = writeChainPollCreate as jest.Mock;
const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const OTHER_WALLET: Hex = "0x2222222222222222222222222222222222222222";
const CLOSE = 1_797_086_400_000;
const receipt: ChainPollReceipt = {
  pollId: `0x${"AB".repeat(32)}`,
  txId: `0x${"c3".repeat(32)}`,
  documentCid: `0x01551220${"CD".repeat(32)}`,
};
const otherReceipt: ChainPollReceipt = {
  pollId: `0x${"EF".repeat(32)}`,
  txId: `0x${"a7".repeat(32)}`,
  documentCid: `0x01551220${"B9".repeat(32)}`,
};

const drop = (overrides: Partial<ApiCreateDropRequest> = {}) =>
  ({
    wave_id: WAVE_UUID,
    client_drop_id: "0b7d4a1e-2c3f-4d5e-8f90-a1b2c3d4e5f6",
    parts: [
      { content: " Which one? ", quoted_drop: null, media: [] },
      { content: "", quoted_drop: null, media: [] },
    ],
    referenced_nfts: [],
    mentioned_users: [],
    metadata: [
      { data_key: "topic", data_value: "colours" },
      // A row the author typed under a reserved key never goes out.
      { data_key: "chain_poll", data_value: "0xforged" },
      { data_key: " Chain_Poll_Document", data_value: "0xforged" },
    ],
    signature: null,
    poll: {
      options: new Set(["Red", "Blue"]),
      multichoice: true,
      anonymous: true,
      only_droppers_can_respond: false,
      closing_time: CLOSE,
    },
    ...overrides,
  }) as ApiCreateDropRequest;

const bodyOf = (request = drop()): DropMutationBody => ({
  drop: request,
  dropId: null,
});

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <WagmiContext.Provider value={{ chains: [] } as never}>
    {children}
  </WagmiContext.Provider>
);

const render = (queueDrop: jest.Mock = jest.fn(() => true)) => ({
  queueDrop,
  hook: renderHook(() => useChainPollSender({ queueDrop }), {
    wrapper,
  }),
});

beforeEach(() => {
  jest.clearAllMocks();
  // The page's kept and refused polls outlive a composer, so a test starts
  // with none.
  resetChainPollsForTests();
  mockAccount = WALLET;
  mockLocale = "en-US";
  mockActive = true;
  mockWriteCheck = "known";
  mockInDesktop = false;
  write.mockReset();
});

describe("the poll's chat message", () => {
  it("asks the message's text as the question", () => {
    expect(pollQuestionOf(drop())).toBe("Which one?");
  });

  it("drops the poll and names the poll and its document, in lower case", () => {
    const message = messageNamingPoll(drop(), receipt);
    expect(message.poll).toBeUndefined();
    expect(message.client_drop_id).toBe(drop().client_drop_id);
    expect(message.metadata).toEqual([
      { data_key: "topic", data_value: "colours" },
      { data_key: "chain_poll", data_value: receipt.pollId.toLowerCase() },
      {
        data_key: "chain_poll_document",
        data_value: receipt.documentCid.toLowerCase(),
      },
    ]);
  });
});

describe("a chat message's new poll", () => {
  it("is a poll in a chat message, not in an entry", () => {
    expect(isChatPollDrop(drop())).toBe(true);
    expect(isChatPollDrop(drop({ drop_type: ApiDropType.Chat }))).toBe(true);
    expect(isChatPollDrop(drop({ drop_type: ApiDropType.Participatory }))).toBe(
      false
    );
    expect(isChatPollDrop(withoutPoll(drop()))).toBe(false);
  });

  it("leaves the rest of the drop as it was without its poll", () => {
    const without = withoutPoll(drop());
    expect("poll" in without).toBe(false);
    expect(without).toEqual({ ...drop(), poll: undefined });
  });
});

describe("useChainPollDraftRefusal", () => {
  const refusalOf = (request: ApiCreateDropRequest) =>
    renderHook(() => useChainPollDraftRefusal()).result.current(request);

  it("says what the poll writer would refuse before anything is uploaded", () => {
    expect(
      refusalOf(
        drop({
          poll: {
            options: new Set(["Red"]),
            multichoice: false,
            anonymous: false,
            only_droppers_can_respond: false,
            closing_time: CLOSE,
          },
        })
      )
    ).toBe("A poll needs 2 to 32 choices.");
    expect(
      refusalOf(
        drop({
          poll: {
            options: new Set(["Red", "Blue"]),
            multichoice: false,
            anonymous: false,
            only_droppers_can_respond: false,
            closing_time: Date.now() + 5 * 60_000,
          },
        })
      )
    ).toBe("A poll has to stay open for at least 10 minutes.");
  });

  it("says a poll can't be made in 6529 Desktop yet", () => {
    mockInDesktop = true;
    expect(refusalOf(drop())).toBe(
      "Making a poll doesn't work in 6529 Desktop yet. Nothing was signed. Open this wave on 6529.io in your web browser to do it."
    );
  });

  it("lets a poll the writer takes through", () => {
    expect(
      refusalOf(
        drop({
          poll: {
            options: new Set(["Red", "Blue"]),
            multichoice: false,
            anonymous: false,
            only_droppers_can_respond: false,
            closing_time: Date.now() + 24 * 60 * 60_000,
          },
        })
      )
    ).toBeNull();
  });

  it("refuses nothing while new polls don't go to the 6529 Network, nor an entry's poll", () => {
    mockInDesktop = true;
    expect(refusalOf(drop({ drop_type: ApiDropType.Participatory }))).toBe(
      null
    );
    mockActive = false;
    expect(refusalOf(drop())).toBeNull();
  });
});

describe("useChainPollSender", () => {
  it("is off unless new polls go to the 6529 Network here", () => {
    mockActive = false;
    expect(render().hook.result.current.send).toBeNull();
  });

  it("makes the poll first, then queues its message naming it", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();

    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });

    expect(sent).toBe(true);
    expect(write).toHaveBeenCalledWith(
      { chains: [] },
      WALLET,
      expect.objectContaining({
        waveId: WAVE_UUID,
        scope: WAVE_UUID,
        question: "Which one?",
        options: ["Red", "Blue"],
        multichoice: true,
        anonymous: true,
        onlyPosters: false,
        closeTime: CLOSE,
        inDesktop: false,
      })
    );
    expect(write.mock.invocationCallOrder[0]).toBeLessThan(
      queueDrop.mock.invocationCallOrder[0] ?? 0
    );
    expect(queueDrop).toHaveBeenCalledTimes(1);
    expect(queueDrop.mock.calls[0]?.[0]).toMatchObject({
      ...bodyOf(),
      drop: messageNamingPoll(drop(), receipt),
    });
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "success" })
    );
    expect(hook.result.current.stage).toBeNull();
    // Once at the usual time after the block is final, then again once
    // 6529.io's mirror has likely linked the poll.
    const schedule = scheduleIndexRefresh as jest.Mock;
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(schedule.mock.calls[0]?.[1]).toBeUndefined();
    expect(schedule.mock.calls[1]?.[1]).toBe(150_000);
    const invalidate = jest.spyOn(QueryClient.prototype, "invalidateQueries");
    for (const [refresh] of schedule.mock.calls as [() => unknown][]) {
      invalidate.mockClear();
      await act(async () => {
        await refresh();
      });
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: [QueryKey.WAVE_POLLS, { waveId: WAVE_UUID }],
      });
    }
    invalidate.mockRestore();
  });

  it("explains an incomplete open count and keeps the poll unsigned", async () => {
    write.mockRejectedValueOnce(
      new ChainOperationError(
        "rejected",
        "POLL_COUNT_UNVERIFIED",
        "POLL_COUNT_UNVERIFIED"
      )
    );
    const { queueDrop, hook } = render();
    await act(async () => {
      expect(await hook.result.current.send?.(bodyOf())).toBe(false);
    });
    expect(queueDrop).not.toHaveBeenCalled();
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining(
          "We couldn't verify how many polls are open in this wave. Nothing was signed."
        ),
      })
    );
  });

  it("queues nothing when the poll isn't made, and keeps the draft", async () => {
    write.mockRejectedValueOnce(
      new ChainOperationError("rejected", "A poll needs 2 to 32 choices.")
    );
    const { queueDrop, hook } = render();

    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });

    expect(sent).toBe(false);
    expect(queueDrop).not.toHaveBeenCalled();
    expect(scheduleIndexRefresh).not.toHaveBeenCalled();
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        title: "Couldn't make this poll on the 6529 Network.",
        description: expect.stringContaining(
          "Nothing was sent. Your poll is still here."
        ),
      })
    );
  });

  it("says the fee was charged, and not that nothing was sent, when a block refused the poll", async () => {
    write.mockImplementationOnce(
      async (
        _config: unknown,
        _wallet: unknown,
        input: { readonly onStage?: (stage: string) => void }
      ) => {
        input.onStage?.("wallet");
        input.onStage?.("sending");
        throw new ChainOperationError(
          "failed",
          "Refused in a block.",
          "STALE_VERSION",
          {},
          {
            status: {
              status: "failed",
              final: true,
              result: { code: 0x1001, name: "STALE_VERSION", detail: 0x80000 },
            },
          }
        );
      }
    );
    const { queueDrop, hook } = render();

    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });

    expect(sent).toBe(false);
    expect(queueDrop).not.toHaveBeenCalled();
    const description = String(mockSetToast.mock.calls[0]?.[0]?.description);
    expect(description).toContain("its fee was still charged");
    expect(description).toContain("so the poll wasn't made");
    expect(description).not.toContain("Nothing was sent");
    expect(description).toContain("Your poll is still here.");
  });

  it("says once that nothing went out when the refusal already says so", async () => {
    write.mockRejectedValueOnce(
      new ChainOperationError(
        "rejected",
        "Making a poll doesn't work in 6529 Desktop yet. Nothing was signed. Open this wave on 6529.io in your web browser to do it."
      )
    );
    const { hook } = render();

    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });

    const description = String(mockSetToast.mock.calls[0]?.[0]?.description);
    expect(description).toContain("Nothing was signed.");
    expect(description).not.toContain("Nothing was sent.");
    expect(description).toContain("Your poll is still here.");
  });

  it("adds that nothing was sent when the 6529 Network doesn't have today's TDH yet", async () => {
    write.mockRejectedValueOnce(
      new ChainOperationError(
        "rejected",
        "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later."
      )
    );
    const { queueDrop, hook } = render();

    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });

    expect(queueDrop).not.toHaveBeenCalled();
    expect(mockSetToast.mock.calls[0]?.[0]?.description).toBe(
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later. Nothing was sent. Your poll is still here."
    );
  });

  it("says nothing when the wallet prompt is declined", async () => {
    write.mockRejectedValueOnce(
      Object.assign(new Error("User rejected the request."), { code: 4001 })
    );
    const { queueDrop, hook } = render();

    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });

    expect(queueDrop).not.toHaveBeenCalled();
    expect(mockSetToast).not.toHaveBeenCalled();
  });

  it("posts the message of a poll sent that no block held yet, naming it", async () => {
    write.mockRejectedValueOnce(new ChainPollPendingError(receipt));
    const { queueDrop, hook } = render();

    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });

    expect(sent).toBe(true);
    expect(queueDrop.mock.calls[0]?.[0]).toMatchObject({
      drop: messageNamingPoll(drop(), receipt),
    });
    // The message is only queued, and the draft can land up to an hour on.
    expect(mockSetToast).toHaveBeenCalledWith({
      message:
        "Your poll was sent to the 6529 Network but isn't in a block yet. Your message is on its way. The poll shows on it if a block takes it within the hour.",
      type: "warning",
    });
  });

  it("sends the same poll with the same draft again when its message wasn't queued", async () => {
    write.mockResolvedValueOnce(receipt);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);

    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });
    expect(sent).toBe(false);
    expect(mockSetToast).toHaveBeenCalledWith({
      message:
        "Your poll is on the 6529 Network, but its message wasn't posted. Send it again without changing it or leaving this page, and the same poll goes with it.",
      type: "warning",
    });

    queueDrop.mockReturnValue(true);
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });
    expect(sent).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect(queueDrop.mock.calls[1]?.[0]).toMatchObject({
      drop: messageNamingPoll(drop(), receipt),
    });
  });

  it("offers to post the same message again, with no new poll, when 6529.io refuses it after queuing it", async () => {
    write.mockResolvedValueOnce(receipt);
    const callerOnError = jest.fn((_error: unknown) => false);
    const { queueDrop, hook } = render();
    await act(async () => {
      await hook.result.current.send?.({
        ...bodyOf(),
        dropId: "temp-1",
        onError: callerOnError,
      });
    });
    const queued = queueDrop.mock.calls[0]?.[0] as DropMutationBody;
    mockSetToast.mockClear();

    // The composer has cleared; then 6529.io refuses the message.
    const refusal = new Error("Request failed with status 500");
    let handled: boolean | void = true;
    act(() => {
      handled = queued.onError?.(refusal);
    });

    // The composer's own failure handling still runs, but its toast is left
    // out: this one is the only one.
    expect(callerOnError).toHaveBeenCalledWith(
      refusal,
      expect.objectContaining({ draftRestored: expect.any(Function) })
    );
    expect(handled).toBe(true);
    expect(mockSetToast).toHaveBeenCalledTimes(1);
    const offer = mockSetToast.mock.calls[0]?.[0] as AppToastInput;
    expect(offer).toMatchObject({
      type: "warning",
      title: "Your poll's message wasn't posted.",
      description:
        "The poll is on the 6529 Network. Post its message again and the same poll goes with it, with no new fee.",
      autoClose: false,
    });
    expect(offer.action?.label).toBe("Post again");

    act(() => {
      offer.action?.onClick?.();
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    const again = queueDrop.mock.calls[1]?.[0] as DropMutationBody;
    expect(again.drop).toEqual(messageNamingPoll(drop(), receipt));
    expect(again.drop.client_drop_id).toBe(drop().client_drop_id);
    expect(again.dropId).toBeNull();

    // Once only.
    act(() => {
      offer.action?.onClick?.();
    });
    expect(queueDrop).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      "the safety check",
      {
        status: 422,
        response: { body: { code: "CONTENT_MODERATION_REJECTED" } },
      },
      "This post couldn't be submitted because it was flagged by the safety check. Please review it and try again.",
    ],
    [
      "a suspended identity",
      { status: 403, response: { body: { code: "PROFILE_SUSPENDED" } } },
      "Profile suspended.",
    ],
  ])(
    "says in its one toast that 6529.io refused the message for %s",
    async (_name, refusal, reason) => {
      write.mockResolvedValueOnce(receipt);
      const { queueDrop, hook } = render();
      await act(async () => {
        await hook.result.current.send?.(bodyOf());
      });
      mockSetToast.mockClear();

      let handled: boolean | void = false;
      act(() => {
        handled = (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
          refusal
        );
      });

      expect(handled).toBe(true);
      expect(mockSetToast).toHaveBeenCalledTimes(1);
      expect(mockSetToast.mock.calls[0]?.[0]).toMatchObject({
        type: "warning",
        title: "Your poll's message wasn't posted.",
        description: `${reason} The poll is on the 6529 Network. Post its message again and the same poll goes with it, with no new fee.`,
      });
    }
  );

  it.each([
    [
      "without its reply when the message it replied to is gone",
      new Error("Invalid reply. Drop parent/1 doesn't exist"),
      undefined,
    ],
    [
      "with its reply when 6529.io refused it for another reason",
      new Error("Request failed with status 500"),
      { drop_id: "parent", drop_part_id: 1 },
    ],
  ])("posts a reply's message again %s", async (_name, refusal, replyTo) => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    const reply = drop({ reply_to: { drop_id: "parent", drop_part_id: 1 } });
    await act(async () => {
      await hook.result.current.send?.(bodyOf(reply));
    });
    act(() => {
      (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(refusal);
    });
    const offer = mockSetToast.mock.calls.at(-1)?.[0] as AppToastInput;

    act(() => {
      offer.action?.onClick?.();
    });
    expect(write).toHaveBeenCalledTimes(1);
    const again = queueDrop.mock.calls[1]?.[0] as DropMutationBody;
    expect(again.drop.reply_to).toEqual(replyTo);
    expect(again.drop.metadata).toEqual(
      messageNamingPoll(reply, receipt).metadata
    );
  });

  it("leaves out Post again when the composer put the draft back, whose next send posts the same poll", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    const reply = drop({ reply_to: { drop_id: "parent", drop_part_id: 1 } });
    // The composer was empty, so it puts the draft back without its reply.
    const composerOnError = jest.fn(
      (_error: unknown, report?: DropErrorReport) => {
        report?.draftRestored();
        return true;
      }
    );
    await act(async () => {
      await hook.result.current.send?.({
        ...bodyOf(reply),
        onError: composerOnError,
      });
    });
    mockSetToast.mockClear();

    act(() => {
      (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
        new Error("Invalid reply. Drop parent/1 doesn't exist")
      );
    });

    expect(composerOnError).toHaveBeenCalledTimes(1);
    expect(mockSetToast).toHaveBeenCalledTimes(1);
    expect(mockSetToast.mock.calls[0]?.[0]).toEqual({
      type: "warning",
      title: "Your poll's message wasn't posted.",
      description:
        "The poll is on the 6529 Network, and its message is back in the composer. Send it unchanged before you leave the page, and the same poll goes with it, with no new fee.",
      autoClose: false,
      toastId: `chain-poll-message-${receipt.pollId.toLowerCase()}-0`,
    });

    // The draft that came back, without its reply, posts the same poll.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("still offers Post again when the composer's own handler throws", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    const broken = new Error("The editor is gone.");
    await act(async () => {
      await hook.result.current.send?.({
        ...bodyOf(),
        onError: () => {
          throw broken;
        },
      });
    });
    mockSetToast.mockClear();

    act(() => {
      expect(() =>
        (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
          new Error("Request failed with status 500")
        )
      ).toThrow(broken);
    });

    expect(mockSetToast).toHaveBeenCalledTimes(1);
    const offer = mockSetToast.mock.calls[0]?.[0] as AppToastInput;
    expect(offer.action?.label).toBe("Post again");
    act(() => {
      offer.action?.onClick?.();
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("sends the same poll with its draft after 6529.io refused the message", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    act(() => {
      (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
        new Error("Request failed with status 500")
      );
    });
    const offer = mockSetToast.mock.calls.at(-1)?.[0] as AppToastInput;

    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );

    // The toast's action then posts nothing more.
    act(() => {
      offer.action?.onClick?.();
    });
    expect(queueDrop).toHaveBeenCalledTimes(2);
  });

  it("still posts a refused message's poll after another poll was sent", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    act(() => {
      (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
        new Error("Request failed with status 500")
      );
    });
    const offer = mockSetToast.mock.calls.at(-1)?.[0] as AppToastInput;

    // The author sends a different poll before taking up the offer.
    const other: ChainPollReceipt = {
      ...receipt,
      pollId: `0x${"EF".repeat(32)}`,
      txId: `0x${"c4".repeat(32)}`,
    };
    write.mockResolvedValueOnce(other);
    const changed = drop({
      client_drop_id: "1c8e5b2f-3d40-4e6f-9a01-b2c3d4e5f607",
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(changed, other)
    );

    // The first poll's message is still posted, once, with no new poll.
    act(() => {
      offer.action?.onClick?.();
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect(queueDrop).toHaveBeenCalledTimes(3);
    expect((queueDrop.mock.calls[2]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
    act(() => {
      offer.action?.onClick?.();
    });
    expect(queueDrop).toHaveBeenCalledTimes(3);
  });

  it("sends each refused message's own poll with its draft, not only the last one's", async () => {
    const other: ChainPollReceipt = {
      ...receipt,
      pollId: `0x${"EF".repeat(32)}`,
      txId: `0x${"c4".repeat(32)}`,
    };
    const changed = drop({
      client_drop_id: "1c8e5b2f-3d40-4e6f-9a01-b2c3d4e5f607",
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    write.mockResolvedValueOnce(receipt).mockResolvedValueOnce(other);
    const { queueDrop, hook } = render();
    const refuseLast = () =>
      act(() => {
        (queueDrop.mock.calls.at(-1)?.[0] as DropMutationBody).onError?.(
          new Error("Request failed with status 500")
        );
      });
    // Both messages are refused after the queue took them.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    refuseLast();
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    refuseLast();

    // The first draft, sent again, posts its own poll's message.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[2]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
    // And so does the second.
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[3]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(changed, other)
    );
  });

  it("keeps each draft's poll when the queue refuses two drafts' messages in turn", async () => {
    const other: ChainPollReceipt = {
      ...receipt,
      pollId: `0x${"EF".repeat(32)}`,
      txId: `0x${"c4".repeat(32)}`,
    };
    const changed = drop({
      client_drop_id: "1c8e5b2f-3d40-4e6f-9a01-b2c3d4e5f607",
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    write.mockResolvedValueOnce(receipt).mockResolvedValueOnce(other);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    // Neither message is queued.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);

    // Each draft, sent again, posts its own poll's message, with no new poll.
    queueDrop.mockReturnValue(true);
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[2]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
    expect((queueDrop.mock.calls[3]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(changed, other)
    );
  });

  it("keeps a draft's poll for its next send while another draft's message posts", async () => {
    const other: ChainPollReceipt = {
      ...receipt,
      pollId: `0x${"EF".repeat(32)}`,
      txId: `0x${"c4".repeat(32)}`,
    };
    const changed = drop({
      client_drop_id: "1c8e5b2f-3d40-4e6f-9a01-b2c3d4e5f607",
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    write.mockResolvedValueOnce(receipt).mockResolvedValueOnce(other);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    // The first message isn't queued; the second draft's is.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    queueDrop.mockReturnValue(true);
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);

    // The first draft, sent again, still posts its own poll's message.
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[2]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("makes a new poll for a changed draft", async () => {
    write.mockResolvedValueOnce(receipt);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });

    write.mockResolvedValueOnce({ ...receipt, txId: `0x${"c4".repeat(32)}` });
    queueDrop.mockReturnValue(true);
    const changed = drop({
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    await act(async () => {
      await hook.result.current.send?.(bodyOf(changed));
    });
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("makes a new poll for the same draft after a switch to another wallet, and keeps each wallet its own", async () => {
    write.mockResolvedValueOnce(receipt).mockResolvedValueOnce(otherReceipt);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });

    // 6529.io links a poll only to a message by the poll's author, so the
    // other wallet's send makes its own poll.
    mockAccount = OTHER_WALLET;
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), otherReceipt)
    );

    // Back on the first wallet, its own poll goes with the draft, and
    // nothing is signed.
    mockAccount = WALLET;
    queueDrop.mockReturnValue(true);
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[2]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("refuses a second poll while one is on its way", async () => {
    let finish: (value: ChainPollReceipt) => void = () => undefined;
    // A second poll, were it let through, would be made: the refusal is
    // what the test sees, not a failed write.
    write.mockResolvedValue(receipt);
    write.mockReturnValueOnce(
      new Promise<ChainPollReceipt>((resolve) => {
        finish = resolve;
      })
    );
    const { queueDrop, hook } = render();

    let first: false | Promise<boolean> | undefined;
    act(() => {
      first = hook.result.current.send?.(bodyOf());
    });
    expect(hook.result.current.stage).toBe("preparing");
    let second: false | Promise<boolean> | undefined;
    act(() => {
      second = hook.result.current.send?.(bodyOf());
    });
    expect(second).toBe(false);
    expect(mockSetToast).toHaveBeenCalledWith({
      message:
        "Your last poll is still on its way. Wait for it before you send another.",
      type: "error",
    });

    await act(async () => {
      finish(receipt);
      await first;
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(1);
    expect(hook.result.current.stage).toBeNull();
  });

  it.each([
    [
      "checking",
      "This site is still checking whether this wave moved to the 6529 Network, so nothing was sent. Try again in a moment.",
    ],
    [
      "unavailable",
      "This site couldn't check whether this wave moved to the 6529 Network, so nothing was sent. Reload the page and try again.",
    ],
  ] as const)(
    "refuses while the wave's part in the move is %s, before anything is read or signed",
    (check, sentence) => {
      mockWriteCheck = check;
      // A receipt for a write let through by mistake, so the test fails on
      // its own expectations, not on a missing receipt afterwards.
      write.mockResolvedValue(receipt);
      const { queueDrop, hook } = render();

      let sent: false | Promise<boolean> | undefined;
      act(() => {
        sent = hook.result.current.send?.(bodyOf());
      });

      expect(sent).toBe(false);
      expect(write).not.toHaveBeenCalled();
      expect(queueDrop).not.toHaveBeenCalled();
      expect(mockSetToast).toHaveBeenCalledWith({
        type: "error",
        message: sentence,
      });
      expect(hook.result.current.stage).toBeNull();
    }
  );

  it("says its own first line while the poll is made", () => {
    expect(chainPollPreparing("en-US")).toBe("Getting your poll ready.");
  });
});

describe("a draft whose poll is made but whose message isn't posted", () => {
  const MINUTE = 60_000;
  const STAYS_OPEN = "A poll has to stay open for at least 10 minutes.";
  let clock: jest.SpyInstance<number, []>;

  // With the page's wallet, as the composer has.
  const refusalOf = (request: ApiCreateDropRequest) =>
    renderHook(() => useChainPollDraftRefusal(), { wrapper }).result.current(
      request
    );

  /** Sends the draft once, a day before it closes. */
  const sendADayBefore = async (
    hook: ReturnType<typeof render>["hook"],
    body: DropMutationBody = bodyOf()
  ) => {
    clock.mockReturnValue(CLOSE - 24 * 60 * MINUTE);
    await act(async () => {
      await hook.result.current.send?.(body);
    });
  };

  beforeEach(() => {
    clock = jest.spyOn(Date, "now");
  });

  afterEach(() => {
    clock.mockRestore();
  });

  it("isn't refused before the upload when the queue refused its message and the close is 9 minutes away", async () => {
    write.mockResolvedValueOnce(receipt);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    await sendADayBefore(hook);

    clock.mockReturnValue(CLOSE - 9 * MINUTE);
    expect(refusalOf(drop())).toBeNull();

    // The resend posts the same poll's message, and signs nothing.
    queueDrop.mockReturnValue(true);
    let sent: boolean | undefined;
    await act(async () => {
      sent = await hook.result.current.send?.(bodyOf());
    });
    expect(sent).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("isn't refused before the upload when 6529.io refused its message and the draft came back without its reply", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    const reply = drop({ reply_to: { drop_id: "parent", drop_part_id: 1 } });
    await sendADayBefore(hook, bodyOf(reply));
    act(() => {
      (queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
        new Error("Invalid reply. Drop parent/1 doesn't exist")
      );
    });

    clock.mockReturnValue(CLOSE - 9 * MINUTE);
    expect(refusalOf(drop())).toBeNull();

    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(drop(), receipt)
    );
  });

  it("still refuses another draft closing as soon", async () => {
    write.mockResolvedValueOnce(receipt);
    const { hook } = render(jest.fn((_body: DropMutationBody) => false));
    await sendADayBefore(hook);

    clock.mockReturnValue(CLOSE - 9 * MINUTE);
    const other = drop({
      poll: {
        options: new Set(["Red", "Green"]),
        multichoice: true,
        anonymous: true,
        only_droppers_can_respond: false,
        closing_time: CLOSE,
      },
    });
    expect(refusalOf(other)).toBe(STAYS_OPEN);
  });

  it("is refused before the upload for another wallet, whose send makes a new poll", async () => {
    write.mockResolvedValueOnce(receipt);
    const { hook } = render(jest.fn((_body: DropMutationBody) => false));
    await sendADayBefore(hook);

    clock.mockReturnValue(CLOSE - 9 * MINUTE);
    expect(refusalOf(drop())).toBeNull();
    mockAccount = OTHER_WALLET;
    expect(refusalOf(drop())).toBe(STAYS_OPEN);
  });

  it("is refused before the upload again once its message is posted", async () => {
    write.mockResolvedValueOnce(receipt);
    const queueDrop = jest.fn((_body: DropMutationBody) => false);
    const { hook } = render(queueDrop);
    await sendADayBefore(hook);
    queueDrop.mockReturnValue(true);
    await act(async () => {
      await hook.result.current.send?.(bodyOf());
    });
    expect(queueDrop).toHaveBeenCalledTimes(2);

    // Sent again unchanged, it would be a new poll, which closes too soon.
    clock.mockReturnValue(CLOSE - 9 * MINUTE);
    expect(refusalOf(drop())).toBe(STAYS_OPEN);
  });

  it("posts nothing more from an earlier composer's Post again once a later composer posted the message", async () => {
    write.mockResolvedValueOnce(receipt);
    const first = render();
    await sendADayBefore(first.hook, { ...bodyOf(), dropId: "temp-1" });
    act(() => {
      (first.queueDrop.mock.calls[0]?.[0] as DropMutationBody).onError?.(
        new Error("Request failed with status 500")
      );
    });
    const offer = mockSetToast.mock.calls.at(-1)?.[0] as AppToastInput;
    expect(offer.action?.label).toBe("Post again");
    first.hook.unmount();

    // The page opens the wave's composer again, and the draft is sent.
    const second = render();
    await act(async () => {
      await second.hook.result.current.send?.(bodyOf());
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(second.queueDrop).toHaveBeenCalledTimes(1);
    expect(
      (second.queueDrop.mock.calls[0]?.[0] as DropMutationBody).drop
    ).toEqual(messageNamingPoll(drop(), receipt));

    act(() => {
      offer.action?.onClick?.();
    });
    expect(first.queueDrop).toHaveBeenCalledTimes(1);
    expect(second.queueDrop).toHaveBeenCalledTimes(1);
  });
});

describe("localized poll feedback", () => {
  beforeEach(() => {
    mockLocale = "de-DE";
    jest.spyOn(localeDictionaries, "getLocaleDictionary").mockReturnValue({
      "chainIdentity.waves.poll.refused.desktop":
        "In 6529 Desktop ist das noch nicht möglich. Nichts wurde signiert.",
      "chainIdentity.waves.poll.stillHere": "Deine Umfrage ist noch da.",
      "chainIdentity.waves.poll.kept":
        "Nichts wurde gesendet. Deine Umfrage ist noch da.",
      "chainIdentity.waves.poll.failed": "Umfrage fehlgeschlagen.",
      "chainIdentity.waves.poll.refused.choices":
        "Wähle {min} bis {max} Optionen.",
      "chainIdentity.waves.poll.refused.stale":
        "Die TDH-Aktualisierung lief während der Signatur.",
      "chainIdentity.action.failedCharged":
        "Die Gebühr wurde berechnet. {reason}",
      "chainIdentity.waves.poll.postAgain": "Erneut posten",
      "wavesMove.pollCountUnverified":
        "Die Anzahl ist unbestätigt. Nichts wurde signiert.",
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("interpolates the writer's choice bounds before upload", () => {
    const request = drop();
    const refusal = renderHook(() => useChainPollDraftRefusal()).result.current;
    request.poll?.options.delete("Blue");
    expect(refusal(request)).toBe("Wähle 2 bis 32 Optionen.");
    expect(write).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "states that nothing was signed just once (Desktop %s)",
    async (desktop) => {
      mockInDesktop = desktop;
      const reason = desktop
        ? "In 6529 Desktop ist das noch nicht möglich. Nichts wurde signiert."
        : "Die Anzahl ist unbestätigt. Nichts wurde signiert.";
      if (desktop) {
        expect(
          renderHook(() => useChainPollDraftRefusal()).result.current(drop())
        ).toBe(reason);
      }
      write.mockRejectedValueOnce(
        desktop
          ? new ChainOperationError(
              "rejected",
              "Making a poll doesn't work in 6529 Desktop yet. Nothing was signed. Open this wave on 6529.io in your web browser to do it."
            )
          : new ChainOperationError(
              "rejected",
              "POLL_COUNT_UNVERIFIED",
              "POLL_COUNT_UNVERIFIED"
            )
      );
      const { queueDrop, hook } = render();
      await act(async () => {
        expect(await hook.result.current.send?.(bodyOf())).toBe(false);
      });
      expect(queueDrop).not.toHaveBeenCalled();
      expect(mockSetToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          title: "Umfrage fehlgeschlagen.",
          description: reason + " Deine Umfrage ist noch da.",
        })
      );
    }
  );

  it("retains the separate fee warning when a block refuses a signed poll", async () => {
    write.mockImplementationOnce(
      async (
        _config: unknown,
        _wallet: unknown,
        input: { readonly onStage: (stage: string) => void }
      ) => {
        input.onStage("sending");
        throw new ChainOperationError(
          "failed",
          "Refused in a block.",
          "STALE_VERSION",
          {},
          {
            status: {
              status: "failed",
              final: true,
              result: { code: 0x1001, name: "STALE_VERSION", detail: 0x80000 },
            },
          }
        );
      }
    );
    const { queueDrop, hook } = render();
    await act(async () => {
      expect(await hook.result.current.send?.(bodyOf())).toBe(false);
    });
    expect(queueDrop).not.toHaveBeenCalled();
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description:
          "Die Gebühr wurde berechnet. Die TDH-Aktualisierung lief während der Signatur. Deine Umfrage ist noch da.",
      })
    );
  });

  it("keeps the author's poll document and reuses its receipt from Post again", async () => {
    write.mockResolvedValueOnce(receipt);
    const { queueDrop, hook } = render();
    const body = bodyOf();
    await act(async () => {
      expect(await hook.result.current.send?.(body)).toBe(true);
    });
    expect(write).toHaveBeenCalledWith(
      { chains: [] },
      WALLET,
      expect.objectContaining({
        scope: WAVE_UUID,
        waveId: WAVE_UUID,
        question: "Which one?",
        options: ["Red", "Blue"],
        closeTime: CLOSE,
      })
    );
    const queued = queueDrop.mock.calls[0]?.[0] as DropMutationBody;
    act(() => {
      queued.onError?.(new Error("Request failed with status 500"));
    });
    const offer = mockSetToast.mock.calls.at(-1)?.[0] as AppToastInput;
    expect(offer.action?.label).toBe("Erneut posten");
    act(() => {
      offer.action?.onClick?.();
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(queueDrop).toHaveBeenCalledTimes(2);
    expect((queueDrop.mock.calls[1]?.[0] as DropMutationBody).drop).toEqual(
      messageNamingPoll(body.drop, receipt)
    );
  });
});
