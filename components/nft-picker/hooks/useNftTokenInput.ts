import { useState, useMemo, useCallback } from "react";
import type { ParseError, TokenRange } from "../types";
import {
  parseTokenExpressionToRanges,
  formatCanonical,
  BIGINT_ZERO,
  BIGINT_ONE,
} from "../utils";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/token-picker";
import { tokenCountForm, tokenInputError } from "../utils/tokenMessages";

type UseNftTokenInputProps = {
  allowRanges: boolean;
  allSelected: boolean;
  contractTotalSupply?: bigint | null | undefined;
};

export function useNftTokenInput({
  allowRanges,
  allSelected,
  contractTotalSupply,
}: UseNftTokenInputProps) {
  const locale = useBrowserLocale();
  const [tokenInput, setTokenInput] = useState<string>("");
  const [isEditingText, setIsEditingText] = useState(false);
  const [textValue, setTextValue] = useState<string>("");
  const [parseErrors, setParseErrors] = useState<ParseError[]>([]);

  const trimmedTokenInput = tokenInput.trim();

  const tokenPreview = useMemo(() => {
    if (!trimmedTokenInput) {
      return {
        ranges: [] as TokenRange[],
        canonical: "",
        count: BIGINT_ZERO,
        errors: null as ParseError[] | null,
      };
    }

    if (!allowRanges && trimmedTokenInput.includes("-")) {
      return {
        ranges: [] as TokenRange[],
        canonical: "",
        count: BIGINT_ZERO,
        errors: [
          {
            input: trimmedTokenInput,
            index: 0,
            length: Math.max(trimmedTokenInput.length, 1),
            message: t(locale, "tokenPicker.input.disabledRanges"),
          },
        ],
      };
    }

    try {
      const canonicalRanges = parseTokenExpressionToRanges(trimmedTokenInput);
      const count = canonicalRanges.reduce(
        (total, range) => total + (range.end - range.start + BIGINT_ONE),
        BIGINT_ZERO
      );
      return {
        ranges: canonicalRanges,
        canonical: formatCanonical(canonicalRanges),
        count,
        errors: null as ParseError[] | null,
      };
    } catch (error) {
      if (Array.isArray(error)) {
        return {
          ranges: [] as TokenRange[],
          canonical: "",
          count: BIGINT_ZERO,
          errors: error as ParseError[],
        };
      }
      return {
        ranges: [] as TokenRange[],
        canonical: "",
        count: BIGINT_ZERO,
        errors: [
          {
            input: trimmedTokenInput,
            index: 0,
            length: Math.max(trimmedTokenInput.length, 1),
            message: t(locale, "tokenPicker.input.parseFailed"),
          },
        ],
      };
    }
  }, [locale, allowRanges, trimmedTokenInput]);

  const canAddTokens =
    !allSelected &&
    Boolean(trimmedTokenInput) &&
    !tokenPreview.errors &&
    tokenPreview.count > BIGINT_ZERO;

  const numberFormatter = useMemo(
    () => new Intl.NumberFormat(locale),
    [locale]
  );
  const formatCount = useCallback(
    (value: bigint | number): string => numberFormatter.format(value),
    [numberFormatter]
  );

  const helperState = useMemo(() => {
    if (allSelected) {
      if (contractTotalSupply) {
        return {
          tone: "success" as const,
          text: t(locale, "tokenPicker.allSelected.withCount", {
            count: formatCount(contractTotalSupply),
          }),
        };
      }
      return {
        tone: "success" as const,
        text: t(locale, "tokenPicker.allSelected.withoutCount"),
      };
    }
    if (!trimmedTokenInput) {
      return {
        tone: "muted" as const,
        text: t(locale, "tokenPicker.input.tip"),
      };
    }
    if (tokenPreview.errors) {
      const [firstError] = tokenPreview.errors;
      const detail = firstError?.input ? ` (${firstError.input})` : "";
      const message = firstError
        ? tokenInputError(locale, firstError.message)
        : t(locale, "tokenPicker.input.invalid");
      return {
        tone: "error" as const,
        text: `${message}${detail}`,
      };
    }
    const countLabel = formatCount(tokenPreview.count);
    const canonical = tokenPreview.canonical || trimmedTokenInput;
    const form = tokenCountForm(locale, tokenPreview.count);
    return {
      tone: "success" as const,
      text: t(locale, `tokenPicker.input.preview.${form}`, {
        canonical,
        count: countLabel,
      }),
    };
  }, [
    locale,
    allSelected,
    contractTotalSupply,
    formatCount,
    tokenPreview,
    trimmedTokenInput,
  ]);

  return {
    tokenInput,
    setTokenInput,
    isEditingText,
    setIsEditingText,
    textValue,
    setTextValue,
    parseErrors,
    setParseErrors,
    tokenPreview,
    canAddTokens,
    helperState,
    formatCount,
  };
}
