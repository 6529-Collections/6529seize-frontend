import {
  runChainSettingsWrite,
  saveWaveSettingsOnChain,
} from "@/components/waves/specs/saveWaveSettingsOnChain";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { WaveSettingsRefusal } from "@/lib/chain-waves/settingsRefusal";

// The no-identity error isn't exported; a stand-in marks it.
jest.mock("@/lib/chain-waves/signing", () => ({
  isNoChainIdentity: (error: unknown) =>
    error instanceof Error && error.message === "no identity (test)",
}));

const FAILED = "Couldn't save this setting on the 6529 Network.";
const CHARGED = "The change didn't go through, and its fee was still charged.";

/** The toast a save that throws `error` shows; the editor stays open. */
async function toastOf(error: unknown) {
  const setToast = jest.fn();
  const sent = await saveWaveSettingsOnChain(
    { admin_drop_deletion_enabled: true },
    { save: jest.fn().mockRejectedValue(error), setToast, locale: "en-US" }
  );
  expect(sent).toBe(false);
  expect(setToast).toHaveBeenCalledTimes(1);
  return setToast.mock.calls[0][0];
}

describe("what a moved wave's settings save says when it goes through", () => {
  it.each([
    [
      "saved",
      { changed: true, txId: "0xt", metadataCid: "0xc" },
      {
        type: "success",
        message:
          "Saved on the 6529 Network. 6529.io shows the change once it has copied it.",
      },
    ],
    [
      "unchanged",
      { changed: false, txId: null, metadataCid: null },
      {
        type: "info",
        message:
          "The 6529 Network already has this setting, so there was nothing to sign.",
      },
    ],
  ])("says when the setting is %s", async (_name, receipt, toast) => {
    const setToast = jest.fn();
    const sent = await saveWaveSettingsOnChain(
      { admin_drop_deletion_enabled: true },
      { save: jest.fn().mockResolvedValue(receipt), setToast, locale: "en-US" }
    );
    expect(sent).toBe(true);
    expect(setToast).toHaveBeenCalledTimes(1);
    expect(setToast).toHaveBeenCalledWith(toast);
  });
});

describe("a quiet step", () => {
  it("says nothing when it goes through, and still says a failure", async () => {
    const setToast = jest.fn();
    const ok = await runChainSettingsWrite(
      () => Promise.resolve({ changed: true }),
      { setToast, locale: "en-US", write: "group", quiet: true }
    );
    expect(ok).toBe(true);
    expect(setToast).not.toHaveBeenCalled();

    const failed = await runChainSettingsWrite(
      () => Promise.reject(new Error("Request failed with status 500")),
      { setToast, locale: "en-US", write: "group", quiet: true }
    );
    expect(failed).toBe(false);
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error", title: FAILED })
    );
  });

  it("says a group that isn't in a block yet is on its way, and tells the caller", async () => {
    const setToast = jest.fn();
    const onPending = jest.fn();
    const pending = new Error("not in a block yet");
    pending.name = "ChainEntryPendingError";
    const sent = await runChainSettingsWrite(() => Promise.reject(pending), {
      setToast,
      locale: "en-US",
      write: "group",
      quiet: true,
      onPending,
    });
    expect(sent).toBe(true);
    expect(onPending).toHaveBeenCalledTimes(1);
    expect(setToast).toHaveBeenCalledWith({
      type: "info",
      message:
        "Your group was sent to the 6529 Network but isn't in a block yet. It can take a few minutes. Don't send it again until it shows.",
    });
  });

  it("says a new group on its way isn't on the wave, and that saving again makes another", async () => {
    const setToast = jest.fn();
    const pending = new Error("not in a block yet");
    pending.name = "ChainEntryPendingError";
    await runChainSettingsWrite(() => Promise.reject(pending), {
      setToast,
      locale: "en-US",
      write: "group",
      newGroup: true,
      quiet: true,
    });
    expect(setToast).toHaveBeenCalledWith({
      type: "info",
      message:
        "Your new group was sent to the 6529 Network but isn't in a block yet, so this wave doesn't use it. Saving it here again makes another group and costs another fee.",
    });
  });

  it("says a group change that changes nothing as news", async () => {
    const setToast = jest.fn();
    const sent = await runChainSettingsWrite(
      () => Promise.resolve({ changed: false }),
      { setToast, locale: "en-US", write: "group" }
    );
    expect(sent).toBe(true);
    expect(setToast).toHaveBeenCalledWith({
      type: "info",
      message:
        "This group already is what you set on the 6529 Network, so there was nothing to sign.",
    });
  });
});

describe("what a moved wave's settings save says when it is refused", () => {
  it.each([
    [
      "NOT_AUTHORIZED_FOR_OBJECT",
      "The 6529 Network didn't take this change from you. You may not be one of this wave's managers there, or its admin group changed since this page read it. Reload and try again.",
    ],
    ["NO_CHANGE", "This doesn't change any of the wave's settings."],
    ["NOT_FOUND", "This wave isn't on the 6529 Network."],
    [
      "STALE_VERSION",
      "This wave's settings changed on the 6529 Network since this page read them. Reload and try again.",
    ],
    ["WAVE_CLOSED", "This wave is closed."],
  ])(
    "words the 6529 Network's %s in the settings messages",
    async (name, words) => {
      const before = await toastOf(
        new ChainOperationError("rejected", `refused: ${name}`, name)
      );
      expect(before).toMatchObject({
        type: "error",
        title: FAILED,
        description: words,
      });
      // From a block, the fee was charged.
      const inBlock = await toastOf(
        new ChainOperationError("failed", `refused: ${name}`, name)
      );
      expect(inBlock.description).toBe(`${CHARGED} ${words}`);
    }
  );

  it("says a name's length limits", async () => {
    const toast = await toastOf(
      new WaveSettingsRefusal("nameLength", "English for logs", {
        min: "1",
        max: "250",
      })
    );
    expect(toast.description).toBe("A wave's name has 1 to 250 characters.");
  });

  it("says a wallet has no identity on the 6529 Network", async () => {
    const toast = await toastOf(new Error("no identity (test)"));
    expect(toast.description).toBe(
      "This wallet has no identity on the 6529 Network yet."
    );
  });

  it("says a save held while the connection catches up wasn't signed", async () => {
    const toast = await toastOf(
      new ChainOperationError(
        "not_ready",
        "The 6529 Network connection is catching up, so nothing was signed.",
        null,
        {}
      )
    );
    expect(toast).toMatchObject({
      type: "error",
      title: FAILED,
      description:
        "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up.",
    });
  });

  it("says the save failed for an error from neither", async () => {
    const toast = await toastOf(new Error("Request failed with status 500"));
    expect(toast).toMatchObject({ title: FAILED, description: FAILED });
  });
});
