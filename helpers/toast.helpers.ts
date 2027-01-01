import "@/i18n/namespaces/interface-feedback";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { TypeOptions } from "react-toastify";

import {
  getWavesOnChainRefusedMessage,
  isWavesOnChainRefusal,
  mentions6529Network,
} from "@/utils/6529-network-message";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";

const DEFAULT_TOAST_AUTO_CLOSE_MS = 3000;
const ERROR_TOAST_AUTO_CLOSE_MS = 8000;
const RETRY_MESSAGE_KEY = "common.pleaseTryAgain";

export const getToastAutoClose = (type: TypeOptions): number =>
  type === "error" ? ERROR_TOAST_AUTO_CLOSE_MS : DEFAULT_TOAST_AUTO_CLOSE_MS;

type FriendlyToastContent = {
  readonly title: string;
  readonly description?: string | undefined;
  readonly details?: string | undefined;
};

const SENTENCE_ENDINGS = ".!?";
const TOAST_ENDINGS = `${SENTENCE_ENDINGS}。！？`;

const collapseWhitespace = (value: string): string => {
  const trimmed = value.trim();
  let result = "";
  let needsSpace = false;

  for (const character of trimmed) {
    if (character.trim() === "") {
      needsSpace = result.length > 0;
      continue;
    }

    if (needsSpace) {
      result += " ";
      needsSpace = false;
    }

    result += character;
  }

  return result;
};

const endsWithIgnoreCase = (value: string, suffix: string): boolean =>
  value.toLowerCase().endsWith(suffix.toLowerCase());

const startsWithIgnoreCase = (value: string, prefix: string): boolean =>
  value.toLowerCase().startsWith(prefix.toLowerCase());

const stripTrailingCharacters = (value: string, characters: string): string => {
  let endIndex = value.length;

  while (endIndex > 0 && characters.includes(value[endIndex - 1]!)) {
    endIndex -= 1;
  }

  return value.slice(0, endIndex);
};

const replaceTrailingExclamations = (value: string): string => {
  const withoutExclamations = stripTrailingCharacters(value, "!");
  return withoutExclamations.length === value.length
    ? value
    : `${withoutExclamations}.`;
};

const stripTrailingSentencePunctuation = (value: string): string =>
  stripTrailingCharacters(value, SENTENCE_ENDINGS);

const includesAny = (value: string, fragments: readonly string[]): boolean =>
  fragments.some((fragment) => value.includes(fragment));

const hasInsufficientBalanceMessage = (lowerMessage: string): boolean =>
  includesAny(lowerMessage, ["insufficient balance", "insufficient funds"]) ||
  (lowerMessage.includes("insufficient") &&
    includesAny(lowerMessage, ["balance", "funds"]));

export const normalizeToastText = (
  message: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string => {
  const trimmed = collapseWhitespace(message);
  if (!trimmed) {
    return t(locale, "interface.feedback.update");
  }

  const withoutShouting = replaceTrailingExclamations(trimmed);
  if (TOAST_ENDINGS.includes(withoutShouting.at(-1) ?? "")) {
    return withoutShouting;
  }

  return `${withoutShouting}.`;
};

const lowerFirst = (value: string): string =>
  value ? value.charAt(0).toLowerCase() + value.slice(1) : value;

const stripErrorPrefix = (message: string): string => {
  const prefixes = ["Error ", "Failed to ", "Could not ", "Couldn't "];
  const trimmed = message.trim();
  const prefix = prefixes.find((candidate) =>
    startsWithIgnoreCase(trimmed, candidate)
  );

  return prefix ? trimmed.slice(prefix.length).trim() : trimmed;
};

const toCouldntTitle = (action: string, locale: MessageLocale): string =>
  t(locale, "interface.feedback.actionFailed", {
    action: lowerFirst(
      stripTrailingSentencePunctuation(stripErrorPrefix(action))
    ),
  });

const isGenericErrorMessage = (message: string): boolean => {
  const genericMessages = new Set([
    "an error occurred",
    "an error occurred. please try again",
    "an unexpected error occurred",
    "an unexpected error occurred. please try again",
    "error",
    "error occurred",
    "failed",
    "something went wrong",
    "unexpected error occurred",
  ]);
  return genericMessages.has(
    stripTrailingSentencePunctuation(message.trim()).toLowerCase()
  );
};

export const getToastErrorDetails = (
  error: unknown,
  fallback?: string
): string | undefined => {
  const rawSanitized = sanitizeErrorForUser(error).trim();
  const normalizedFallback = fallback
    ? normalizeToastText(fallback)
    : undefined;

  if (!rawSanitized || isGenericErrorMessage(rawSanitized)) {
    return normalizedFallback;
  }

  return normalizeToastText(rawSanitized);
};

const getValidationToast = (
  message: string,
  locale: MessageLocale
): FriendlyToastContent => ({
  title: t(locale, "interface.feedback.validation"),
  description: normalizeToastText(message, locale),
});

const removeTrailingSuccessfully = (message: string): string => {
  const trimmed = message.trim();
  const successSuffix = " successfully";
  const successSuffixWithPeriod = `${successSuffix}.`;

  if (endsWithIgnoreCase(trimmed, successSuffixWithPeriod)) {
    return `${trimmed.slice(0, trimmed.length - successSuffixWithPeriod.length)}.`;
  }

  if (endsWithIgnoreCase(trimmed, successSuffix)) {
    return trimmed.slice(0, trimmed.length - successSuffix.length);
  }

  return message;
};

const getSuccessToast = (
  message: string,
  locale: MessageLocale
): FriendlyToastContent | null => {
  const normalized = normalizeToastText(
    removeTrailingSuccessfully(message).split(" - ").join(". "),
    locale
  );

  const lowerMessage = message.toLowerCase();

  if (lowerMessage.includes("updated")) return { title: normalized };
  if (lowerMessage.includes("created")) return { title: normalized };
  if (lowerMessage.includes("deleted")) return { title: normalized };
  if (lowerMessage.includes("imported")) return { title: normalized };
  if (lowerMessage.includes("submitted")) return { title: normalized };
  if (lowerMessage.includes("saved")) return { title: normalized };
  if (includesAny(lowerMessage, ["confirmed", "successful"])) {
    return { title: normalized };
  }

  return null;
};

const getActionAfterPrefix = (
  message: string,
  prefix: string
): string | null => {
  const trimmed = message.trim();
  if (!startsWithIgnoreCase(trimmed, prefix)) {
    return null;
  }

  const action = trimmed.slice(prefix.length).trim();
  return action || null;
};

const getFailedWithDetails = (
  message: string
): { readonly action: string; readonly details: string } | null => {
  const actionWithDetails = getActionAfterPrefix(message, "Failed to ");
  if (!actionWithDetails) {
    return null;
  }

  const colonIndex = actionWithDetails.indexOf(":");
  if (colonIndex < 1) {
    return null;
  }

  const action = actionWithDetails.slice(0, colonIndex).trim();
  const details = actionWithDetails.slice(colonIndex + 1).trim();

  return action && details ? { action, details } : null;
};

export const getFriendlyToastContent = ({
  message,
  type,
  locale = DEFAULT_LOCALE,
}: {
  readonly locale?: MessageLocale;
  readonly message: string;
  readonly type: TypeOptions;
}): FriendlyToastContent | null => {
  const normalized = normalizeToastText(message, locale);

  if (type === "success") {
    return getSuccessToast(message, locale) ?? { title: normalized };
  }

  if (type === "info") {
    return { title: normalized };
  }

  if (type === "warning") {
    return { title: normalized };
  }

  if (type !== "error") {
    return null;
  }

  const lowerMessage = message.toLowerCase();

  // A change refused because its wave moved to the 6529 Network: the
  // site's own line, not the wording for API clients.
  if (isWavesOnChainRefusal(message)) {
    return { title: getWavesOnChainRefusedMessage(locale) };
  }

  // Other sentences about the 6529 Network (a change it refused) are
  // already plain words: never a connection problem or a cancelled wallet
  // prompt.
  if (mentions6529Network(message)) {
    return { title: normalized };
  }

  if (message.trim().toLowerCase() === "unauthorized") {
    return {
      title: t(locale, "interface.feedback.reconnect"),
      description: t(locale, "interface.feedback.unauthorized"),
    };
  }

  if (
    includesAny(lowerMessage, [
      "unauthorized",
      "authorization failed",
      "forbidden",
    ])
  ) {
    return {
      title: t(locale, "interface.feedback.reconnect"),
      description: t(locale, "interface.feedback.refresh"),
      details: normalized,
    };
  }

  if (
    includesAny(lowerMessage, [
      "failed to authenticate",
      "authentication failed",
    ])
  ) {
    return {
      title: t(locale, "interface.feedback.authFailed"),
      description: t(locale, "interface.feedback.retryAuth"),
    };
  }

  if (
    includesAny(lowerMessage, [
      "authentication rejected",
      "signature rejected",
      "user rejected",
      "request rejected",
      "rejected request",
      "denied",
      "declined",
      "4001",
    ])
  ) {
    return {
      title: t(locale, "interface.feedback.canceled"),
      description: t(locale, "interface.feedback.unchanged"),
    };
  }

  if (
    includesAny(lowerMessage, ["network", "failed to fetch", "load failed"])
  ) {
    return {
      title: t(locale, "interface.feedback.network"),
      description: t(locale, "interface.feedback.connection"),
      details: normalized,
    };
  }

  if (includesAny(lowerMessage, ["timeout", "timed out"])) {
    return {
      title: t(locale, "interface.feedback.timeout"),
      description: t(locale, RETRY_MESSAGE_KEY),
      details: normalized,
    };
  }

  if (hasInsufficientBalanceMessage(lowerMessage)) {
    return {
      title: t(locale, "interface.feedback.balance"),
      description: t(locale, "interface.feedback.checkBalance"),
      details: normalized,
    };
  }

  if (lowerMessage.includes("something went wrong")) {
    return {
      title: t(locale, "interface.feedback.incomplete"),
      description: t(locale, RETRY_MESSAGE_KEY),
    };
  }

  if (
    startsWithIgnoreCase(message, "invalid") ||
    includesAny(lowerMessage, ["must be", "missing", "required"])
  ) {
    return getValidationToast(message, locale);
  }

  const failedWithDetails = getFailedWithDetails(message);
  if (failedWithDetails) {
    return {
      title: toCouldntTitle(failedWithDetails.action, locale),
      description: t(locale, RETRY_MESSAGE_KEY),
      details: normalizeToastText(failedWithDetails.details),
    };
  }

  // "Error uploading a file" is a complete label, not an infinitive.
  if (
    (locale === DEFAULT_LOCALE || locale === "en-GB") &&
    getActionAfterPrefix(message, "Error ")
  ) {
    return { title: normalized };
  }

  const failedAction = getActionAfterPrefix(message, "Failed to ");
  if (failedAction) {
    return {
      title: toCouldntTitle(failedAction, locale),
      description: t(locale, RETRY_MESSAGE_KEY),
    };
  }

  return {
    title: t(locale, "interface.feedback.incomplete"),
    description: t(locale, RETRY_MESSAGE_KEY),
    details: normalized,
  };
};
