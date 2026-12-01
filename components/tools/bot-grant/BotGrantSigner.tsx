"use client";

import {
  CheckCircleIcon,
  CheckIcon,
  ClipboardDocumentIcon,
} from "@heroicons/react/24/outline";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAccount } from "wagmi";

import { ABOUT_CARD_CLASS_NAME } from "@/components/about/AboutLayout";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useAppGrantSigner } from "@/components/auth/useAppGrantSigner";
import ContinueInBrowserNotice from "@/components/desktop/ContinueInBrowserNotice";
import Button from "@/components/utils/button/Button";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatList, formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/bot-grant";
import {
  botGrantTypedData,
  type PinnedBotGrant,
} from "@/lib/bot-grants/pinned-grants";
import { recoverAppGrantSigner } from "@/lib/device-signing/app-grant";

const CARD = `${ABOUT_CARD_CLASS_NAME} tw-flex tw-flex-col tw-gap-5 tw-p-5 sm:tw-p-6`;
const HEADING =
  "tw-m-0 tw-text-xl tw-font-semibold tw-leading-7 tw-text-iron-50";
const TEXT = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
const SMALL = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400";
const MONO = "tw-break-all tw-font-mono tw-text-sm tw-leading-6";
const ACTION = "tw-w-full sm:tw-w-auto sm:tw-self-start";
const EXPIRY_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "long",
  year: "numeric",
};
const COPY_RESET_MS = 2000;

type Signing =
  | { readonly status: "idle" | "wallet" | "rejected" | "failed" | "mismatch" }
  | { readonly status: "signed"; readonly signature: string };

const IDLE: Signing = { status: "idle" };

function Notice({
  children,
  tone = "plain",
}: {
  readonly children: ReactNode;
  readonly tone?: "plain" | "error";
}) {
  if (tone === "error") {
    return (
      <p
        role="alert"
        className="tw-m-0 tw-text-base tw-leading-7 tw-text-error"
      >
        {children}
      </p>
    );
  }
  // <output> is a status: screen readers say it when it appears.
  return (
    <output className="tw-m-0 tw-block tw-text-base tw-leading-7 tw-text-iron-100">
      {children}
    </output>
  );
}

function Row({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-3">
      <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
        {label}
      </dt>
      <dd className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

function botList(
  locale: SupportedLocale,
  grants: readonly PinnedBotGrant[]
): string {
  return formatList(
    locale,
    grants.map((grant) => grant.handle)
  );
}

/** Not connected yet: what the page is for and the one button. */
function ConnectStep({
  locale,
  grants,
  onConnect,
}: {
  readonly locale: SupportedLocale;
  readonly grants: readonly PinnedBotGrant[];
  readonly onConnect: () => void;
}) {
  return (
    <section className={CARD} aria-labelledby="bot-grant-connect">
      <h2 id="bot-grant-connect" className={HEADING}>
        {t(locale, "tools.botGrant.connect.heading")}
      </h2>
      <p className={TEXT}>
        {t(locale, "tools.botGrant.connect.body", {
          bots: botList(locale, grants),
        })}
      </p>
      <Button size="lg" className={ACTION} onClick={onConnect}>
        {t(locale, "tools.botGrant.connect.button")}
      </Button>
    </section>
  );
}

/** A connected wallet that no bot uses: nothing to sign. */
function NotABotWallet({
  locale,
  grants,
  account,
  onConnectAnother,
}: {
  readonly locale: SupportedLocale;
  readonly grants: readonly PinnedBotGrant[];
  readonly account: string;
  readonly onConnectAnother: () => void;
}) {
  return (
    <section className={CARD} aria-labelledby="bot-grant-not-bot">
      <h2 id="bot-grant-not-bot" className={HEADING}>
        {t(locale, "tools.botGrant.notBot.heading")}
      </h2>
      <p className={`${TEXT} tw-break-words`}>
        {t(locale, "tools.botGrant.notBot.body", {
          wallet: account,
          bots: botList(locale, grants),
        })}
      </p>
      <Button
        size="lg"
        variant="secondary"
        className={ACTION}
        onClick={onConnectAnother}
      >
        {t(locale, "tools.botGrant.connect.another")}
      </Button>
    </section>
  );
}

type CopyState = "idle" | "copied" | "failed";

const COPY_TEXT: Readonly<
  Record<CopyState, "tools.botGrant.copy.idle" | "tools.botGrant.copy.copied">
> = {
  idle: "tools.botGrant.copy.idle",
  copied: "tools.botGrant.copy.copied",
  failed: "tools.botGrant.copy.idle",
};

/** The signature, focused when it appears, with a Copy button. */
function SignedResult({
  locale,
  grant,
  signature,
}: {
  readonly locale: SupportedLocale;
  readonly grant: PinnedBotGrant;
  readonly signature: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLParagraphElement>(null);
  const [copy, setCopy] = useState<CopyState>("idle");

  // The Sign button is gone: put focus on what replaced it.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (copy === "idle") {
      return undefined;
    }
    const timer = setTimeout(() => setCopy("idle"), COPY_RESET_MS);
    return () => clearTimeout(timer);
  }, [copy]);

  const copySignature = async () => {
    try {
      await navigator.clipboard.writeText(signature);
      setCopy("copied");
    } catch {
      // No clipboard here: select the text so the holder can copy it.
      try {
        if (box.current) {
          globalThis.getSelection()?.selectAllChildren(box.current);
        }
      } catch {
        // The text stays selectable by hand.
      }
      setCopy("failed");
    }
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <div className="tw-flex tw-items-start tw-gap-3">
        <CheckCircleIcon
          aria-hidden="true"
          className="tw-size-7 tw-flex-none tw-text-success"
        />
        <h3
          ref={heading}
          tabIndex={-1}
          className={`${HEADING} focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
        >
          {t(locale, "tools.botGrant.signed.heading")}
        </h3>
      </div>
      <p id="bot-grant-signature-label" className={SMALL}>
        {t(locale, "tools.botGrant.signed.label", { bot: grant.handle })}
      </p>
      <p
        ref={box}
        aria-labelledby="bot-grant-signature-label"
        className={`${MONO} tw-m-0 tw-select-all tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-3 tw-text-iron-100`}
      >
        {signature}
      </p>
      <Button
        size="lg"
        variant="secondary"
        className={ACTION}
        onClick={() => void copySignature()}
      >
        {copy === "copied" ? (
          <CheckIcon aria-hidden="true" className="tw-size-5 tw-text-success" />
        ) : (
          <ClipboardDocumentIcon aria-hidden="true" className="tw-size-5" />
        )}
        <span aria-live="polite">{t(locale, COPY_TEXT[copy])}</span>
      </Button>
      {copy === "failed" && (
        <Notice>{t(locale, "tools.botGrant.copy.failed")}</Notice>
      )}
      <p className={SMALL}>{t(locale, "tools.botGrant.signed.note")}</p>
    </div>
  );
}

function signLabel(signing: Signing) {
  if (signing.status === "wallet") {
    return "tools.botGrant.sign.waiting" as const;
  }
  return signing.status === "idle"
    ? ("tools.botGrant.sign.first" as const)
    : ("tools.botGrant.sign.again" as const);
}

function SigningNotice({
  locale,
  grant,
  signing,
}: {
  readonly locale: SupportedLocale;
  readonly grant: PinnedBotGrant;
  readonly signing: Signing;
}) {
  switch (signing.status) {
    case "rejected":
      return <Notice>{t(locale, "tools.botGrant.sign.rejected")}</Notice>;
    case "failed":
      return (
        <Notice tone="error">{t(locale, "tools.botGrant.sign.failed")}</Notice>
      );
    case "mismatch":
      return (
        <Notice tone="error">
          {t(locale, "tools.botGrant.sign.mismatch", { wallet: grant.wallet })}
        </Notice>
      );
    case "idle":
    case "wallet":
    case "signed":
      return null;
  }
}

/** The connected bot's grant: what it allows, the Sign button, the result. */
function BotGrantCard({
  locale,
  grant,
  grants,
}: {
  readonly locale: SupportedLocale;
  readonly grant: PinnedBotGrant;
  readonly grants: readonly PinnedBotGrant[];
}) {
  const signAppGrant = useAppGrantSigner();
  const typedData = botGrantTypedData(grant.handle, grants);
  // Kept with the wallet it is for, so another wallet starts over.
  const [signingState, setSigningState] = useState<{
    readonly wallet: string;
    readonly signing: Signing;
  }>({ wallet: grant.wallet, signing: IDLE });
  const signing =
    signingState.wallet === grant.wallet ? signingState.signing : IDLE;

  const sign = useCallback(async () => {
    if (!typedData) {
      return;
    }
    const show = (next: Signing) =>
      setSigningState({ wallet: grant.wallet, signing: next });
    show({ status: "wallet" });
    const result = await signAppGrant(typedData);
    if ("userRejected" in result) {
      show({ status: "rejected" });
      return;
    }
    if ("error" in result) {
      show({ status: "failed" });
      return;
    }
    // Shown only once it is the bot wallet's own signature over this grant.
    const signer = await recoverAppGrantSigner(
      typedData.message,
      result.signature
    );
    show(
      signer === grant.wallet
        ? { status: "signed", signature: result.signature }
        : { status: "mismatch" }
    );
  }, [grant.wallet, signAppGrant, typedData]);

  return (
    <section className={CARD} aria-labelledby="bot-grant-card">
      <h2 id="bot-grant-card" className={HEADING}>
        {t(locale, "tools.botGrant.card.heading", { bot: grant.handle })}
      </h2>
      {typedData && (
        <p className={TEXT}>
          {t(locale, "tools.botGrant.card.intro", { bot: grant.handle })}
        </p>
      )}
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-3">
        <Row label={t(locale, "tools.botGrant.row.bot")}>{grant.handle}</Row>
        <Row label={t(locale, "tools.botGrant.row.wallet")}>
          <span className={`${MONO} tw-block`}>{grant.wallet}</span>
        </Row>
        {typedData && (
          <>
            <Row label={t(locale, "tools.botGrant.row.can")}>
              {t(locale, "tools.botGrant.row.canValue", { bot: grant.handle })}
            </Row>
            <Row label={t(locale, "tools.botGrant.row.cannot")}>
              {t(locale, "tools.botGrant.row.cannotValue")}
            </Row>
            <Row label={t(locale, "tools.botGrant.row.held")}>
              {t(locale, "tools.botGrant.row.heldValue")}
            </Row>
            <Row label={t(locale, "tools.botGrant.row.expires")}>
              {formatUtcDate(
                locale,
                Number(typedData.message.expiresAt) * 1000,
                EXPIRY_DATE_FORMAT
              )}
            </Row>
          </>
        )}
      </dl>
      {typedData ? (
        <>
          <p className={TEXT}>{t(locale, "tools.botGrant.cost")}</p>
          {/* The result is announced here and takes focus when it appears. */}
          <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-4">
            {signing.status === "signed" && (
              <SignedResult
                locale={locale}
                grant={grant}
                signature={signing.signature}
              />
            )}
          </div>
          {signing.status !== "signed" && (
            <>
              <SigningNotice locale={locale} grant={grant} signing={signing} />
              <Button
                size="lg"
                className={ACTION}
                loading={signing.status === "wallet"}
                onClick={() => void sign()}
              >
                {t(locale, signLabel(signing))}
              </Button>
              <p className={SMALL}>{t(locale, "tools.botGrant.walletShows")}</p>
            </>
          )}
        </>
      ) : (
        <Notice tone="error">{t(locale, "tools.botGrant.invalid")}</Notice>
      )}
    </section>
  );
}

/**
 * /tools/bot-grant: the holder of a bot's wallet connects it and signs that
 * bot's pinned device grant. Sends nothing anywhere; the holder copies the
 * signature to the 6529 team.
 */
export default function BotGrantSigner({
  grants,
}: {
  readonly grants: readonly PinnedBotGrant[];
}) {
  const locale = useBrowserLocale();
  const { seizeConnect, seizeConnectFresh } = useSeizeConnectContext();
  // The wallet that signs: the live connection, even when the site keeps
  // another of the holder's accounts active.
  const live = useAccount();
  const forwarding = useIsDesktopBrowserWallet();
  const account =
    live.isConnected && live.address ? live.address.toLowerCase() : null;

  // 6529 Desktop's browser forwarding signs only what its browser page can
  // describe: this page signs on the website, with the browser wallet.
  if (forwarding) {
    return <ContinueInBrowserNotice />;
  }
  if (!account) {
    return (
      <ConnectStep locale={locale} grants={grants} onConnect={seizeConnect} />
    );
  }
  const grant = grants.find((pinned) => pinned.wallet === account);
  if (!grant) {
    return (
      <NotABotWallet
        locale={locale}
        grants={grants}
        account={account}
        onConnectAnother={() => void seizeConnectFresh()}
      />
    );
  }
  return <BotGrantCard locale={locale} grant={grant} grants={grants} />;
}
