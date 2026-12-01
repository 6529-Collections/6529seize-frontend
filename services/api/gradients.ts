import type { NFT } from "@/entities/INFT";
import type { ApiGradient } from "@/generated/models/ApiGradient";

export type GradientNft = NFT & Pick<ApiGradient, "owner" | "owner_display">;

// Shared NFT renderers use a flat media model across collections.
export function toGradientNft(gradient: ApiGradient): GradientNft {
  return {
    ...gradient,
    created_at: new Date(gradient.created_at),
    mint_date: gradient.mint_date ? new Date(gradient.mint_date) : undefined,
    name: gradient.name ?? "",
    uri: gradient.uri ?? "",
    icon: gradient.icon ?? "",
    thumbnail: gradient.thumbnail ?? "",
    scaled: gradient.scaled ?? "",
    image: gradient.image ?? "",
    animation: gradient.animation ?? "",
    compressed_animation: gradient.compressed_animation ?? undefined,
    metadata: gradient.metadata ?? undefined,
  };
}
