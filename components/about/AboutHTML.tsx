"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import {
  DOCUMENT_HTML_PROFILE,
  sanitizeHtml,
  type HtmlSanitizeProfile,
} from "@/lib/security/sanitizeHtml";
import {
  AboutCol as Col,
  AboutContainer as Container,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_PAGE_HORIZONTAL_PADDING_CLASS_NAME,
  AboutRow as Row,
  ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS,
} from "./AboutLayout";
import styles from "./About.module.css";
import { fetchAboutSectionFile } from "./about.helpers";

const ENS_TITLE_CLASS = `${ABOUT_PAGE_TITLE_CLASS_NAME} tw-pt-4 sm:tw-pt-8`;

const ENS_INLINE_LABEL_CLASS = "tw-font-semibold tw-text-iron-100";
const ENS_ACCENTED_TEXT_CLASS = "tw-font-semibold tw-text-primary-300";
const ENS_DOMAINS_LINK_CLASS =
  "tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 tw-transition-colors hover:tw-text-primary-400 hover:tw-decoration-primary-300 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-[#0D0D0F] motion-reduce:tw-transition-none";
const ENS_INLINE_LABEL_PATTERNS = [
  /('My\s+Names'|'Set as\s+primary name'|My\s+Names|Set as\s+primary name)/g,
  /(Open\s+Safe App|Subdomains\s+Tab|New\s+subname|Edit\s+Records|Add\s+more info|Skip\s+profile)/g,
  /(Available|Finish|Records|Apps|More|app\.safe\.global|Once the 2nd transaction is executed successfully your name will be\s+registered\.)/g,
];
const ENS_REGISTRATION_SUCCESS_CLASS =
  "tw-flex tw-items-start tw-gap-2.5 tw-font-medium tw-text-emerald-400";
const ENS_REGISTRATION_SUCCESS_ICON_CLASS =
  "tw-mt-1.5 tw-flex tw-size-4 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-emerald-400/60 tw-bg-emerald-400/10 tw-text-[10px] tw-font-bold tw-leading-none";
const ENS_PAYMENT_METHOD_NOTES = [
  "When you select the Ethereum payment method it's recommended to enable the Use of the domain name as a primary name.",
  "If you select the Credit or debit card method, then you will need to revisit your profile and set the primary domain name.",
];
const ENS_PAYMENT_METHOD_NOTES_PATTERN =
  /<br\s*\/?>\s*When you select the Ethereum payment method it(?:'|&apos;)s recommended to enable\s+the Use of the domain name as a primary name\.\s*<br\s*\/?>\s*If you select the Credit or debit card method, then you will need to revisit\s+your profile and set the primary domain name\./;
const ENS_REGISTRATION_SUCCESS =
  "Once the 2nd transaction is executed successfully your name will be registered.";

const ENS_IMAGE_PREFIX =
  "https://6529bucket.s3.eu-west-1.amazonaws.com/seize_html/about/images/ens/";

// The hosted English guide is published separately from public/ens.html.
// Empty alternatives avoid repeating the immediately adjacent instructions.
const ENS_IMAGE_ALTS = new Map([
  ["register_1.png", ""],
  ["register_2.png", "Search result for an available name."],
  ["register_3.png", ""],
  ["register_4.png", ""],
  ["register_5.png", ""],
  ["register_6.png", "Countdown to the second registration transaction."],
  ["register_7.png", ""],
  ["register_8.png", ""],
  ["register_9.png", ""],
  ["primary_1.png", "Primary name option in the selected name’s profile."],
  ["primary_2.png", ""],
  ["subdomain_1.png", "Subdomain settings for the selected name."],
  ["subdomain_2.png", ""],
  ["subdomain_3.png", "Subname field for the selected parent domain."],
  ["subdomain_4.png", ""],
]);

function completeEnsImageAlts(body: HTMLElement) {
  for (const image of body.querySelectorAll("img[src]:not([alt])")) {
    const src = image.getAttribute("src");
    if (!src?.startsWith(ENS_IMAGE_PREFIX)) continue;
    const [file] = src.slice(ENS_IMAGE_PREFIX.length).split(/[?#]/);
    const alt = ENS_IMAGE_ALTS.get(file ?? "");
    if (alt !== undefined) image.setAttribute("alt", alt);
  }
}

function formatEnsHtml(html: string) {
  const htmlWithPaymentMethodNotes = html.replace(
    ENS_PAYMENT_METHOD_NOTES_PATTERN,
    `<ul data-ens-payment-notes>${ENS_PAYMENT_METHOD_NOTES.map(
      (note) => `<li>${note}</li>`
    ).join("\n")}</ul>`
  );
  const htmlWithEnsDomainsLinkHover = htmlWithPaymentMethodNotes.replace(
    '<a href="https://ens.domains"',
    `<a class="${ENS_DOMAINS_LINK_CLASS}" href="https://ens.domains"`
  );
  const parsed = new DOMParser().parseFromString(
    htmlWithEnsDomainsLinkHover,
    "text/html"
  );
  completeEnsImageAlts(parsed.body);
  emphasizeEnsLabels(parsed);
  return parsed.body.innerHTML;
}

function ensRegistrationSuccess(parsed: Document) {
  const status = parsed.createElement("span");
  status.dataset["ensRegistrationSuccess"] = "";
  status.className = ENS_REGISTRATION_SUCCESS_CLASS;
  const icon = parsed.createElement("span");
  icon.className = ENS_REGISTRATION_SUCCESS_ICON_CLASS;
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "✓";
  const message = parsed.createElement("span");
  message.textContent = ENS_REGISTRATION_SUCCESS;
  status.append(icon, message);
  return status;
}

function splitEnsLabels(text: string) {
  // Captures occupy odd slots. Split only the remaining prose so that
  // "Edit Records" stays intact when we later look for "Records".
  let parts = [text];
  for (const pattern of ENS_INLINE_LABEL_PATTERNS) {
    parts = parts.flatMap((part, index) =>
      index % 2 === 0 ? part.split(pattern) : [part]
    );
  }
  return parts;
}

// Only style text nodes. A label such as "Finish" can also appear in alt text.
function emphasizeEnsLabels(parsed: Document) {
  const labelOccurrences = new Map<string, number>();
  const walker = parsed.createTreeWalker(parsed.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) texts.push(node);
  }
  for (const text of texts) {
    const parts = splitEnsLabels(text.data);
    if (parts.length === 1) continue;
    text.replaceWith(
      ...parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const normalizedLabel = part.replace(/\s+/g, " ");
        if (normalizedLabel === ENS_REGISTRATION_SUCCESS) {
          return ensRegistrationSuccess(parsed);
        }
        const occurrence = (labelOccurrences.get(normalizedLabel) ?? 0) + 1;
        labelOccurrences.set(normalizedLabel, occurrence);

        const isMockupEmphasis =
          (normalizedLabel !== "'My Names'" || occurrence <= 2) &&
          (normalizedLabel !== "Records" || occurrence === 2) &&
          (normalizedLabel !== "More" || occurrence === 1) &&
          (normalizedLabel !== "app.safe.global" || occurrence === 1);
        if (!isMockupEmphasis) return part;
        const span = parsed.createElement("span");
        span.className =
          normalizedLabel === "app.safe.global"
            ? ENS_ACCENTED_TEXT_CLASS
            : ENS_INLINE_LABEL_CLASS;
        span.textContent = normalizedLabel;
        return span;
      })
    );
  }
}

// formatEnsHtml adds presentation markup around the fetched document, so the
// formatted result is sanitized last. Only the class tokens and flags that the
// formatter itself emits survive; `class` on fetched markup is otherwise dropped.
const ENS_CLASS_TOKENS: ReadonlySet<string> = new Set(
  [
    ENS_INLINE_LABEL_CLASS,
    ENS_ACCENTED_TEXT_CLASS,
    ENS_DOMAINS_LINK_CLASS,
    ENS_REGISTRATION_SUCCESS_CLASS,
    ENS_REGISTRATION_SUCCESS_ICON_CLASS,
  ].flatMap((classNames) => classNames.split(" "))
);

const ENS_HTML_PROFILE: HtmlSanitizeProfile = {
  ...DOCUMENT_HTML_PROFILE,
  attributes: {
    ...DOCUMENT_HTML_PROFILE.attributes,
    a: [...(DOCUMENT_HTML_PROFILE.attributes?.["a"] ?? []), "class"],
    span: ["class", "aria-hidden", "data-ens-registration-success"],
    ul: ["data-ens-payment-notes"],
  },
  classTokens: ENS_CLASS_TOKENS,
};

const ENS_HTML_CONTENT_CLASS = [
  "tw-mx-auto tw-w-full tw-max-w-3xl tw-pb-12 tw-pt-4 tw-text-[0px] tw-font-normal tw-leading-none tw-text-iron-300 sm:tw-pt-4",
  "[&>p:first-child]:tw-mb-8 [&>p:first-child]:tw-mt-0 [&>p:first-child]:tw-text-left [&>p:first-child]:tw-text-sm [&>p:first-child]:tw-leading-6 [&>p:first-child]:tw-text-iron-400",
  "[&>ul:first-of-type]:tw-mb-16 [&>ul:first-of-type]:tw-mt-0 [&>ul:first-of-type]:tw-flex [&>ul:first-of-type]:tw-list-none [&>ul:first-of-type]:tw-flex-col [&>ul:first-of-type]:tw-gap-0 [&>ul:first-of-type]:tw-rounded-xl [&>ul:first-of-type]:tw-border [&>ul:first-of-type]:tw-border-solid [&>ul:first-of-type]:tw-border-iron-800/50 [&>ul:first-of-type]:tw-bg-iron-900/55 [&>ul:first-of-type]:tw-p-6 [&>ul:first-of-type::before]:tw-static [&>ul:first-of-type::before]:tw-mb-3 [&>ul:first-of-type::before]:tw-block [&>ul:first-of-type::before]:tw-text-xs [&>ul:first-of-type::before]:tw-font-semibold [&>ul:first-of-type::before]:tw-uppercase [&>ul:first-of-type::before]:tw-leading-5 [&>ul:first-of-type::before]:tw-tracking-[0.16em] [&>ul:first-of-type::before]:tw-text-iron-400 [&>ul:first-of-type::before]:tw-content-['Contents:'] sm:[&>ul:first-of-type]:tw-p-8",
  "[&>ul:first-of-type>li]:tw-m-0 [&>ul:first-of-type>li]:tw-min-w-0 [&>ul:first-of-type>li]:tw-list-none",
  "[&>ul:first-of-type>li>a]:tw-flex [&>ul:first-of-type>li>a]:tw-min-h-8 [&>ul:first-of-type>li>a]:tw-items-center [&>ul:first-of-type>li>a]:tw-gap-3 [&>ul:first-of-type>li>a]:tw-rounded-sm [&>ul:first-of-type>li>a]:tw-text-sm [&>ul:first-of-type>li>a]:tw-font-medium [&>ul:first-of-type>li>a]:tw-leading-5 [&>ul:first-of-type>li>a]:tw-text-iron-300 [&>ul:first-of-type>li>a]:tw-no-underline [&>ul:first-of-type>li>a]:tw-transition-colors [&>ul:first-of-type>li>a::before]:tw-static [&>ul:first-of-type>li>a::before]:tw-size-1.5 [&>ul:first-of-type>li>a::before]:tw-shrink-0 [&>ul:first-of-type>li>a::before]:tw-rounded-full [&>ul:first-of-type>li>a::before]:tw-bg-primary-400/70 [&>ul:first-of-type>li>a::before]:tw-transition-colors [&>ul:first-of-type>li>a::before]:tw-content-[''] hover:[&>ul:first-of-type>li>a]:tw-text-primary-300 hover:[&>ul:first-of-type>li>a]:tw-no-underline [&>ul:first-of-type>li>a:hover::before]:tw-bg-primary-300 focus-visible:[&>ul:first-of-type>li>a]:tw-outline-none focus-visible:[&>ul:first-of-type>li>a]:tw-ring-2 focus-visible:[&>ul:first-of-type>li>a]:tw-ring-primary-400 motion-reduce:[&>ul:first-of-type>li>a]:tw-transition-none",
  "[&>h4]:tw-mb-0 [&>h4]:tw-mt-0 [&>h4]:tw-scroll-mt-24 [&>h4]:tw-border-x-0 [&>h4]:tw-border-b [&>h4]:tw-border-t-0 [&>h4]:tw-border-solid [&>h4]:tw-border-white/[0.06] [&>h4]:tw-pb-4 [&>h4]:tw-font-sans [&>h4]:tw-text-xl [&>h4]:tw-font-semibold [&>h4]:tw-leading-7 [&>h4]:tw-tracking-tight [&>h4]:tw-text-iron-50",
  "[&>ol]:tw-mb-20 [&>ol]:tw-mt-10 [&>ol]:tw-space-y-16 [&>ol]:tw-list-none [&>ol]:tw-border-x-0 [&>ol]:tw-border-b-0 [&>ol]:tw-border-l [&>ol]:tw-border-t-0 [&>ol]:tw-border-solid [&>ol]:tw-border-white/10 [&>ol]:tw-pl-8 [&>ol]:[counter-reset:ens-step]",
  "[&>ol>li]:tw-relative [&>ol>li]:tw-m-0 [&>ol>li]:tw-min-w-0 [&>ol>li]:tw-text-base [&>ol>li]:tw-font-normal [&>ol>li]:tw-leading-7 [&>ol>li]:tw-text-iron-300 [&>ol>li]:[counter-increment:ens-step]",
  "[&>ol>li::before]:tw-absolute [&>ol>li::before]:-tw-left-12 [&>ol>li::before]:tw-top-0 [&>ol>li::before]:tw-flex [&>ol>li::before]:tw-size-8 [&>ol>li::before]:tw-items-center [&>ol>li::before]:tw-justify-center [&>ol>li::before]:tw-rounded-full [&>ol>li::before]:tw-border [&>ol>li::before]:tw-border-solid [&>ol>li::before]:tw-border-white/20 [&>ol>li::before]:tw-bg-[#111115] [&>ol>li::before]:tw-font-mono [&>ol>li::before]:tw-text-xs [&>ol>li::before]:tw-font-semibold [&>ol>li::before]:tw-leading-none [&>ol>li::before]:tw-text-iron-200 [&>ol>li::before]:tw-shadow-[0_0_15px_rgba(255,255,255,0.05)] [&>ol>li::before]:tw-content-[counter(ens-step)]",
  "[&_ol>br]:tw-hidden [&>br]:tw-hidden",
  "[&_ol>li>ul:not([data-ens-payment-notes])]:tw-mb-0 [&_ol>li>ul:not([data-ens-payment-notes])]:tw-mt-6 [&_ol>li>ul:not([data-ens-payment-notes])]:tw-space-y-3 [&_ol>li>ul:not([data-ens-payment-notes])]:tw-rounded-xl [&_ol>li>ul:not([data-ens-payment-notes])]:tw-border [&_ol>li>ul:not([data-ens-payment-notes])]:tw-border-solid [&_ol>li>ul:not([data-ens-payment-notes])]:tw-border-iron-800/50 [&_ol>li>ul:not([data-ens-payment-notes])]:tw-bg-iron-900/55 [&_ol>li>ul:not([data-ens-payment-notes])]:tw-p-5 sm:[&_ol>li>ul:not([data-ens-payment-notes])]:tw-p-6",
  "[&_ol>li>ul:not([data-ens-payment-notes])>li]:tw-m-0 [&_ol>li>ul:not([data-ens-payment-notes])>li]:tw-pl-2 [&_ol>li>ul:not([data-ens-payment-notes])>li]:tw-text-base [&_ol>li>ul:not([data-ens-payment-notes])>li]:tw-leading-7 [&_ol>li>ul:not([data-ens-payment-notes])>li]:tw-text-iron-300 [&_ol>li>ul:not([data-ens-payment-notes])>li::marker]:tw-text-primary-400",
  "[&_ol>li>ul[data-ens-payment-notes]]:tw-mb-0 [&_ol>li>ul[data-ens-payment-notes]]:tw-mt-4 [&_ol>li>ul[data-ens-payment-notes]]:tw-list-outside [&_ol>li>ul[data-ens-payment-notes]]:tw-list-disc [&_ol>li>ul[data-ens-payment-notes]]:tw-space-y-2 [&_ol>li>ul[data-ens-payment-notes]]:tw-pl-5",
  "[&_ol>li>ul[data-ens-payment-notes]>li]:tw-m-0 [&_ol>li>ul[data-ens-payment-notes]>li]:tw-pl-1 [&_ol>li>ul[data-ens-payment-notes]>li]:tw-text-base [&_ol>li>ul[data-ens-payment-notes]>li]:tw-font-normal [&_ol>li>ul[data-ens-payment-notes]>li]:tw-leading-7 [&_ol>li>ul[data-ens-payment-notes]>li]:tw-text-iron-300 [&_ol>li>ul[data-ens-payment-notes]>li::marker]:tw-text-primary-400",
  "[&>p:not(:first-child)]:tw-mb-0 [&>p:not(:first-child)]:tw-mt-10 [&>p:not(:first-child)]:tw-text-base [&>p:not(:first-child)]:tw-font-semibold [&>p:not(:first-child)]:tw-leading-6 [&>p:not(:first-child)]:tw-text-primary-300",
  "[&_div]:tw-mx-auto [&_div]:tw-my-6 [&_div]:tw-w-fit [&_div]:tw-max-w-full [&_div]:tw-overflow-hidden [&_div]:tw-rounded-xl [&_div]:tw-border [&_div]:tw-border-solid [&_div]:tw-border-white/[0.08] [&_div]:tw-bg-iron-950 [&_div]:tw-p-2 [&_div]:tw-shadow-[0_20px_42px_rgba(0,0,0,0.32)]",
  "[&_img]:tw-block [&_img]:tw-h-auto [&_img]:tw-max-h-[60vh] [&_img]:tw-w-auto [&_img]:tw-max-w-full [&_img]:tw-rounded-lg [&_img]:tw-border [&_img]:tw-border-solid [&_img]:tw-border-white/[0.03]",
  "[&_a]:tw-break-words [&_a]:tw-rounded-sm [&_a]:tw-font-semibold [&_a]:tw-text-primary-300 [&_a]:tw-underline [&_a]:tw-decoration-primary-400/50 [&_a]:tw-underline-offset-4",
].join(" ");

interface Props {
  path: string;
  title: string;
}

export default function AboutHTML(props: Readonly<Props>) {
  const [html, setHtml] = useState<string>("");
  const isEns = props.path === "ens";
  useEffect(() => {
    let ignore = false;
    fetchAboutSectionFile(props.path)
      .then((content) => {
        if (!ignore) {
          setHtml(
            props.path === "ens"
              ? sanitizeHtml(formatEnsHtml(content), ENS_HTML_PROFILE)
              : sanitizeHtml(content)
          );
        }
      })
      .catch(() => {
        if (!ignore) {
          setHtml("");
        }
      });
    return () => {
      ignore = true;
    };
  }, [props.path]);

  let titleLighter = "";
  let titleDarker = props.title;

  if (props.title?.includes(" ")) {
    const [firstWord, ...rest] = props.title.split(" ");
    titleLighter = firstWord!;
    titleDarker = rest.join(" ");
  }

  return (
    <Container
      lang={isEns ? "en-US" : undefined}
      className={
        isEns
          ? `tw-pb-12 max-sm:tw-px-0 ${ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS}`
          : undefined
      }
    >
      {props.title && (
        <Row className={isEns ? "max-sm:tw-mx-0" : undefined}>
          <Col
            className={
              isEns
                ? "tw-mx-auto tw-w-full tw-max-w-3xl max-sm:tw-px-1"
                : undefined
            }
          >
            <h1 className={isEns ? ENS_TITLE_CLASS : undefined}>
              {titleLighter && `${titleLighter} `}
              {titleDarker}
            </h1>
          </Col>
        </Row>
      )}
      <Row className={isEns ? "max-sm:tw-mx-0" : undefined}>
        <Col
          className={clsx(
            styles["htmlContainer"],
            !isEns && ABOUT_PAGE_HORIZONTAL_PADDING_CLASS_NAME,
            isEns && styles["ensContent"],
            isEns && ENS_HTML_CONTENT_CLASS,
            isEns && "max-sm:tw-px-1"
          )}
          dangerouslySetInnerHTML={{
            __html: html,
          }}
        ></Col>
      </Row>
    </Container>
  );
}
