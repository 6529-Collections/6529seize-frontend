import type { NFT } from "@/entities/INFT";
import type { ApiGradient } from "@/generated/models/ApiGradient";
import type { ApiGradientsPage } from "@/generated/models/ApiGradientsPage";

// JSON fetches carry ISO timestamps. The generated models use Date after deserialization.
export type GradientJson = Omit<ApiGradient, "created_at" | "mint_date"> & {
  created_at: string;
  mint_date: string | null;
};

export type GradientsPageJson = Omit<ApiGradientsPage, "data"> & {
  data: GradientJson[];
};

export type GradientNft = NFT & Pick<ApiGradient, "owner" | "owner_display">;

// Shared NFT renderers use a flat media model across collections.
export function toGradientNft(gradient: GradientJson): GradientNft {
  return {
    ...gradient,
    created_at: new Date(gradient.created_at),
    // The shared NFT model uses an optional mint date.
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
