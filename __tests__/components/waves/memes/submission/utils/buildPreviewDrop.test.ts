import { buildPreviewDrop } from "@/components/waves/memes/submission/utils/buildPreviewDrop";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";

describe("buildPreviewDrop", () => {
  it("sets placeholder score and voter count for preview cards", () => {
    const previewDrop = buildPreviewDrop({
      wave: {
        id: "wave-1",
        chain_id: `0x${"ab".repeat(32)}`,
        name: "Preview Wave",
        picture: null,
        description_drop: { id: "drop-description-1" },
        voting: {
          authenticated_user_eligible: true,
          period: { min: 1, max: 2 },
          credit_type: "NIC",
          forbid_negative_votes: false,
        },
        participation: { authenticated_user_eligible: true },
        chat: { authenticated_user_eligible: true },
        wave: { admin_drop_deletion_enabled: false },
        pinned: false,
      } as any,
      traits: {
        title: "Preview Title",
        description: "Preview Description",
      } as any,
      operationalData: undefined,
      isAdditionalActionPromised: false,
      mediaSelection: {
        mediaSource: "url",
        selectedFile: null,
        externalUrl: "https://example.com/art.png",
        externalMimeType: "image/png",
        isExternalValid: true,
      },
      uploadArtworkUrl: "",
      connectedProfile: null,
    });

    expect(previewDrop.rating).toBe(6529);
    expect(previewDrop.realtime_rating).toBe(6529420);
    expect(previewDrop.rating_prediction).toBe(69420);
    expect(previewDrop.raters_count).toBe(69);
    expect(previewDrop.wave).not.toHaveProperty("stays_on_site");
    expect(previewDrop.wave.chain_id).toBe(`0x${"ab".repeat(32)}`);
  });

  it("gives a wave cached before chain ids a null chain id", () => {
    const previewDrop = buildPreviewDrop({
      wave: {
        id: "wave-1",
        name: "Preview Wave",
        picture: null,
        description_drop: { id: "drop-description-1" },
        voting: {
          authenticated_user_eligible: true,
          period: { min: 1, max: 2 },
          credit_type: "NIC",
          forbid_negative_votes: false,
        },
        participation: { authenticated_user_eligible: true },
        chat: { authenticated_user_eligible: true },
        wave: { admin_drop_deletion_enabled: false },
        pinned: false,
      } as any,
      traits: {
        title: "Preview Title",
        description: "Preview Description",
      } as any,
      operationalData: undefined,
      isAdditionalActionPromised: false,
      mediaSelection: {
        mediaSource: "url",
        selectedFile: null,
        existingMedia: null,
        externalUrl: "https://example.com/art.png",
        externalMimeType: "image/png",
        isExternalValid: true,
      },
      uploadArtworkUrl: "",
      connectedProfile: { id: "profile-1", handle: "alice" } as any,
    });

    expect(previewDrop.wave.chain_id).toBeNull();
    expect(previewDrop.author.chain_id).toBeNull();
  });

  it("copies the additional action declaration and plan into the preview drop", () => {
    const previewDrop = buildPreviewDrop({
      wave: {
        id: "wave-1",
        name: "Preview Wave",
        picture: null,
        description_drop: { id: "drop-description-1" },
        voting: {
          authenticated_user_eligible: true,
          period: { min: 1, max: 2 },
          credit_type: "NIC",
          forbid_negative_votes: false,
        },
        participation: { authenticated_user_eligible: true },
        chat: { authenticated_user_eligible: true },
        wave: { admin_drop_deletion_enabled: false },
        pinned: false,
        stays_on_site: false,
      } as any,
      traits: {
        title: "Preview Title",
        description: "Preview Description",
      } as any,
      operationalData: {
        ...createInitialState({}).operationalData,
        additional_action_plan: "A free exhibition if selected.",
      },
      isAdditionalActionPromised: true,
      mediaSelection: {
        mediaSource: "url",
        selectedFile: null,
        externalUrl: "https://example.com/art.png",
        externalMimeType: "image/png",
        isExternalValid: true,
      },
      uploadArtworkUrl: "",
      connectedProfile: null,
    });

    expect(previewDrop.is_additional_action_promised).toBe(true);
    expect(previewDrop.wave.stays_on_site).toBe(false);
    expect(previewDrop.metadata).toContainEqual({
      data_key: "additional_action_plan",
      data_value: "A free exhibition if selected.",
    });
  });
});
