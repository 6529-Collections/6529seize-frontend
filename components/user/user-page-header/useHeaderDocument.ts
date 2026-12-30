"use client";

import { useMemo } from "react";

import type { CicStatement } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import type { IdentityContent } from "@/lib/identity-content/profileContent";
import {
  useHeaderContent,
  type HeaderContent,
  type SiteValues,
} from "../identity-page/useIdentityContent";
import { getWebsiteStatement } from "./HeaderWebsite";

const ABOUT_STATEMENT_TYPE: CicStatement["statement_type"] = STATEMENT_TYPE.BIO;

function getAboutStatement(
  statements: CicStatement[] | null | undefined
): CicStatement | null {
  return (
    statements?.find(
      (statement) =>
        statement.statement_type === ABOUT_STATEMENT_TYPE &&
        statement.statement_group === STATEMENT_GROUP.GENERAL
    ) ?? null
  );
}

/**
 * The header's About statement on 6529.io, and the picture, banner, About
 * and website the header shows. The identity's profile document on the 6529
 * chain: one the holder signed shows whole; useHeaderContent says where
 * 6529.io's own values show.
 */
export function useHeaderDocument(
  profile: ApiIdentity,
  statements: CicStatement[],
  banners: Pick<SiteValues, "defaultBanner1" | "defaultBanner2">,
  initialDocument: IdentityContent | null
): {
  readonly aboutStatement: CicStatement | null;
  readonly documentContent: HeaderContent;
} {
  const aboutStatement = useMemo(
    () => getAboutStatement(statements),
    [statements]
  );
  const websiteStatement = useMemo(
    () => getWebsiteStatement(statements),
    [statements]
  );
  const documentContent = useHeaderContent(
    profile,
    {
      ...banners,
      hasAbout: aboutStatement !== null,
      website: websiteStatement?.statement_value ?? null,
    },
    initialDocument
  );
  return { aboutStatement, documentContent };
}
