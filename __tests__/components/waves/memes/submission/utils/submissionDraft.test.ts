import { createMockDrop } from "@/__tests__/utils/editDropTestUtils";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";
import { buildMemesSubmissionDraftFromDrop } from "@/components/waves/memes/submission/utils/submissionDraft";
import type { ApiDrop } from "@/generated/models/ApiDrop";

describe("buildMemesSubmissionDraftFromDrop", () => {
  it("fills missing draft fields with independent fresh submission defaults", () => {
    const drop = createMockDrop({
      title: "Early draft",
      parts: [],
      metadata: [{ data_key: "commentary", data_value: "Saved text" }],
    });
    const fresh = createInitialState({}).operationalData;
    const restored = buildMemesSubmissionDraftFromDrop(drop).operationalData;
    expect(restored).toEqual({ ...fresh, commentary: "Saved text" });

    restored.airdrop_config[0]!.address = "changed";
    restored.payment_info.payment_address = "changed";
    restored.additional_media.artist_profile_media.push("changed");
    restored.additional_media.artwork_commentary_media.push("changed");
    restored.allowlist_batches.push({
      id: "one",
      contract: "changed",
      token_ids_raw: "3",
    });

    expect(fresh.airdrop_config[0]?.address).toBe("");
    expect(fresh.payment_info.payment_address).toBe("");
    expect(fresh.additional_media.artist_profile_media).toEqual([]);
    expect(fresh.additional_media.artwork_commentary_media).toEqual([]);
    expect(fresh.allowlist_batches).toEqual([]);
    expect(createInitialState({}).operationalData).toEqual(fresh);
    expect(buildMemesSubmissionDraftFromDrop(drop).operationalData).toEqual({
      ...fresh,
      commentary: "Saved text",
    });
  });

  it("keeps legacy bio text separate and treats a null declaration as unmarked", () => {
    const drop = {
      title: "Legacy entry",
      parts: [],
      is_additional_action_promised: null,
      metadata: [
        {
          data_key: "about_artist",
          data_value: "I will send prints if selected.",
        },
      ],
    } as unknown as ApiDrop;
    const draft = buildMemesSubmissionDraftFromDrop(drop);
    expect(draft.isAdditionalActionPromised).toBe(false);
    expect(draft.operationalData.additional_action_plan).toBe("");
    expect(draft.operationalData.about_artist).toBe(
      "I will send prints if selected."
    );
  });
  it("restores the unframed media and original preview instead of nesting frames", () => {
    const source = {
      version: 1,
      layout: "landscape",
      media_url: "https://example.com/original.mp4",
      mime_type: "video/mp4",
      preview_image: "https://example.com/original-preview.png",
    };
    const drop = {
      title: "Proposal",
      parts: [
        {
          content: "",
          media: [
            { url: "ipfs://bafyframe/index.html", mime_type: "text/html" },
          ],
        },
      ],
      metadata: [
        { data_key: "proposal_frame", data_value: JSON.stringify(source) },
        {
          data_key: "additional_media",
          data_value: JSON.stringify({
            preview_image: "https://example.com/framed-preview.png",
          }),
        },
      ],
    } as ApiDrop;
    const draft = buildMemesSubmissionDraftFromDrop(drop);
    expect(draft.existingMedia).toEqual({
      url: source.media_url,
      mimeType: source.mime_type,
    });
    expect(draft.proposalFrame).toBe("landscape");
    expect(draft.operationalData.additional_media.preview_image).toBe(
      source.preview_image
    );
  });

  it("clones metadata, operational data, and existing media from a drop", () => {
    const drop = {
      title: "Fallback Title",
      is_additional_action_promised: true,
      parts: [
        {
          content: "Fallback description",
          media: [
            {
              url: "https://example.com/art.png",
              mime_type: "image/png",
            },
          ],
        },
      ],
      metadata: [
        { data_key: "title", data_value: "Cloned Title" },
        { data_key: "description", data_value: "Cloned description" },
        { data_key: "artist", data_value: "alice" },
        { data_key: "punk6529", data_value: "true" },
        { data_key: "pointsPower", data_value: "42" },
        {
          data_key: "payment_info",
          data_value: JSON.stringify({
            payment_address: "0x123",
            has_designated_payee: true,
            designated_payee_name: "Bob",
          }),
        },
        {
          data_key: "airdrop_config",
          data_value: JSON.stringify([{ address: "0xabc", count: 20 }]),
        },
        {
          data_key: "allowlist_batches",
          data_value: JSON.stringify([
            { contract: "0xdef", token_ids: "1-3, 7" },
          ]),
        },
        {
          data_key: "additional_media",
          data_value: JSON.stringify({
            artist_profile_media: ["https://example.com/profile.png"],
            artwork_commentary_media: ["https://example.com/detail.png"],
            preview_image: "https://example.com/preview.png",
            promo_video: "https://example.com/promo.mp4",
          }),
        },
        { data_key: "commentary", data_value: "Commentary" },
        { data_key: "about_artist", data_value: "About Alice" },
        {
          data_key: "additional_action_plan",
          data_value:
            "If selected, send a print to each of the top five voters.\nShipping is included.",
        },
      ],
    } as any;

    const draft = buildMemesSubmissionDraftFromDrop(drop);

    expect(draft.operationalData.additional_action_plan).toBe(
      "If selected, send a print to each of the top five voters.\nShipping is included."
    );
    expect(draft.traits.title).toBe("Cloned Title");
    expect(draft.traits.description).toBe("Cloned description");
    expect(draft.traits.artist).toBe("alice");
    expect(draft.traits.punk6529).toBe(true);
    expect(draft.traits.pointsPower).toBe(42);
    expect(draft.operationalData.payment_info).toEqual({
      payment_address: "0x123",
      has_designated_payee: true,
      designated_payee_name: "Bob",
    });
    expect(draft.operationalData.airdrop_config).toEqual([
      { id: "airdrop-0", address: "0xabc", count: 20 },
    ]);
    expect(draft.operationalData.allowlist_batches).toEqual([
      { id: "allowlist-0", contract: "0xdef", token_ids_raw: "1-3, 7" },
    ]);
    expect(draft.operationalData.additional_media.preview_image).toBe(
      "https://example.com/preview.png"
    );
    expect(draft.operationalData.commentary).toBe("Commentary");
    expect(draft.operationalData.about_artist).toBe("About Alice");
    expect(draft.existingMedia).toEqual({
      url: "https://example.com/art.png",
      mimeType: "image/png",
    });
    expect(draft.isAdditionalActionPromised).toBe(true);
  });
});
