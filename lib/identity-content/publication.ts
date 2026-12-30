import type { Hex } from "viem";
import {
  isAuthSessionForProfile,
  isDirectProfileAuthSession,
} from "@/components/auth/auth-session-scope";
import type { ApiIdentityContentCapabilities } from "@/generated/models/ApiIdentityContentCapabilities";
import type { ApiIdentityContentDocumentUpload } from "@/generated/models/ApiIdentityContentDocumentUpload";
import {
  ApiIdentityContentImageUploadContentTypeEnum as Mime,
  type ApiIdentityContentImageUpload,
} from "@/generated/models/ApiIdentityContentImageUpload";
import {
  ApiIdentityContentUploadResultStatusEnum as Status,
  type ApiIdentityContentUploadResult,
} from "@/generated/models/ApiIdentityContentUploadResult";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  commonApiFetch,
  commonApiPost,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import {
  getConnectedWalletAccounts,
  getWalletAddress,
} from "@/services/auth/auth.utils";
import { contentCidOf } from "./contentCid";
import { IMAGE_MAX_BYTES, imageTypeOf } from "./imageBytes";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/chain-identity";

const endpoint = "identity-content";
export async function profileCapabilities(signal?: AbortSignal) {
  const result = await commonApiFetch<ApiIdentityContentCapabilities>({
    endpoint: endpoint + "/capabilities",
    signal,
  });
  return {
    images: result.images === true && result.documents === true,
    documents: result.documents === true,
  };
}

export interface PublicationContext {
  readonly identity: ChainIdentity;
  readonly wallet: Hex;
  readonly locale: SupportedLocale;
  readonly onStoreEnd?: () => void;
}

export async function checkCurrentProfile({
  identity,
  wallet,
  locale,
}: PublicationContext) {
  const fresh = await chainGateway.getIdentityByWallet(wallet);
  if (
    fresh?.principalId.toLowerCase() !== identity.principalId.toLowerCase() ||
    fresh.profile?.docCid !== identity.profile?.docCid ||
    fresh.profile?.version !== identity.profile?.version
  ) {
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.profile.changed")
    );
  }
}

function base64(bytes: Uint8Array) {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(parts.join(""));
}

function canUpload(wallet: Hex): boolean {
  const address = wallet.toLowerCase();
  if (getWalletAddress()?.toLowerCase() !== address) return false;
  const account = getConnectedWalletAccounts().find(
    (candidate) => candidate.address.toLowerCase() === address
  );
  // A direct sign-in can carry the owner's profile ID. Check both the saved
  // account and the token the request will use in case the session changed.
  return (
    isDirectProfileAuthSession({
      authRole: account?.role,
      profileId: account?.profileId,
      hasActiveProxy: false,
    }) &&
    isAuthSessionForProfile({
      address,
      profileId: account?.profileId,
      proxyProfileId: null,
    })
  );
}

async function store(
  ctx: PublicationContext,
  kind: "documents" | "images",
  bytes: Uint8Array
) {
  const { locale, wallet } = ctx;
  const cid = contentCidOf(bytes);
  const data = base64(bytes);
  const body: ApiIdentityContentImageUpload | ApiIdentityContentDocumentUpload =
    kind === "images" ? { content_type: Mime.Webp, data } : { data };
  if (!canUpload(wallet)) {
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.profile.signIn")
    );
  }
  const result = await commonApiPost<
    typeof body,
    ApiIdentityContentUploadResult
  >({ endpoint: endpoint + "/" + kind, body, errorMode: "structured" })
    .catch((error: unknown) => {
      const status = getStructuredApiErrorStatus(error);
      if (status === 503 || status === 429)
        throw new ChainOperationError(
          "stated",
          t(
            locale,
            kind === "images"
              ? "chainIdentity.profile.retryImage"
              : "chainIdentity.profile.retryPin"
          ),
          "STORE_UNAVAILABLE"
        );
      return null;
    })
    .finally(ctx.onStoreEnd);
  if (result?.status === Status.Held)
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.profile.review")
    );
  if (
    result?.status !== Status.Stored ||
    result.cid !== cid.text ||
    result.size !== bytes.length ||
    (kind === "images"
      ? result.content_type !== Mime.Webp
      : result.cid_hex !== cid.hex)
  ) {
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.profile.uploadError")
    );
  }
  return cid.text;
}

export async function pinProfile(
  ctx: PublicationContext,
  bytes: Uint8Array,
  cid: Hex
) {
  await checkCurrentProfile(ctx);
  if (
    bytes.length > 524288 ||
    contentCidOf(bytes).hex !== cid ||
    !(await profileCapabilities()).documents
  ) {
    throw new ChainOperationError(
      "stated",
      t(ctx.locale, "chainIdentity.profile.uploadError")
    );
  }
  await store(ctx, "documents", bytes);
}

export async function pinImage(ctx: PublicationContext, bytes: Uint8Array) {
  await checkCurrentProfile(ctx);
  if (
    bytes.length > IMAGE_MAX_BYTES ||
    imageTypeOf(bytes) !== "image/webp" ||
    !(await profileCapabilities()).images
  ) {
    throw new ChainOperationError(
      "stated",
      t(ctx.locale, "chainIdentity.profile.uploadError")
    );
  }
  return store(ctx, "images", bytes);
}
