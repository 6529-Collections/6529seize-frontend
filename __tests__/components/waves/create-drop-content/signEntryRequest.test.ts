import { chainEntryMaySign } from "@/components/waves/create-drop-content/chainEntryMaySign";
import {
  signEntryRequest,
  useEntryRequestSigner,
} from "@/components/waves/create-drop-content/signEntryRequest";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { renderHook } from "@testing-library/react";

jest.mock("@/components/waves/create-drop-content/chainEntryMaySign", () => ({
  chainEntryMaySign: jest.fn(),
}));

const maySign = chainEntryMaySign as jest.Mock;
const signDrop = jest.fn();
const setToast = jest.fn();
const signing = { signDrop, toChain: true, locale: "en-US" as const, setToast };

const request = (dropType = ApiDropType.Participatory): ApiCreateDropRequest =>
  ({
    wave_id: "wave-1",
    drop_type: dropType,
    parts: [],
    referenced_nfts: [],
    mentioned_users: [],
    metadata: [],
    signature: null,
  }) as unknown as ApiCreateDropRequest;

/** Answers the terms dialog's event the way the dialog would. */
const answerTermsWith = (result: {
  success: boolean;
  signature?: string;
  signatureMessage?: string;
}) => {
  const shown = jest.fn((event: Event) => {
    (event as CustomEvent).detail.onComplete(result);
  });
  document.addEventListener("showTermsModal", shown);
  return {
    shown,
    stop: () => document.removeEventListener("showTermsModal", shown),
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  maySign.mockResolvedValue(true);
});

describe("signEntryRequest", () => {
  it("signs nothing and opens no dialog when the 6529 Network check holds the entry", async () => {
    maySign.mockResolvedValue(false);
    const terms = answerTermsWith({ success: true, signature: "0xdef" });

    await expect(
      signEntryRequest(request(), null, signing)
    ).resolves.toBeNull();
    await expect(
      signEntryRequest(request(), "Sign these terms.", signing)
    ).resolves.toBeNull();

    expect(maySign).toHaveBeenCalledWith({
      toChain: true,
      locale: "en-US",
      setToast,
    });
    expect(signDrop).not.toHaveBeenCalled();
    expect(terms.shown).not.toHaveBeenCalled();
    terms.stop();
  });

  it("signs at once without terms, and adds the signature and its message", async () => {
    signDrop.mockResolvedValue({
      success: true,
      signature: "0xabc",
      signatureMessage: "the message",
    });

    await expect(signEntryRequest(request(), null, signing)).resolves.toEqual({
      ...request(),
      signature: "0xabc",
      signature_message: "the message",
    });
    expect(signDrop).toHaveBeenCalledWith({
      drop: request(),
      termsOfService: null,
    });
  });

  it("gives null when the wallet declines or returns no signature", async () => {
    signDrop.mockResolvedValueOnce({ success: false });
    await expect(
      signEntryRequest(request(), null, signing)
    ).resolves.toBeNull();

    signDrop.mockResolvedValueOnce({ success: true, signature: undefined });
    await expect(
      signEntryRequest(request(), null, signing)
    ).resolves.toBeNull();
  });

  it("signs through the terms dialog when there are terms", async () => {
    const terms = answerTermsWith({ success: true, signature: "0xdef" });

    await expect(
      signEntryRequest(request(), "Sign these terms.", signing)
    ).resolves.toEqual({ ...request(), signature: "0xdef" });
    expect(terms.shown).toHaveBeenCalledTimes(1);
    expect((terms.shown.mock.calls[0]![0] as CustomEvent).detail).toEqual(
      expect.objectContaining({
        drop: request(),
        termsOfService: "Sign these terms.",
      })
    );
    expect(signDrop).not.toHaveBeenCalled();
    terms.stop();
  });

  it("gives null when the author declines the terms", async () => {
    const terms = answerTermsWith({ success: false });

    await expect(
      signEntryRequest(request(), "Sign these terms.", signing)
    ).resolves.toBeNull();
    terms.stop();
  });
});

describe("useEntryRequestSigner", () => {
  const signerFor = (
    unsigned: boolean,
    participation = { signature_required: true, terms: null }
  ) =>
    renderHook(() =>
      useEntryRequestSigner({ participation, unsigned, ...signing })
    ).result.current;

  it("sends a native competition's entry as it is, with no check or signature", async () => {
    await expect(signerFor(true)(request())).resolves.toEqual(request());
    expect(maySign).not.toHaveBeenCalled();
    expect(signDrop).not.toHaveBeenCalled();
  });

  it("sends a chat drop as it is", async () => {
    const chat = request(ApiDropType.Chat);
    await expect(signerFor(false)(chat)).resolves.toBe(chat);
    expect(maySign).not.toHaveBeenCalled();
  });

  it("sends an entry as it is in a wave that asks for no signature", async () => {
    await expect(
      signerFor(false, { signature_required: false, terms: null })(request())
    ).resolves.toEqual(request());
    expect(maySign).not.toHaveBeenCalled();
  });

  it("checks, then signs, any other entry", async () => {
    signDrop.mockResolvedValue({ success: true, signature: "0xabc" });

    await expect(signerFor(false)(request())).resolves.toEqual({
      ...request(),
      signature: "0xabc",
    });
    expect(maySign.mock.invocationCallOrder[0]).toBeLessThan(
      signDrop.mock.invocationCallOrder[0]!
    );
  });
});
