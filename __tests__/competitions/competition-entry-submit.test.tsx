import { act, renderHook } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { useCompetitionEntrySubmit } from "@/hooks/competitions/useCompetitionEntrySubmit";
import {
  createCompetitionEntry,
  invalidateCompetition,
  invalidateCompetitionAuthors,
} from "@/services/api/competitions-api";
import { updateCompetitionEntryContent } from "@/services/api/competition-entry-edit-api";
import {
  fetchDropMetadataByIdV2,
  fetchDropV2ById,
} from "@/services/api/wave-drops-v2-api";
import { transformToApiRequest } from "@/components/waves/memes/submission/utils/artworkSubmissionRequest";
import { getInitialTraitsValues } from "@/components/waves/memes/traits/schema";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { isWalletSigningError } from "@/helpers/wallet-error.helpers";
import { AuthContext } from "@/components/auth/Auth";
import { useArtworkSubmissionMutation } from "@/components/waves/memes/submission/hooks/useArtworkSubmissionMutation";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { ProfileConnectedStatus } from "@/entities/IProfile";

jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: () => "artwork-jwt",
  getWalletAddress: () => "0xartist",
}));
jest.mock(
  "@/components/waves/memes/submission/utils/prepareProposalCard",
  () => ({ prepareProposalCard: jest.fn() })
);

let mockViewer = "viewer:self";
const mockSign = jest.fn();
jest.mock("@/hooks/competitions/useCompetitionSignature", () => ({
  useCompetitionSignatureFor: () => mockSign,
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => mockViewer,
}));
jest.mock("@/services/api/competitions-api", () => ({
  createCompetitionEntry: jest.fn(),
  invalidateCompetition: jest.fn(),
  invalidateCompetitionAuthors: jest.fn(),
}));
jest.mock("@/services/api/competition-entry-edit-api", () => ({
  updateCompetitionEntryContent: jest.fn(),
}));
jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchDropV2ById: jest.fn(),
  fetchDropMetadataByIdV2: jest.fn(),
}));
const competition = Object.assign(new ApiCompetition(), {
  id: "selected",
  wave_id: "wave",
  config_version: 3,
  participation: { signature_required: true },
});
const content = Object.assign(new ApiCreateDropRequest(), {
  wave_id: "wave",
  signature: "old-drop-signature",
  signature_message: "old-message",
  parts: [],
});
let client: QueryClient;
function setup(selected: ApiCompetition | null = competition) {
  client = new QueryClient();
  return renderHook(() => useCompetitionEntrySubmit(selected), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
beforeEach(() => {
  jest.clearAllMocks();
  mockViewer = "viewer:self";
  mockSign.mockResolvedValue({
    message: "competition-message",
    signature: "competition-signature",
  });
  jest
    .mocked(createCompetitionEntry)
    .mockResolvedValue({ id: "entry", drop_id: "saved-drop" } as never);
  jest.mocked(fetchDropV2ById).mockResolvedValue({ id: "saved-drop" } as never);
  jest
    .mocked(fetchDropMetadataByIdV2)
    .mockImplementation(async ({ priorityMetadata }) => [
      ...(priorityMetadata ?? []),
    ]);
  jest.mocked(invalidateCompetition).mockResolvedValue(undefined);
});
it("does not create an entry after a canceled signature and can sign a retry", async () => {
  const canceled = Object.assign(new Error("Canceled"), { code: 4001 });
  mockSign.mockRejectedValueOnce(canceled);
  const { result } = setup();
  await act(async () => {
    await expect(result.current(content)).rejects.toBe(canceled);
  });
  expect(createCompetitionEntry).not.toHaveBeenCalled();
  await act(async () => {
    await result.current(content);
  });
  expect(mockSign).toHaveBeenCalledTimes(2);
  expect(createCompetitionEntry).toHaveBeenCalledTimes(1);
});
it("reports a wallet failure while signing as a signing error and creates nothing", async () => {
  const walletFailure = Object.assign(new Error("Internal JSON-RPC error."), {
    code: -32603,
  });
  mockSign.mockRejectedValueOnce(walletFailure);
  const { result } = setup();
  let thrown: unknown;
  await act(async () => {
    thrown = await result.current(content).catch((error: unknown) => error);
  });
  expect(isWalletSigningError(thrown)).toBe(true);
  expect((thrown as Error).cause).toBe(walletFailure);
  expect(createCompetitionEntry).not.toHaveBeenCalled();
});
it("signs and creates in the explicit competition scope without a legacy drop signature", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current(content);
  });
  const [identity, request] = jest.mocked(createCompetitionEntry).mock
    .calls[0]!;
  expect(identity).toEqual({ waveId: "wave", competitionId: "selected" });
  expect(request).toMatchObject({
    config_version: 3,
    drop: { wave_id: "wave", signature: null },
    signature: { message: "competition-message" },
  });
  expect(request.drop).not.toHaveProperty("signature_message");
  expect(mockSign).toHaveBeenCalledWith(
    "ENTRY_CREATE",
    { drop: request.drop, drop_id: null },
    null,
    null
  );
});
it.each([true, false])(
  "preserves managed collaborators through the real artwork hook and native signature_required=%s command",
  async (signatureRequired) => {
    const selected = {
      ...competition,
      participation: {
        ...competition.participation,
        signature_required: signatureRequired,
      },
    };
    const requestAuth = jest.fn(async () => ({ success: true }));
    const client = new QueryClient();
    const { result } = renderHook(
      () => useArtworkSubmissionMutation(selected),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>
            <AuthContext.Provider
              value={{
                connectedProfile: null,
                fetchingProfile: false,
                receivedProfileProxies: [],
                activeProfileProxy: null,
                connectionStatus: ProfileConnectedStatus.NOT_CONNECTED,
                showWaves: false,
                sessionUpgradeRequired: false,
                requestAuth,
                setToast: jest.fn(),
                setActiveProfileProxy: jest.fn(() => Promise.resolve()),
              }}
            >
              {children}
            </AuthContext.Provider>
          </QueryClientProvider>
        ),
      }
    );
    await act(async () => {
      const submitted = await result.current.submitArtwork(
        {
          waveId: "wave",
          waveName: "Native artwork",
          termsOfService: "Terms",
          existingMedia: {
            url: "ipfs://managed-artwork",
            mimeType: "image/png",
          },
          traits: { ...getInitialTraitsValues(), title: "Managed artwork" },
          collaborators: [
            {
              id: "artist-2",
              handle: "artist2",
              display: "Artist 2",
              pfp: null,
            },
          ],
          isAdditionalActionPromised: false,
        },
        "0xartist",
        false,
        {
          expectedAuthStateFingerprint: getAuthStateFingerprint({
            walletAddress: "0xartist",
            jwt: "artwork-jwt",
          }),
          identityChangedMessage: "Wallet changed",
        }
      );
      expect(submitted?.id).toBe("saved-drop");
    });
    expect(requestAuth).toHaveBeenCalledTimes(1);
    const request = jest.mocked(createCompetitionEntry).mock.calls[0]![1];
    expect(request.drop).toMatchObject({
      wave_id: "wave",
      collaborator_ids: ["artist-2"],
      title: "Managed artwork",
      signature: null,
      parts: [
        { media: [{ url: "ipfs://managed-artwork", mime_type: "image/png" }] },
      ],
    });
    for (const field of [
      "signature_message",
      "signer_address",
      "is_safe_signature",
    ])
      expect(request.drop).not.toHaveProperty(field);
    if (signatureRequired) {
      expect(mockSign).toHaveBeenCalledTimes(1);
      expect(mockSign.mock.calls[0]![1].drop).toBe(request.drop);
      expect(request.signature?.message).toBe("competition-message");
    } else {
      expect(mockSign).not.toHaveBeenCalled();
      expect(request).not.toHaveProperty("signature");
    }
  }
);

it.each([true, false])(
  "submits artwork with native signature_required=%s without legacy signer fields and retains its retry command",
  async (signatureRequired) => {
    const artwork = Object.assign(
      transformToApiRequest({
        waveId: "wave",
        traits: {
          ...getInitialTraitsValues(),
          title: " Native artwork ",
          description: "Artwork with managed artist credits",
          artist: "Artist",
        },
        media: {
          url: "ipfs://native-artwork",
          mime_type: "image/png",
          media_upload_id: "artwork-upload",
        },
        signerAddress: "0xartist",
        isSafeSignature: true,
        isAdditionalActionPromised: true,
      }),
      {
        collaborator_ids: ["artist-2"],
        signature: "legacy-drop-signature",
        signature_message: "legacy-drop-message",
        reply_to: { drop_id: "parent-drop", drop_part_id: 1 },
      }
    );
    jest
      .mocked(createCompetitionEntry)
      .mockRejectedValueOnce(new Error("Offline"));
    const { result } = setup({
      ...competition,
      participation: {
        ...competition.participation,
        signature_required: signatureRequired,
      },
    });
    await act(async () => {
      await expect(result.current(artwork)).rejects.toThrow("Offline");
    });
    const request = jest.mocked(createCompetitionEntry).mock.calls[0]![1];
    expect(request.drop).toEqual({
      wave_id: "wave",
      drop_type: ApiDropType.Participatory,
      is_additional_action_promised: true,
      title: "Native artwork",
      parts: artwork.parts,
      referenced_nfts: artwork.referenced_nfts,
      mentioned_users: artwork.mentioned_users,
      metadata: artwork.metadata,
      collaborator_ids: ["artist-2"],
      reply_to: artwork.reply_to,
      signature: null,
    });
    for (const field of [
      "signature_message",
      "signer_address",
      "is_safe_signature",
    ])
      expect(request.drop).not.toHaveProperty(field);
    if (signatureRequired) {
      expect(mockSign).toHaveBeenCalledWith(
        "ENTRY_CREATE",
        { drop: request.drop, drop_id: null },
        null,
        null
      );
      expect(mockSign.mock.calls[0]![1].drop).toBe(request.drop);
    } else {
      expect(mockSign).not.toHaveBeenCalled();
      expect(request).not.toHaveProperty("signature");
    }
    await act(async () => {
      await result.current({
        ...artwork,
        signature: "other-legacy-signature",
        signature_message: "other-legacy-message",
        signer_address: "0xother-legacy-signer",
        is_safe_signature: false,
      });
    });
    const retry = jest.mocked(createCompetitionEntry).mock.calls[1]![1];
    expect(retry).toBe(request);
    expect(retry.idempotency_key).toBe(request.idempotency_key);
    expect(mockSign).toHaveBeenCalledTimes(signatureRequired ? 1 : 0);
    expect(artwork.signer_address).toBe("0xartist");
    expect(artwork.is_safe_signature).toBe(true);
    expect(artwork.signature).toBe("legacy-drop-signature");
  }
);
it("reuses the same signed command after an uncertain create response", async () => {
  jest
    .mocked(createCompetitionEntry)
    .mockRejectedValueOnce(new Error("Offline"));
  const { result } = setup();
  await act(async () => {
    await expect(result.current(content)).rejects.toThrow("Offline");
  });
  await act(async () => {
    await result.current(content);
  });
  expect(jest.mocked(createCompetitionEntry).mock.calls[0]).toEqual(
    jest.mocked(createCompetitionEntry).mock.calls[1]
  );
  expect(mockSign).toHaveBeenCalledTimes(1);
});
it("retains the command after accepted creation even when hydration is temporarily unavailable", async () => {
  jest.mocked(fetchDropV2ById).mockRejectedValueOnce({ status: 404 });
  const { result } = setup();
  await act(async () => {
    await expect(result.current(content)).rejects.toEqual({ status: 404 });
  });
  await act(async () => {
    await result.current(content);
  });
  expect(jest.mocked(createCompetitionEntry).mock.calls[0]).toEqual(
    jest.mocked(createCompetitionEntry).mock.calls[1]
  );
  expect(mockSign).toHaveBeenCalledTimes(1);
});
it("clears rejected commands and isolates another viewer's retry", async () => {
  jest.mocked(createCompetitionEntry).mockRejectedValueOnce({ status: 409 });
  const { result, rerender } = setup();
  await act(async () => {
    await expect(result.current(content)).rejects.toEqual({ status: 409 });
  });
  mockViewer = "other:self";
  rerender();
  await act(async () => {
    await result.current(content);
  });
  const requests = jest.mocked(createCompetitionEntry).mock.calls;
  expect(requests[0]![1].idempotency_key).not.toBe(
    requests[1]![1].idempotency_key
  );
  expect(mockSign).toHaveBeenCalledTimes(2);
});
it.each([
  null,
  Object.assign(new ApiCompetition(), { ...competition, wave_id: "other" }),
])("rejects missing or cross-wave scope before signing", async (selected) => {
  const { result } = setup(selected);
  await act(async () => {
    await expect(result.current(content)).rejects.toThrow("scope");
  });
  expect(mockSign).not.toHaveBeenCalled();
  expect(createCompetitionEntry).not.toHaveBeenCalled();
});

describe("editing an entry", () => {
  const target = { entryId: "entry-1", dropId: "drop-1" };
  beforeEach(() => {
    jest
      .mocked(updateCompetitionEntryContent)
      .mockResolvedValue({ id: "entry-1", drop_id: "drop-1" } as never);
    jest.mocked(fetchDropV2ById).mockResolvedValue({ id: "drop-1" } as never);
    jest.mocked(invalidateCompetitionAuthors).mockResolvedValue(undefined);
  });

  it("signs the ENTRY_CREATE envelope bound to the entry and its drop and replaces the content", async () => {
    const { result } = setup();
    let saved: unknown;
    await act(async () => {
      saved = await result.current(content, target);
    });
    expect(createCompetitionEntry).not.toHaveBeenCalled();
    const [identity, entryId, request] = jest.mocked(
      updateCompetitionEntryContent
    ).mock.calls[0]!;
    expect(identity).toEqual({ waveId: "wave", competitionId: "selected" });
    expect(entryId).toBe("entry-1");
    expect(request).toMatchObject({
      config_version: 3,
      drop: { wave_id: "wave", signature: null },
      signature: { message: "competition-message" },
    });
    expect(mockSign).toHaveBeenCalledWith(
      "ENTRY_CREATE",
      { drop: request.drop, drop_id: "drop-1" },
      "entry-1",
      "drop-1"
    );
    expect(saved).toEqual({ id: "drop-1" });
    expect(invalidateCompetitionAuthors).toHaveBeenCalledWith(
      expect.anything(),
      "wave"
    );
  });

  it("writes the saved metadata after each edit, so a second edit starts from the first", async () => {
    const metadataKey = [
      QueryKey.DROP,
      { drop_id: "drop-1", view: "metadata" },
    ];
    const first = [{ data_key: "title", data_value: "After the first edit" }];
    const second = [{ data_key: "title", data_value: "After the second edit" }];
    const { result } = setup();
    client.setQueryData(metadataKey, [
      { data_key: "title", data_value: "Before" },
    ]);
    jest
      .mocked(fetchDropV2ById)
      .mockResolvedValueOnce({ id: "drop-1", metadata: first } as never)
      .mockResolvedValueOnce({ id: "drop-1", metadata: second } as never);
    await act(async () => {
      await result.current(content, target);
    });
    // Written, never removed: an open edit form keeps observing data.
    expect(client.getQueryData(metadataKey)).toEqual(first);
    await act(async () => {
      await result.current(
        { ...content, parts: [{ content: "second", media: [] }] } as never,
        target
      );
    });
    expect(client.getQueryData(metadataKey)).toEqual(second);
    expect(updateCompetitionEntryContent).toHaveBeenCalledTimes(2);
    expect(mockSign).toHaveBeenCalledTimes(2);
    expect(fetchDropMetadataByIdV2).toHaveBeenCalledWith(
      expect.objectContaining({ dropId: "drop-1", throwOnError: true })
    );
  });

  it("never caches partial metadata as complete when the full fetch fails", async () => {
    const metadataKey = [
      QueryKey.DROP,
      { drop_id: "drop-1", view: "metadata" },
    ];
    const cached = [{ data_key: "title", data_value: "Before" }];
    const { result } = setup();
    client.setQueryData(metadataKey, cached);
    jest.mocked(fetchDropV2ById).mockResolvedValueOnce({
      id: "drop-1",
      metadata: [{ data_key: "title", data_value: "Priority only" }],
    } as never);
    jest
      .mocked(fetchDropMetadataByIdV2)
      .mockRejectedValueOnce(new Error("Unavailable"));
    await act(async () => {
      await result.current(content, target);
    });
    // Kept (an open form still observes it) but stale, so the next mount
    // fetches it again.
    expect(client.getQueryData(metadataKey)).toEqual(cached);
    expect(client.getQueryState(metadataKey)?.isInvalidated).toBe(true);
  });

  it("refreshes what the accepted edit changed even when it can't be read back", async () => {
    const { result } = setup();
    const metadataKey = [
      QueryKey.DROP,
      { drop_id: "drop-1", view: "metadata" },
    ];
    // An open form observes the metadata with pre-edit priority fields.
    const readMetadata = jest.fn(async () => [
      { data_key: "title", data_value: "Before" },
    ]);
    const observer = new QueryObserver(client, {
      queryKey: metadataKey,
      queryFn: readMetadata,
      staleTime: 60_000,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await act(async () => {
      await observer.refetch();
    });
    readMetadata.mockClear();
    const invalidate = jest.spyOn(client, "invalidateQueries");
    const unreadable = new Error("Read failed");
    jest.mocked(fetchDropV2ById).mockRejectedValueOnce(unreadable);
    await act(async () => {
      // Tagged as accepted, so the form never says nothing was saved.
      await expect(result.current(content, target)).rejects.toMatchObject({
        name: "CompetitionEntryReadBackError",
        readError: unreadable,
      });
    });
    expect(updateCompetitionEntryContent).toHaveBeenCalledTimes(1);
    expect(invalidateCompetition).toHaveBeenCalled();
    expect(invalidateCompetitionAuthors).toHaveBeenCalledWith(
      expect.anything(),
      "wave"
    );
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: [QueryKey.DROPS_LEADERBOARD, { waveId: "wave" }],
      })
    );
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: [QueryKey.DROP, { drop_id: "drop-1" }],
      })
    );
    // Marked stale, not refetched: a refetch would merge the pre-edit
    // fields back in.
    expect(readMetadata).not.toHaveBeenCalled();
    expect(client.getQueryState(metadataKey)?.isInvalidated).toBe(true);
    unsubscribe();
  });

  it("reports an edit's wallet failure as a signing error and sends nothing", async () => {
    const cause = new Error("hardware wallet disconnected");
    mockSign.mockRejectedValueOnce(cause);
    const onSigning = jest.fn();
    const onSigned = jest.fn();
    const { result } = setup();
    let thrown: unknown;
    await act(async () => {
      thrown = await result
        .current(content, target, { onSigning, onSigned })
        .catch((error: unknown) => error);
    });
    expect(isWalletSigningError(thrown)).toBe(true);
    expect((thrown as Error).cause).toBe(cause);
    expect(onSigning).toHaveBeenCalledTimes(1);
    expect(onSigned).not.toHaveBeenCalled();
    expect(updateCompetitionEntryContent).not.toHaveBeenCalled();
    // Still bound to the edited entry and its drop.
    expect(mockSign).toHaveBeenCalledWith(
      "ENTRY_CREATE",
      expect.objectContaining({ drop_id: "drop-1" }),
      "entry-1",
      "drop-1"
    );
  });

  it("rethrows an edit's declined signature as is and sends nothing", async () => {
    const declined = Object.assign(new Error("User rejected"), { code: 4001 });
    mockSign.mockRejectedValueOnce(declined);
    const { result } = setup();
    await act(async () => {
      await expect(result.current(content, target)).rejects.toBe(declined);
    });
    expect(updateCompetitionEntryContent).not.toHaveBeenCalled();
  });

  it("signs every edit, even where new entries need no signature", async () => {
    const { result } = setup(
      Object.assign(new ApiCompetition(), {
        ...competition,
        participation: { signature_required: false },
      })
    );
    await act(async () => {
      await result.current(content);
    });
    expect(mockSign).not.toHaveBeenCalled();
    await act(async () => {
      await result.current(content, target);
    });
    expect(mockSign).toHaveBeenCalledWith(
      "ENTRY_CREATE",
      expect.objectContaining({ drop_id: "drop-1" }),
      "entry-1",
      "drop-1"
    );
    expect(
      jest.mocked(updateCompetitionEntryContent).mock.calls[0]![2]
    ).toMatchObject({ signature: { message: "competition-message" } });
  });

  it("never reuses a new entry's signed command for an edit", async () => {
    jest
      .mocked(createCompetitionEntry)
      .mockRejectedValueOnce(new Error("network"));
    const { result } = setup();
    await act(async () => {
      await expect(result.current(content)).rejects.toThrow("network");
    });
    await act(async () => {
      await result.current(content, target);
    });
    expect(mockSign).toHaveBeenCalledTimes(2);
    expect(mockSign).toHaveBeenLastCalledWith(
      "ENTRY_CREATE",
      expect.objectContaining({ drop_id: "drop-1" }),
      "entry-1",
      "drop-1"
    );
  });
});
