"use client";

import "@/i18n/namespaces/wave-art-submission";
import React, { useCallback } from "react";
import { useAuth } from "@/components/auth/Auth";
import { Section, TraitField } from "./traits";
import { FieldType, getFormSections } from "./traits/schema";
import type { ApiMainStageTraitRule } from "@/generated/models/ApiMainStageTraitRule";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import type { TraitsData } from "./submission/types/TraitsData";

interface MemesArtSubmissionTraitsProps {
  readonly hideCollab?: boolean;
  readonly traitRules?: readonly ApiMainStageTraitRule[] | undefined;
  readonly collaboratorPicker?: React.ReactNode;
  readonly traits: TraitsData;
  readonly setTraits: (traits: Partial<TraitsData>) => void;
  readonly showTitle?: boolean | undefined;
  readonly validationErrors?:
    | Partial<Record<keyof TraitsData, string | null>>
    | undefined;
  readonly onFieldBlur?: ((field: keyof TraitsData) => void) | undefined;
  readonly readOnlyOverrides?: Partial<Record<keyof TraitsData, boolean>>;
  readonly showRequiredMarkers?: boolean | undefined;
  readonly size?: "default" | "sm" | undefined;
}

/**
 * MemesArtSubmissionTraits - Component for managing all artwork trait fields
 *
 * Simplified implementation with direct updates to the central state
 */
const MemesArtSubmissionTraits: React.FC<MemesArtSubmissionTraitsProps> = ({
  hideCollab = false,
  traitRules,
  collaboratorPicker,
  traits,
  setTraits,
  showTitle = true,
  validationErrors = {},
  onFieldBlur,
  readOnlyOverrides,
  showRequiredMarkers = false,
  size,
}) => {
  const { connectedProfile } = useAuth();
  const locale = useBrowserLocale();

  // Get the user profile from connected account
  const userProfile = connectedProfile?.handle;

  // Direct field update handlers - much simpler now
  const updateText = useCallback(
    (field: keyof TraitsData, value: string) => {
      setTraits({ [field]: value });
    },
    [setTraits]
  );

  const updateBoolean = useCallback(
    (field: keyof TraitsData, value: boolean) => {
      setTraits({ [field]: value });
    },
    [setTraits]
  );

  const updateNumber = useCallback(
    (field: keyof TraitsData, value: number) => {
      setTraits({ [field]: value });
    },
    [setTraits]
  );

  const formSections = React.useMemo(
    () =>
      getFormSections(userProfile, readOnlyOverrides).map((section) => ({
        ...section,
        fields: section.fields.filter(
          (field) => !hideCollab || field.field !== "collab"
        ),
      })),
    [userProfile, readOnlyOverrides, hideCollab]
  );

  return (
    <div className="tw-flex tw-flex-col">
      {showTitle && (
        <h2 className="tw-mb-5 tw-text-base tw-font-semibold tw-tracking-tight tw-text-iron-100">
          {t(locale, "waves.artSubmission.traits.heading")}
        </h2>
      )}

      <div className="tw-flex tw-flex-col tw-gap-y-10">
        {formSections.map((section) => {
          const sectionKey =
            section.title ||
            section.fields.map((field) => field.field).join("|");

          const renderField = (field: (typeof section.fields)[number]) => {
            const rule = traitRules?.find(({ key }) => key === field.field);
            const readOnlyOverride = readOnlyOverrides?.[field.field];
            let definition = field;
            if (field.type === FieldType.TEXT && rule?.default_value === "No") {
              definition = {
                ...field,
                placeholder: t(locale, "memes.submission.traits.useNo"),
              };
            } else if (field.type === FieldType.DROPDOWN && rule?.choices) {
              definition = { ...field, options: rule.choices };
            } else if (field.type === FieldType.NUMBER && rule) {
              definition = {
                ...field,
                min: rule.minimum ?? field.min,
                max: rule.maximum ?? field.max,
              };
            }
            const traitFieldOverrideProps =
              readOnlyOverride === undefined
                ? {}
                : { readOnlyOverride: Boolean(readOnlyOverride) };
            return (
              <TraitField
                key={field.field}
                definition={definition}
                {...traitFieldOverrideProps}
                traits={traits}
                updateText={updateText}
                updateNumber={updateNumber}
                updateBoolean={updateBoolean}
                error={validationErrors[field.field]}
                onBlur={
                  onFieldBlur ? () => onFieldBlur(field.field) : undefined
                }
                showRequiredMarkers={
                  showRequiredMarkers && (rule?.required ?? true)
                }
                size={size}
              />
            );
          };

          // Basic Information: artist + seizeArtistProfile side-by-side, memeName below
          if (section.title === "Basic Information") {
            const artistField = section.fields.find(
              (f) => f.field === "artist"
            );
            const profileField = section.fields.find(
              (f) => f.field === "seizeArtistProfile"
            );
            const remainingFields = section.fields.filter(
              (f) => f.field !== "artist" && f.field !== "seizeArtistProfile"
            );

            return (
              <Section key={sectionKey} title={section.title}>
                <div className="tw-flex tw-flex-col tw-gap-x-6 tw-gap-y-8">
                  <div className="tw-grid tw-grid-cols-1 tw-gap-x-5 tw-gap-y-8 sm:tw-grid-cols-2">
                    {artistField && renderField(artistField)}
                    {profileField && renderField(profileField)}
                  </div>
                  {collaboratorPicker}
                  {remainingFields.map((field) => renderField(field))}
                </div>
              </Section>
            );
          }

          // Card Points: two columns on mobile, all four from medium screens
          if (section.title === "Card Points") {
            return (
              <Section key={sectionKey} title={section.title}>
                <div className="tw-grid tw-grid-cols-2 tw-gap-4 md:tw-grid-cols-4">
                  {section.fields.map((field) => renderField(field))}
                </div>
              </Section>
            );
          }

          // Card Attributes: 2-column grid for boolean toggles
          if (section.title === "Card Attributes") {
            return (
              <Section key={sectionKey} title={section.title}>
                <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-2">
                  {section.fields.map((field) => renderField(field))}
                </div>
              </Section>
            );
          }

          return (
            <Section key={sectionKey} title={section.title}>
              <div className="tw-grid tw-grid-cols-1 tw-gap-x-5 tw-gap-y-8 sm:tw-grid-cols-2">
                {section.fields.map((field) => renderField(field))}
              </div>
            </Section>
          );
        })}
      </div>
    </div>
  );
};

// Use React.memo to prevent unnecessary rerenders
export default React.memo(MemesArtSubmissionTraits);
