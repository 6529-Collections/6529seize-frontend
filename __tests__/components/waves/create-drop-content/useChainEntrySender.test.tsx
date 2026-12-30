import { act, renderHook } from "@testing-library/react";
import {
  senderDetails,
  senderFailure,
  senderMessage,
} from "@/components/waves/create-drop-content/chainSenderFeedback";
import {
  chainEntryStageLabel,
  useChainEntrySender,
} from "@/components/waves/create-drop-content/useChainEntrySender";
import { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import * as localeDictionaries from "@/i18n/localeDictionaries";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";

const mockSubmit = jest.fn();
const mockSetToast = jest.fn();

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "de-DE",
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntrySubmit: () => mockSubmit,
  invalidateChainEntryQueries: async () => undefined,
}));
jest.mock("@/components/chain-waves/useChainViewer", () => ({
  useChainViewer: () => null,
}));
jest.mock("@/components/chain-waves/useHeldChainEntry", () => ({
  useHeldChainEntry: () => null,
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followedInBlock: () => [],
  resumeInBlock: () => undefined,
}));
jest.mock("@/lib/chain-waves/heldWrites", () => ({ heldEntryIn: () => null }));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => ({ processDropRemoved: jest.fn() }),
}));

const waveId = "a-wave";
const terms = "I agree to these terms.  確認";
const request = Object.assign(new ApiCreateDropRequest(), {
  wave_id: waveId,
  signature: "0x1234",
  parts: [{ content: "Original text", quoted_drop: null, media: [] }],
});
const render = () =>
  renderHook(() =>
    useChainEntrySender({
      waveId,
      competition: null,
      terms,
      onAllDropsAdded: undefined,
    })
  ).result;

beforeEach(() => {
  mockSetToast.mockReset();
  mockSubmit.mockReset();
  jest.spyOn(localeDictionaries, "getLocaleDictionary").mockReturnValue({
    "chainIdentity.waves.entry.preparing": "Beitrag wird vorbereitet.",
    "chainIdentity.waves.vote.stage.wallet": "Warten auf deine Wallet.",
    "chainIdentity.waves.vote.stage.sending": "Senden an das 6529 Network.",
    "chainIdentity.waves.entry.failed": "Beitrag konnte nicht gesendet werden.",
    "chainIdentity.waves.entry.refused.notTakingNow":
      "Derzeit sind keine Beiträge möglich.",
    "chainIdentity.waves.entry.refused.entryCount":
      "Dein Limit von {limit} Beiträgen ist erreicht.",
    "chainIdentity.waves.entry.kept":
      "Nichts wurde gesendet. Dein Beitrag ist noch da.",
    "chainIdentity.waves.entry.lost":
      "Nichts wurde gesendet. Dein Beitrag wurde nicht gespeichert.",
    "chainIdentity.waves.entry.pending": "Gesendet, aber noch in keinem Block.",
    "chainIdentity.waves.sender.walletError":
      "Überprüfe die Wallet-Verbindung.",
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

it("separates preparation, wallet and sending stages without translating custom preparation", () => {
  expect(chainEntryStageLabel("de-DE", "preparing")).toBe(
    "Beitrag wird vorbereitet."
  );
  expect(chainEntryStageLabel("de-DE", "preparing", "Custom")).toBe("Custom");
  expect(chainEntryStageLabel("de-DE", "wallet")).toBe(
    "Warten auf deine Wallet."
  );
  expect(chainEntryStageLabel("de-DE", "sending")).toBe(
    "Senden an das 6529 Network."
  );
});

it("localizes the refusal but forwards the original request, terms and error", async () => {
  const error = new ChainOperationError(
    "rejected",
    "This decision isn't taking entries right now."
  );
  mockSubmit.mockRejectedValueOnce(error);
  const result = render();
  const onError = jest.fn();
  await act(async () => {
    expect(
      await result.current.send?.({
        drop: request,
        dropId: null,
        keepsDraftWhenRefused: true,
        onError,
      })
    ).toBe(false);
  });
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  expect(mockSubmit.mock.calls[0]?.[0]?.request).toBe(request);
  expect(mockSubmit.mock.calls[0]?.[0]?.terms).toBe(terms);
  expect(onError.mock.calls[0]?.[0]).toBe(error);
  expect(mockSetToast).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "Beitrag konnte nicht gesendet werden.",
      description:
        "Derzeit sind keine Beiträge möglich. Nichts wurde gesendet. Dein Beitrag ist noch da.",
      type: "error",
    })
  );
});

it.each([true, false])(
  "reports a declined wallet prompt only if the draft was lost (kept %s)",
  async (keepsDraftWhenRefused) => {
    mockSubmit.mockRejectedValueOnce({ code: 4001 });
    const result = render();
    await act(async () => {
      expect(
        await result.current.send?.({
          drop: request,
          dropId: null,
          keepsDraftWhenRefused,
        })
      ).toBe(false);
    });
    if (keepsDraftWhenRefused) expect(mockSetToast).not.toHaveBeenCalled();
    else
      expect(mockSetToast).toHaveBeenCalledWith({
        type: "warning",
        message: "Nichts wurde gesendet. Dein Beitrag wurde nicht gespeichert.",
      });
  }
);

it("reports an unconfirmed send as pending without inviting a second signature", async () => {
  mockSubmit.mockRejectedValueOnce(
    new ChainEntryPendingError(
      t("en-US", "chainIdentity.waves.entry.pending"),
      null
    )
  );
  const result = render();
  const onSuccess = jest.fn();
  await act(async () => {
    expect(
      await result.current.send?.({ drop: request, dropId: null, onSuccess })
    ).toBe(true);
  });
  expect(mockSetToast).toHaveBeenCalledWith({
    message: "Gesendet, aber noch in keinem Block.",
    type: "warning",
  });
  expect(onSuccess).toHaveBeenCalledTimes(1);
  expect(mockSubmit).toHaveBeenCalledTimes(1);
});

it("recognizes exact site errors only and preserves sanitized wallet feedback", () => {
  expect(
    senderFailure(
      "de-DE",
      new ChainOperationError("rejected", "Reason", "PARTICIPATION_CLOSED"),
      "entry"
    )
  ).toBe("Derzeit sind keine Beiträge möglich.");
  expect(
    senderMessage(
      "de-DE",
      "You already have 12345 entries in this decision, the most it allows."
    )
  ).toBe("Dein Limit von 12.345 Beiträgen ist erreicht.");
  expect(senderMessage("de-DE", "Unknown 12345.")).toBe("Unknown 12345.");
  expect(senderDetails("de-DE", new Error("No wallet connection"))).toBe(
    "Überprüfe die Wallet-Verbindung."
  );
});
