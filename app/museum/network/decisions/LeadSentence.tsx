"use client";

import Link from "next/link";
import { Fragment } from "react";
import {
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { listSegments } from "../_reading/museumText";
import { leadEndsInSubjectStop, type DecisionLead } from "./decisionLead";

/** "On 18 November 2026 the 6529 Network voted to accept the gift of …". */
export function LeadSentence({ lead }: Readonly<{ lead: DecisionLead }>) {
  const locale = useBrowserLocale();
  const date = museumDay(lead.date);
  const subject = (
    <>
      {listSegments(lead.subjects, locale, (subject) => subject.label).map(
        (segment, position) =>
          segment.kind === "item" ? (
            <Link
              key={`item-${segment.index}`}
              href={segment.item.href}
              lang="en-US"
              prefetch={false}
              className={TEXT_LINK}
            >
              {segment.item.label}
            </Link>
          ) : (
            // Separators repeat (", "); their place in the list is their identity.
            <Fragment key={`separator-${position}`}>{segment.text}</Fragment>
          )
      )}
    </>
  );
  const parts = museumText(
    lead.frame,
    {
      date: date === null ? "" : <time dateTime={lead.date ?? ""}>{date}</time>,
      action: lead.action === null ? "" : museumText(lead.action, { subject }),
    },
    leadEndsInSubjectStop(lead, locale)
  );
  return (
    <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-100 sm:tw-text-xl sm:tw-leading-9">
      {parts}
    </p>
  );
}
