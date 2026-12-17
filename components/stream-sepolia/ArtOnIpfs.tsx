"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Address } from "viem";

import { useAuth } from "@/components/auth/authContext";
import DotLoader from "@/components/dotLoader/DotLoader";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import { rememberArtAddress } from "@/lib/stream/artLink";
import { worksForIpfs, type Draft } from "@/lib/stream/createDraft";
import {
  IpfsArtError,
  storeArtOnIpfs,
  type ArtPins,
  type IpfsArtProblem,
  type IpfsArtProgress,
  type IpfsArtStage,
  type PinnedArt,
} from "@/lib/stream/ipfsArt";

import { LINK } from "./createShared";
import { formatCount } from "./format";

const PROBLEMS: Record<Exclude<IpfsArtProblem, "refused">, MessageKey> = {
  signIn: "streamSepolia.ipfs.error.signIn",
  noProfile: "streamSepolia.ipfs.error.noProfile",
  tooLarge: "streamSepolia.ipfs.error.tooLarge",
  notAvailable: "streamSepolia.ipfs.error.notAvailable",
  notReady: "streamSepolia.ipfs.error.notReady",
  node: "streamSepolia.ipfs.error.node",
  wrongAnswer: "streamSepolia.ipfs.error.wrongAnswer",
  hashMismatch: "streamSepolia.ipfs.error.hashMismatch",
  unreadable: "streamSepolia.ipfs.error.unreadable",
  failed: "streamSepolia.ipfs.error.failed",
};

function problemText(error: unknown, locale: SupportedLocale): string {
  if (!(error instanceof IpfsArtError)) return t(locale, PROBLEMS.failed);
  // The upload's own refusals (the daily limit, the size) are already sentences for the person uploading.
  return error.problem === "refused" ? error.message : t(locale, PROBLEMS[error.problem]);
}

const STAGES: Record<IpfsArtStage, MessageKey> = {
  uploading: "streamSepolia.ipfs.stage.uploading",
  processing: "streamSepolia.ipfs.stage.processing",
  pinning: "streamSepolia.ipfs.stage.pinning",
  checking: "streamSepolia.ipfs.stage.checking",
};

interface Stage {
  /** Which of the files going to IPFS, from 0. */
  readonly work: number;
  readonly stage: IpfsArtStage;
  readonly percent: number | undefined;
}

function stageText(stage: Stage, total: number, locale: SupportedLocale): string {
  const text = t(locale, STAGES[stage.stage], { percent: formatCount(stage.percent ?? 0, locale) });
  if (total === 1) return text;
  return t(locale, "streamSepolia.ipfs.stage.ofMany", { n: formatCount(stage.work + 1, locale), count: formatCount(total, locale), text });
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

type PickedFile = ReturnType<typeof worksForIpfs>[number];

/** What earlier tries got done for each file, so trying again does not upload or pin again. */
interface Kept {
  readonly progress: IpfsArtProgress[];
  readonly pinned: (PinnedArt | null)[];
}

/**
 * Stores each file that goes to IPFS, in package order. Returns the pinned art
 * by work, and whether any stored file differs from the picked one (the
 * upload removed something from the image).
 */
async function storeAll(
  files: readonly PickedFile[],
  kept: Kept,
  locale: SupportedLocale,
  onStage: (stage: Stage) => void
): Promise<{ pins: ArtPins; changed: boolean }> {
  let work = 0;
  let changed = false;
  for (const [index, file] of files.entries()) {
    if (!file) {
      kept.pinned[index] = null;
      continue;
    }
    const at = work++;
    kept.pinned[index] ??= await storeArtOnIpfs({
      file,
      progress: (kept.progress[index] ??= {}),
      locale,
      onStage: (stage, percent) => onStage({ work: at, stage, percent }),
    });
    const art = kept.pinned[index];
    // Kept on this device, so the artist can link the art later from the work's page.
    rememberArtAddress(art.sha256, art.uri);
    if (!sameBytes(art.bytes, file.bytes)) changed = true;
  }
  return { pins: [...kept.pinned], changed };
}

const QUIET_BUTTON =
  "tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-semibold tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";
const ROW = "tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2";
const TEXT = "tw-m-0 tw-text-sm tw-text-iron-300";

/**
 * What a wallet that cannot store art yet is told: its profile is still being
 * read, it has no 6529 profile, or it is not signed in. Null when it can.
 */
function Blocked({ viewer, useChain }: { readonly viewer: Address; readonly useChain: ReactNode }) {
  const locale = useBrowserLocale();
  const { connectedProfile, isAuthenticated, fetchingProfile, requestAuth } = useAuth();
  if (fetchingProfile) {
    return (
      <div role="status" className="tw-flex tw-items-center tw-gap-3 tw-py-2 tw-text-sm tw-text-iron-400">
        <DotLoader />
        <span>{t(locale, "streamSepolia.ipfs.checkingProfile")}</span>
      </div>
    );
  }
  if (!connectedProfile?.handle) {
    return (
      <>
        <p className={TEXT}>{t(locale, "streamSepolia.ipfs.noProfile")}</p>
        <div className={ROW}>
          <Link href={`/${viewer.toLowerCase()}`} className={`${LINK} tw-text-sm tw-font-semibold`}>
            {t(locale, "streamSepolia.ipfs.setUpProfile")}
          </Link>
          {useChain}
        </div>
      </>
    );
  }
  if (isAuthenticated) return null;
  return (
    <>
      <p className={TEXT}>{t(locale, "streamSepolia.ipfs.signIn")}</p>
      <div className={ROW}>
        <Button type="button" variant="action" size="md" onClick={() => void requestAuth()}>
          {t(locale, "streamSepolia.ipfs.signInButton")}
        </Button>
        {useChain}
      </div>
    </>
  );
}

/**
 * The first step of a run whose art goes to IPFS, before the wallet is asked
 * for anything: upload each file, pin it, read it back and check it. The run
 * itself (`children`) is shown once every file is pinned, and is built from
 * the pinned bytes. Uploading and pinning need a signed-in 6529 profile; a
 * wallet without one is told so and offered the on-chain way instead.
 */
export function ArtOnIpfs({
  draft,
  viewer,
  onUseChain,
  children,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  /** Switches the draft to on-chain storage. */
  readonly onUseChain: () => void;
  /** The run: `pins` holds the pinned art by work, or is null when all art goes on chain. */
  readonly children: (pins: ArtPins | null) => ReactNode;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile, isAuthenticated, fetchingProfile } = useAuth();
  const files = worksForIpfs(draft);
  const total = files.filter((file) => file !== null).length;
  const [stored, setStored] = useState<{ pins: ArtPins; changed: boolean } | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kept = useRef<Kept>({ progress: [], pinned: [] });

  const confirmation = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // The submit control unmounts on success. Respect focus moved elsewhere while waiting.
    if (stored && document.activeElement === document.body) confirmation.current?.focus();
  }, [stored]);

  if (total === 0) return <>{children(null)}</>;
  if (stored) {
    return (
      <>
        <p ref={confirmation} tabIndex={-1} role="status" className="tw-m-0 tw-mb-3 tw-text-sm tw-text-emerald-400">
          {t(locale, "streamSepolia.ipfs.stored")}
          {stored.changed ? ` ${t(locale, "streamSepolia.ipfs.storedChanged")}` : null}
        </p>
        {children(stored.pins)}
      </>
    );
  }

  const store = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setStored(await storeAll(files, kept.current, locale, setStage));
    } catch (error) {
      setProblem(problemText(error, locale));
    } finally {
      setBusy(false);
      setStage(null);
    }
  };

  const useChain = (
    <button type="button" className={QUIET_BUTTON} onClick={onUseChain}>
      {t(locale, "streamSepolia.ipfs.useChain")}
    </button>
  );
  const ready = !fetchingProfile && !!connectedProfile?.handle && isAuthenticated;
  return (
    <section aria-labelledby="stream-ipfs-art">
      <h3 id="stream-ipfs-art" className="tw-m-0 tw-mb-1 tw-text-sm tw-font-semibold tw-text-iron-100">
        {t(locale, "streamSepolia.ipfs.title")}
      </h3>
      {ready ? (
        <>
          <p className={TEXT}>{t(locale, "streamSepolia.ipfs.help")}</p>
          <div className={ROW}>
            <Button type="button" variant="action" size="md" disabled={busy} loading={busy} onClick={() => void store()}>
              {t(locale, problem ? "streamSepolia.retry" : "streamSepolia.ipfs.go")}
            </Button>
            {busy ? null : useChain}
          </div>
          {stage ? (
            <p role="status" aria-live="polite" className="tw-m-0 tw-mt-3 tw-text-sm tw-text-iron-300">
              {stageText(stage, total, locale)}
            </p>
          ) : null}
          {problem ? (
            <p role="alert" className="tw-m-0 tw-mt-3 tw-text-sm tw-text-red">
              {problem}
            </p>
          ) : null}
        </>
      ) : (
        <Blocked viewer={viewer} useChain={useChain} />
      )}
    </section>
  );
}
