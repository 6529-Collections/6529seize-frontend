import type { SortDirection } from "@/entities/ISort";
import type { ApiAttachment } from "@/generated/models/ApiAttachment";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";

export interface FullPageRequest<SORT_BY_OPTIONS> {
  readonly sort_direction: SortDirection;
  readonly sort: SORT_BY_OPTIONS;
  readonly page: number;
  readonly page_size: number;
}

export interface Page<T> {
  count: number;
  page: number;
  next: boolean;
  data: T[];
}

export type CountlessPage<T> = Omit<Page<T>, "count">;

export type NonNullableNotRequired<T> = {
  [P in keyof T]?: NonNullable<T[P]>;
};

export type Mutable<T> = {
  -readonly [P in keyof T]: T[P];
};

export enum STATEMENT_GROUP {
  CONTACT = "CONTACT",
  SOCIAL_MEDIA_ACCOUNT = "SOCIAL_MEDIA_ACCOUNT",
  NFT_ACCOUNTS = "NFT_ACCOUNTS",
  SOCIAL_MEDIA_VERIFICATION_POST = "SOCIAL_MEDIA_VERIFICATION_POST",
  GENERAL = "GENERAL",
}

export enum STATEMENT_TYPE {
  X = "X",
  FACEBOOK = "FACEBOOK",
  LINKED_IN = "LINKED_IN",
  INSTAGRAM = "INSTAGRAM",
  TIK_TOK = "TIK_TOK",
  GITHUB = "GITHUB",
  REDDIT = "REDDIT",
  WEIBO = "WEIBO",
  SUBSTACK = "SUBSTACK",
  MEDIUM = "MEDIUM",
  MIRROR_XYZ = "MIRROR_XYZ",
  YOUTUBE = "YOUTUBE",
  LINKTREE = "LINKTREE",
  DISCORD = "DISCORD",
  TELEGRAM = "TELEGRAM",
  WECHAT = "WECHAT",
  PHONE = "PHONE",
  EMAIL = "EMAIL",
  WEBSITE = "WEBSITE",
  LINK = "LINK",
  BIO = "BIO",
  SUPER_RARE = "SUPER_RARE",
  FOUNDATION = "FOUNDATION",
  MAKERS_PLACE = "MAKERS_PLACE",
  KNOWN_ORIGIN = "KNOWN_ORIGIN",
  PEPE_WTF = "PEPE_WTF",
  OPENSEA = "OPENSEA",
  ART_BLOCKS = "ART_BLOCKS",
  DECA_ART = "DECA_ART",
  ON_CYBER = "ON_CYBER",
  THE_LINE = "THE_LINE",
  MANIFOLD = "MANIFOLD",
  TRANSIENT = "TRANSIENT",
  NINFA = "NINFA",
}

interface StatementMeta {
  readonly title: string;
  readonly inputPlaceholder: string;
  readonly inputInitialValue: string;
  readonly canOpenStatement: boolean;
}

export const STATEMENT_META: Record<STATEMENT_TYPE, StatementMeta> = {
  [STATEMENT_TYPE.X]: {
    title: "X",
    inputPlaceholder: "https://www.x.com/username",
    inputInitialValue: "https://www.x.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.FACEBOOK]: {
    title: "Facebook",
    inputPlaceholder: "https://www.facebook.com/username",
    inputInitialValue: "https://www.facebook.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.LINKED_IN]: {
    title: "LinkedIn",
    inputPlaceholder: "https://www.linkedin.com/username",
    inputInitialValue: "https://www.linkedin.com/in/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.INSTAGRAM]: {
    title: "Instagram",
    inputPlaceholder: "https://www.instagram.com/username",
    inputInitialValue: "https://www.instagram.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.TIK_TOK]: {
    title: "TikTok",
    inputPlaceholder: "https://www.tiktok.com/@username",
    inputInitialValue: "https://www.tiktok.com/@",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.GITHUB]: {
    title: "GitHub",
    inputPlaceholder: "https://www.github.com/username",
    inputInitialValue: "https://www.github.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.REDDIT]: {
    title: "Reddit",
    inputPlaceholder: "https://www.reddit.com/u/username",
    inputInitialValue: "https://www.reddit.com/u/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.WEIBO]: {
    title: "Weibo",
    inputPlaceholder: "https://www.weibo.com/username",
    inputInitialValue: "https://www.weibo.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.SUBSTACK]: {
    title: "Substack",
    inputPlaceholder: "https://username.substack.com/",
    inputInitialValue: "https://",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.MEDIUM]: {
    title: "Medium",
    inputPlaceholder: "https://www.medium.com/@username",
    inputInitialValue: "https://www.medium.com/@",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.MIRROR_XYZ]: {
    title: "Mirror.xyz",
    inputPlaceholder: "https://www.mirror.xyz/username",
    inputInitialValue: "https://www.mirror.xyz/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.YOUTUBE]: {
    title: "YouTube",
    inputPlaceholder: "https://www.youtube.com/username",
    inputInitialValue: "https://www.youtube.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.LINKTREE]: {
    title: "Linktree",
    inputPlaceholder: "https://linktr.ee/username",
    inputInitialValue: "https://linktr.ee/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.DISCORD]: {
    title: "Discord",
    inputPlaceholder: "Discord username",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.TELEGRAM]: {
    title: "Telegram",
    inputPlaceholder: "Telegram username",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.WECHAT]: {
    title: "WeChat",
    inputPlaceholder: "WeChat username",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.PHONE]: {
    title: "Phone",
    inputPlaceholder: "Phone",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.EMAIL]: {
    title: "Email",
    inputPlaceholder: "Email",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.WEBSITE]: {
    title: "Website",
    inputPlaceholder: "Website (starting with http or https)",
    inputInitialValue: "https://",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.LINK]: {
    title: "Link",
    inputPlaceholder: "Website (starting with http or https)",
    inputInitialValue: "https://",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.BIO]: {
    title: "About",
    inputPlaceholder: "About",
    inputInitialValue: "",
    canOpenStatement: false,
  },
  [STATEMENT_TYPE.SUPER_RARE]: {
    title: "SuperRare",
    inputPlaceholder: "https://superrare.com/",
    inputInitialValue: "https://superrare.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.FOUNDATION]: {
    title: "Foundation",
    inputPlaceholder: "https://foundation.app/",
    inputInitialValue: "https://foundation.app/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.MAKERS_PLACE]: {
    title: "MakersPlace",
    inputPlaceholder: "https://makersplace.com/",
    inputInitialValue: "https://makersplace.com/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.KNOWN_ORIGIN]: {
    title: "KnownOrigin",
    inputPlaceholder: "https://knownorigin.io/",
    inputInitialValue: "https://knownorigin.io/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.PEPE_WTF]: {
    title: "Pepe.wtf",
    inputPlaceholder: "https://pepe.wtf/",
    inputInitialValue: "https://pepe.wtf/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.OPENSEA]: {
    title: "OpenSea",
    inputPlaceholder: "https://opensea.io/",
    inputInitialValue: "https://opensea.io/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.ART_BLOCKS]: {
    title: "Art Blocks",
    inputPlaceholder: "https://www.artblocks.io/",
    inputInitialValue: "https://www.artblocks.io/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.DECA_ART]: {
    title: "Deca Art",
    inputPlaceholder: "https://deca.art/",
    inputInitialValue: "https://deca.art/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.ON_CYBER]: {
    title: "OnCyber",
    inputPlaceholder: "https://oncyber.io/",
    inputInitialValue: "https://oncyber.io/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.THE_LINE]: {
    title: "The Line",
    inputPlaceholder: "https://oncyber.io/line",
    inputInitialValue: "https://oncyber.io/line",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.MANIFOLD]: {
    title: "Manifold",
    inputPlaceholder: "https://manifold.xyz/",
    inputInitialValue: "https://manifold.xyz/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.TRANSIENT]: {
    title: "Transient",
    inputPlaceholder: "https://transient.xyz/",
    inputInitialValue: "https://transient.xyz/",
    canOpenStatement: true,
  },
  [STATEMENT_TYPE.NINFA]: {
    title: "Ninfa",
    inputPlaceholder: "https://ninfa.io/user/@artist",
    inputInitialValue: "https://ninfa.io/",
    canOpenStatement: true,
  },
};

export const getStatementMeta = (
  statementType: string
): StatementMeta | undefined => STATEMENT_META[statementType as STATEMENT_TYPE];

export const SOCIAL_MEDIA_ACCOUNT_STATEMENT_TYPES = [
  STATEMENT_TYPE.X,
  STATEMENT_TYPE.FACEBOOK,
  STATEMENT_TYPE.LINKED_IN,
  STATEMENT_TYPE.INSTAGRAM,
  STATEMENT_TYPE.TIK_TOK,
  STATEMENT_TYPE.GITHUB,
  STATEMENT_TYPE.REDDIT,
  STATEMENT_TYPE.WEIBO,
  STATEMENT_TYPE.SUBSTACK,
  STATEMENT_TYPE.MEDIUM,
  STATEMENT_TYPE.MIRROR_XYZ,
  STATEMENT_TYPE.YOUTUBE,
  STATEMENT_TYPE.LINKTREE,
] as const;

export type SOCIAL_MEDIA_ACCOUNT_STATEMENT_TYPE =
  (typeof SOCIAL_MEDIA_ACCOUNT_STATEMENT_TYPES)[number];

export const NFT_ACCOUNTS_STATEMENT_TYPES = [
  STATEMENT_TYPE.SUPER_RARE,
  STATEMENT_TYPE.FOUNDATION,
  STATEMENT_TYPE.MAKERS_PLACE,
  STATEMENT_TYPE.KNOWN_ORIGIN,
  STATEMENT_TYPE.PEPE_WTF,
  STATEMENT_TYPE.OPENSEA,
  STATEMENT_TYPE.ART_BLOCKS,
  STATEMENT_TYPE.DECA_ART,
  STATEMENT_TYPE.ON_CYBER,
  STATEMENT_TYPE.THE_LINE,
  STATEMENT_TYPE.MANIFOLD,
  STATEMENT_TYPE.TRANSIENT,
  STATEMENT_TYPE.NINFA,
  STATEMENT_TYPE.LINK,
] as const;

export type NFT_ACCOUNTS_STATEMENT_TYPE =
  (typeof NFT_ACCOUNTS_STATEMENT_TYPES)[number];

export const CONTACT_STATEMENT_TYPES = [
  STATEMENT_TYPE.DISCORD,
  STATEMENT_TYPE.TELEGRAM,
  STATEMENT_TYPE.WECHAT,
  STATEMENT_TYPE.PHONE,
  STATEMENT_TYPE.EMAIL,
  STATEMENT_TYPE.WEBSITE,
] as const;

export type CONTACT_STATEMENT_TYPE = (typeof CONTACT_STATEMENT_TYPES)[number];

export enum Period {
  MINUTES = "MINUTES",
  HOURS = "HOURS",
  DAYS = "DAYS",
  WEEKS = "WEEKS",
  MONTHS = "MONTHS",
}

export enum WsMessageType {
  RESYNC_REQUIRED = "RESYNC_REQUIRED",
  COMPETITION_UPDATE = "COMPETITION_UPDATE",
  DROP_UPDATE = "DROP_UPDATE",
  DROP_UPDATE_REF = "DROP_UPDATE_REF",
  DROP_DELETE = "DROP_DELETE",
  DROP_RATING_UPDATE = "DROP_RATING_UPDATE",
  DROP_REACTION_UPDATE = "DROP_REACTION_UPDATE",
  ATTACHMENT_STATUS_UPDATE = "ATTACHMENT_STATUS_UPDATE",
  MEDIA_LINK_UPDATED = "MEDIA_LINK_UPDATED",
  USER_IS_TYPING = "USER_IS_TYPING",
  SUBSCRIBE_TO_WAVE = "SUBSCRIBE_TO_WAVE",
  SYNC_NOTIFICATION_IDENTITIES = "SYNC_NOTIFICATION_IDENTITIES",
  NOTIFICATION_IDENTITIES_SYNCED = "NOTIFICATION_IDENTITIES_SYNCED",
  IDENTITY_NOTIFICATIONS_CHANGED = "IDENTITY_NOTIFICATIONS_CHANGED",
  DM_UNREAD_STATE_CHANGED = "DM_UNREAD_STATE_CHANGED",
  // The active profile's wave lists changed (followed, unfollowed, added).
  WAVES_CHANGED = "WAVES_CHANGED",
  // End-to-end encrypted chats (D109). Content-free wake hints; clients
  // re-sync over REST.
  E2EE_GROUP_EVENT = "E2EE_GROUP_EVENT",
  E2EE_WELCOME = "E2EE_WELCOME",
  E2EE_DEVICE_ADDED = "E2EE_DEVICE_ADDED",
  E2EE_DEVICE_REVOKED = "E2EE_DEVICE_REVOKED",
  E2EE_ROSTER_CHANGED = "E2EE_ROSTER_CHANGED",
  // D258(b): a profile's post-quantum enrolment or grants changed
  // ({ profile_id }); clients re-read GET /e2ee/profiles/{id}/pq.
  E2EE_PQ_CHANGED = "E2EE_PQ_CHANGED",
}

export const WS_DROP_UPDATE_REASON_POLL_RESPONSE = "POLL_RESPONSE" as const;

export const WS_DROP_UPDATE_REASON_REPLY_COLLAPSE = "REPLY_COLLAPSE" as const;

export type WsDropUpdateReason =
  | typeof WS_DROP_UPDATE_REASON_POLL_RESPONSE
  | typeof WS_DROP_UPDATE_REASON_REPLY_COLLAPSE;

export interface WsTypingMessage {
  readonly type: WsMessageType.USER_IS_TYPING;
  readonly data: {
    wave_id: string;
    profile: ApiProfileMin;
    timestamp: number;
  };
}

export interface WsDropUpdateMessage {
  type: WsMessageType.DROP_UPDATE;
  data: ApiDrop;
  reason?: WsDropUpdateReason;
}

/**
 * Compact reference emitted when a full DROP_UPDATE would exceed the
 * application WebSocket frame ceiling. It deliberately carries no mutable
 * drop content; clients must refetch the canonical drop through the feed API.
 */
export interface WsDropUpdateRefData {
  readonly drop_id: string;
  readonly wave_id: string;
  readonly author_id: string;
  readonly serial_no: number;
  readonly update_type: WsDropUpdateRefUpdateType;
  readonly collapsed_reply_thread_id?: string;
  readonly collapse_replies?: boolean;
  readonly reply_placement_has_replies?: boolean;
  readonly reason?: string;
}

export type WsDropUpdateRefUpdateType =
  | WsMessageType.DROP_UPDATE
  | WsMessageType.DROP_RATING_UPDATE
  | WsMessageType.DROP_REACTION_UPDATE;

export interface WsDropUpdateRefMessage {
  readonly type: WsMessageType.DROP_UPDATE_REF;
  readonly data: WsDropUpdateRefData;
}

const isNonEmptyWebSocketId = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isWsDropUpdateRefUpdateType = (
  value: unknown
): value is WsDropUpdateRefUpdateType =>
  value === WsMessageType.DROP_UPDATE ||
  value === WsMessageType.DROP_RATING_UPDATE ||
  value === WsMessageType.DROP_REACTION_UPDATE;

/**
 * Runtime validation for the untrusted compact WebSocket payload.
 * Number.isSafeInteger also excludes NaN, infinities, fractions, and values
 * that cannot be represented exactly by the feed cursor.
 */
export const isWsDropUpdateRefData = (
  value: unknown
): value is WsDropUpdateRefData => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Partial<WsDropUpdateRefData>;
  return (
    isNonEmptyWebSocketId(candidate.drop_id) &&
    isNonEmptyWebSocketId(candidate.wave_id) &&
    isNonEmptyWebSocketId(candidate.author_id) &&
    typeof candidate.serial_no === "number" &&
    Number.isSafeInteger(candidate.serial_no) &&
    candidate.serial_no >= 0 &&
    isWsDropUpdateRefUpdateType(candidate.update_type) &&
    (candidate.collapsed_reply_thread_id === undefined ||
      isNonEmptyWebSocketId(candidate.collapsed_reply_thread_id)) &&
    (candidate.collapse_replies === undefined ||
      typeof candidate.collapse_replies === "boolean") &&
    (candidate.reply_placement_has_replies === undefined ||
      typeof candidate.reply_placement_has_replies === "boolean") &&
    (candidate.reason === undefined || isNonEmptyWebSocketId(candidate.reason))
  );
};

export interface WsDropDeleteMessage {
  type: WsMessageType.DROP_DELETE;
  data: {
    readonly drop_id: string;
    readonly wave_id: string;
    readonly drop_serial: number;
  };
}

export interface WsAttachmentStatusUpdateMessage {
  type: WsMessageType.ATTACHMENT_STATUS_UPDATE;
  data: ApiAttachment;
}

export interface WsMediaLinkUpdatedData {
  readonly canonical_id: string;
  readonly platform: string | null;
  readonly chain: string | null;
  readonly contract: string | null;
  readonly token: string | null;
  readonly name: string | null;
  readonly description: string | null;
  readonly media_uri: string | null;
  readonly media_preview?: {
    readonly status?: string | null;
    readonly mime_type?: string | null;
    readonly card_url?: string | null;
    readonly small_url?: string | null;
    readonly thumb_url?: string | null;
  } | null;
  readonly media_preview_mime_type?: string | null;
  readonly media_preview_card_url?: string | null;
  readonly media_preview_small_url?: string | null;
  readonly media_preview_thumb_url?: string | null;
  readonly card_url?: string | null;
  readonly small_url?: string | null;
  readonly thumb_url?: string | null;
  readonly last_error_message: string | null;
  readonly price: string | null;
  readonly price_currency: string | null;
  readonly last_successfully_updated: string | number | null;
  readonly failed_since: string | number | null;
}

export interface PageSSRMetadata {
  title: string;
  description?: string | undefined;
  ogImage: string;
  ogImageAlt?: string | undefined;
  ogImageHeight?: number | undefined;
  ogImageWidth?: number | undefined;
  twitterCard: "summary" | "summary_large_image";
}
