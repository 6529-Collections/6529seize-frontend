import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";

// The signing code fails to load, as its chunk can after a deploy or on a
// dropped connection. Importing it at all throws.
jest.mock("@/lib/device-signing/sign-write", () => {
  throw Object.assign(new Error("Loading chunk failed"), {
    name: "ChunkLoadError",
  });
});

let mockEnabled = true;
jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => mockEnabled,
}));

const mockNoteChunkFailure = jest.fn();
jest.mock("@/components/providers/walletChunkRecovery", () => ({
  noteWalletChunkFailure: (error: unknown) => mockNoteChunkFailure(error),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  commonApiDelete: jest.fn(),
}));

import {
  isSignedWriteCancelled,
  subscribeToSigningUnavailable,
} from "@/lib/device-signing/signing-decision";
import { commonApiPost } from "@/services/api/common-api";
import { postDrop, sendDropReaction } from "@/services/api/signed-drop-writes";

const postMock = commonApiPost as jest.Mock;
const body = {
  wave_id: "wave-1",
  parts: [{ content: "gm", media: [], quoted_drop: null }],
} as unknown as ApiCreateDropRequest;

describe("signed drop writes when the signing code can't load", () => {
  beforeEach(() => {
    mockEnabled = true;
    mockNoteChunkFailure.mockReset();
    postMock.mockReset().mockResolvedValue({ id: "drop" });
  });

  it("sends nothing, cancels the write and asks the page to say reload", async () => {
    const unavailable = jest.fn();
    const unsubscribe = subscribeToSigningUnavailable(unavailable);

    const error = await postDrop(body).then(
      () => null,
      (reason: unknown) => reason
    );

    expect(isSignedWriteCancelled(error)).toBe(true);
    expect(postMock).not.toHaveBeenCalled();
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(mockNoteChunkFailure).toHaveBeenCalledWith(
      expect.objectContaining({ name: "ChunkLoadError" })
    );
    unsubscribe();
  });

  it("cancels a reaction the same way", async () => {
    const error = await sendDropReaction({
      dropId: "drop-1",
      waveId: "wave-1",
      reaction: ":+1:",
    }).then(
      () => null,
      (reason: unknown) => reason
    );

    expect(isSignedWriteCancelled(error)).toBe(true);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("sends at once with signed posts off, never loading the signing code", () => {
    mockEnabled = false;

    void postDrop(body, { errorMode: "structured" });

    // Synchronous, and the failing module was never imported.
    expect(postMock).toHaveBeenCalledWith({
      endpoint: "drops",
      body,
      errorMode: "structured",
    });
  });
});
