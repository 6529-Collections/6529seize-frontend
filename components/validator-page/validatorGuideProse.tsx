import "@/i18n/namespaces/validator-guide";
import { Children, isValidElement, type ReactNode } from "react";

import source from "@/i18n/messages/validatorGuide.en-US.json";
import identityMessages from "@/i18n/messages/chainIdentity.en-US.json";
import { GuideText } from "./ValidatorGuideText";

const prose = new Set(
  Object.entries(source)
    .filter(
      ([id]) =>
        id.startsWith("validatorGuide.reading.prose.") ||
        id.startsWith("validatorGuide.reading.heading.") ||
        id.startsWith("validatorGuide.reading.pages.")
    )
    .map(([, value]) => value)
);
prose.add(source["validatorGuide.reading.intro"]);
prose.add(source["validatorGuide.reading.paths.setupLabel"]);
prose.add(source["validatorGuide.reading.paths.existing.purchase"]);
prose.add(identityMessages["chainIdentity.onboarding.ready"]);
prose.add(identityMessages["chainIdentity.onboarding.active"]);

type MarkdownChild = { readonly node?: { readonly tagName?: string } };

// Only use already-sanitized React elements. Instructions in code, UI labels
// and link destinations stay in the authored Markdown, never in translations.
function slotKind(child: ReactNode) {
  if (!isValidElement<MarkdownChild>(child)) return undefined;
  switch (child.props.node?.tagName ?? "") {
    case "a":
      return "link";
    case "strong":
      return "label";
    case "code":
      return "code";
    default:
      return undefined;
  }
}

function isNestedList(child: ReactNode) {
  if (!isValidElement<MarkdownChild>(child)) return false;
  const tag = child.props.node?.tagName;
  return tag === "ul" || tag === "ol";
}

export function renderGuideProse(children: ReactNode) {
  // A tight Markdown list can put the introduction and a sublist in one
  // item. Translate the introduction alone. Keep the original list nodes.
  const parts = Children.toArray(children);
  const listAt = parts.findIndex(isNestedList);
  const inline = listAt < 0 ? parts : parts.slice(0, listAt);
  let text = "";
  let position = 0;
  const slots: Record<string, ReactNode> = {};
  for (const child of inline) {
    if (typeof child === "string") {
      text += child;
      continue;
    }
    const kind = slotKind(child);
    if (!kind) return children;
    position += 1;
    const name = `${kind}${position}`;
    text += `{${name}}`;
    slots[name] = (
      <span key={name} lang="en-US">
        {child}
      </span>
    );
  }
  // Only separate Markdown's newline before a sublist. Other changes to
  // the source still require an exact match or keep the original children.
  const lead = listAt < 0 ? text : text.replace(/\n+$/u, "");
  if (!prose.has(lead)) return children;
  const translated = <GuideText text={lead} slots={slots} />;
  if (listAt < 0) return translated;
  return (
    <>
      {translated}
      {text.slice(lead.length)}
      {parts.slice(listAt)}
    </>
  );
}
