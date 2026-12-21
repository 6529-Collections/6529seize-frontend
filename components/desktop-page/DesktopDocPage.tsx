"use client";

import ReleaseSectionDoc, {
  type ReleaseSectionDocPart,
} from "@/components/release-section/ReleaseSectionDoc";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import DesktopPageFrame, { type DesktopSection } from "./DesktopPageFrame";

// Keep install commands, literal paths, link targets and bookmark structure
// intact even if a catalogue entry loses its Markdown during translation.
function markdownContract(markdown: string) {
  return JSON.stringify([
    markdown.match(/^###? /gm),
    markdown.match(/`[^`\n]+`/g),
    markdown.match(/\]\([^)\n]+\)/g),
  ]);
}

function checkedPart(part: ReleaseSectionDocPart): ReleaseSectionDocPart {
  const source = part.sourceMarkdown;
  if (!source || markdownContract(source) === markdownContract(part.markdown)) {
    return part;
  }
  return { ...part, markdown: source, lang: "en-US" };
}

/** A text page under /desktop: the guide or the known issues. */
export default function DesktopDocPage({
  section,
  eyebrow,
  title,
  lead,
  parts,
}: {
  readonly section: DesktopSection;
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly parts: readonly ReleaseSectionDocPart[];
}) {
  const locale = useBrowserLocale();
  return (
    <DesktopPageFrame
      current={section}
      eyebrow={eyebrow}
      title={title}
      lead={lead}
    >
      <ReleaseSectionDoc
        contentsId="desktop-doc-contents"
        contentsLabel={t(locale, "desktopPage.doc.contents")}
        parts={parts.map(checkedPart)}
      />
    </DesktopPageFrame>
  );
}
