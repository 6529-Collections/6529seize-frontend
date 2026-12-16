import { apiUrl } from "@/services/api/api-endpoints";
import { getStagingApiKey } from "@/config/serverEnv";
import { API_AUTH_COOKIE } from "@/constants/constants";
import type { ApiOgMetadata } from "@/generated/models/ApiOgMetadata";
import { MetadataNotFoundError } from "@/app/api/og-metadata/_lib/metadataNotFoundError";
import { getOgImageRequestOrigin } from "@/app/api/og-metadata/_lib/requestOrigin";
import { loadMontserratFonts } from "@/app/api/og-metadata/profiles/[identity]/font";
import {
  cardProfileOf,
  renderProfileOgImage,
} from "@/app/api/og-metadata/profiles/[identity]/image";
import { readServerIdentityContentOf } from "@/lib/identity-content/serverContent";
import { ImageResponse } from "next/og";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "edge";
// The card follows the identity's profile document, which the page reads
// again after 60 s, so the card is kept no longer than that.
export const revalidate = 60;

const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
} as const;
const OG_CACHE_CONTROL = "public, max-age=60, s-maxage=60";

const getUsableText = (value: string | null | undefined): string | null => {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : null;
};

const fetchProfileMetadata = async (
  identity: string,
  apiAuth: string | null
): Promise<ApiOgMetadata> => {
  const url = apiUrl(
    `/api/og-metadata/profiles/${encodeURIComponent(identity)}`
  );
  const response = await fetch(url, {
    redirect: "error",
    headers: apiAuth === null ? {} : { "x-6529-auth": apiAuth },
    ...(apiAuth === null ? { next: { revalidate } } : { cache: "no-store" }),
  });

  if (response.status === 404) {
    throw new MetadataNotFoundError();
  }

  if (!response.ok) {
    throw new Error(`Profile OG metadata request failed: ${response.status}`);
  }

  return response.json();
};

export async function GET(
  request: Request,
  { params }: { readonly params: Promise<{ readonly identity?: string }> }
) {
  const { identity } = await params;
  const normalizedIdentity = getUsableText(identity);

  if (!normalizedIdentity) {
    return NextResponse.json(
      { error: "Invalid identity. Use /api/og-metadata/profiles/<identity>." },
      { status: 400 }
    );
  }

  try {
    const cookieStore = await cookies();
    const apiAuth =
      getUsableText(cookieStore.get(API_AUTH_COOKIE)?.value) ??
      getStagingApiKey() ??
      null;
    const [metadata, read] = await Promise.all([
      fetchProfileMetadata(normalizedIdentity, apiAuth),
      readServerIdentityContentOf(
        normalizedIdentity,
        apiAuth === null ? {} : { "x-6529-auth": apiAuth }
      ),
    ]);
    const montserratFonts = await loadMontserratFonts();

    return new ImageResponse(
      renderProfileOgImage({
        profile: cardProfileOf(metadata.profile, read),
        identity: normalizedIdentity,
        origin: getOgImageRequestOrigin(request),
      }),
      {
        ...OG_IMAGE_SIZE,
        fonts: montserratFonts,
        headers: {
          "Cache-Control": apiAuth ? "private, no-store" : OG_CACHE_CONTROL,
        },
      }
    );
  } catch (error) {
    if (error instanceof MetadataNotFoundError) {
      return NextResponse.json(
        { error: "Profile not found." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    console.error("Unable to generate profile OG metadata image.", error);
    return NextResponse.json(
      { error: "Unable to generate profile OG metadata image." },
      { status: 502 }
    );
  }
}
