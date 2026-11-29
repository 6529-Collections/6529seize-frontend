import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { familyOf } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { registryValueLabel } from "../../_components/labels";
import {
  entityFacts,
  type Fact,
  type WorkFactOptions,
} from "../../_components/RecordFacts";
import { statementFacts } from "./statementFacts";

const locale = DEFAULT_LOCALE;

/**
 * How the record is kept, after what it states: who makes the statement,
 * and the record's lifecycle status when it is no longer active. The
 * Museum ID is an identifier and sits with the on-chain facts.
 */
function recordKeepingFacts(record: OnchainMuseumRecord): Fact[] {
  const { profile } = record;
  if (profile === null) return [];
  return [
    ...(profile.assertionMode === null
      ? []
      : [
          {
            label: t(locale, "museum.onchain.record.assertion"),
            value: registryValueLabel("assertion", profile.assertionMode),
          },
        ]),
    ...(profile.status === "active"
      ? []
      : [
          {
            label: t(locale, "museum.onchain.record.recordStatus"),
            value: registryValueLabel("status", profile.status),
          },
        ]),
  ];
}

/** What a verified record states, by its profile family and kind. */
export function captionFacts(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  options: WorkFactOptions
): Fact[] {
  if (record.profile === null) return [];
  const facts =
    familyOf(record) === "PRV_ENTITY"
      ? entityFacts(view, record, options)
      : statementFacts(view, record);
  return [...facts, ...recordKeepingFacts(record)];
}
