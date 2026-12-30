"use client";

import "@/i18n/namespaces/chain-identity";
import { useContext, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import type { CreateDropConfig } from "@/entities/IDrop";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getCreateWaveDisplayMetadataRequests } from "@/helpers/waves/wave-metadata.helpers";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { assertGatewayReady } from "@/lib/chain-waves/signing";
import {
  assertPlainDescription,
  checkedWaveName,
} from "@/lib/chain-waves/waveCreateDocument";
import {
  desktopWaveUnavailable,
  createChainWave,
  waveListed,
  LastWaveMadeError,
  WavePendingError,
} from "@/lib/chain-waves/waveCreateWriters";
import { commonApiFetch } from "@/services/api/common-api";
import { getUploadFailureMessage } from "@/services/uploads/MediaUploadRefusedError";
import type { CreateWaveConfig } from "@/types/waves.types";
import { getCreateWaveDropRequest } from "../services/createWaveDropRequest";
import { multiPartUpload } from "../services/multiPartUpload";

/** Where a new wave on the 6529 Network stands while the form waits. */
type ChainWaveCreateStage =
  | "preparing"
  | "uploading"
  | "wallet"
  | "sending"
  | "in_block"
  | "opening";

/** How often, and for how long, the page asks 6529.io for the new wave. */
const OPEN_POLL_MS = 5_000;
const OPEN_WAIT_MS = 300_000;

const STAGE_KEY = {
  preparing: "chainIdentity.waves.create.stage.preparing",
  uploading: "chainIdentity.waves.create.stage.uploading",
  wallet: "chainIdentity.waves.create.stage.wallet",
  sending: "chainIdentity.waves.create.stage.sending",
  in_block: "chainIdentity.waves.create.stage.inBlock",
  opening: "chainIdentity.waves.create.stage.opening",
} as const;

const formStage = (stage: ChainEntryStage): ChainWaveCreateStage =>
  stage === "waiting" ? "sending" : stage;

/** How a stage reads on the form while the wave is made. */
export function chainWaveCreateStageWords(
  locale: SupportedLocale,
  stage: ChainWaveCreateStage
): string {
  return t(locale, STAGE_KEY[stage]);
}

/** What the form hears once the wave is made, or why it wasn't. */
type ChainWaveCreateResult =
  | {
      readonly kind: "made";
      /** The new wave's id, which is also its id on 6529.io. */
      readonly waveId: string;
      /** 6529.io lists the wave, so the page can open it. */
      readonly opened: boolean;
    }
  | {
      /** Sent, and may still land: no second one. */
      readonly kind: "pending";
      readonly message: string;
      /** The wave's transaction, when the page has it. */
      readonly txId: string | null;
    }
  | {
      /** This wallet's last new wave has landed; nothing was signed now. */
      readonly kind: "lastMade";
      readonly waveId: string;
      readonly message: string;
    }
  | {
      readonly kind: "failed";
      /** Null when the wallet declined: nothing is said. */
      readonly message: string | null;
    };

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const rejected = (message: string): ChainOperationError =>
  new ChainOperationError("rejected", message);

/** How long the one ask after a landed wave may take. */
const LISTED_ASK_MS = 5_000;

/** Whether 6529.io lists the wave now: one ask, no poll. */
const isListed = (waveId: string, signal?: AbortSignal): Promise<boolean> =>
  commonApiFetch<ApiWave>({
    endpoint: `waves/${encodeURIComponent(waveId)}`,
    signal,
  }).then(
    () => {
      waveListed(waveId);
      return true;
    },
    // Not copied yet, a blip, or no answer in time.
    () => false
  );

/** What the form hears when no wave was made this time, and why. */
async function unmadeResult(
  locale: SupportedLocale,
  caught: unknown
): Promise<ChainWaveCreateResult> {
  if (caught instanceof LastWaveMadeError) {
    // A block holds it, but 6529.io copies it later. A person who finds no
    // wave there and presses Create again pays for a second one.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LISTED_ASK_MS);
    const listed = await isListed(caught.waveId, controller.signal).finally(
      () => clearTimeout(timer)
    );
    return {
      kind: "lastMade",
      waveId: caught.waveId,
      message: listed
        ? caught.message
        : t(locale, "chainIdentity.waves.create.lastMadeNotCopied"),
    };
  }
  if (caught instanceof ChainOperationError && caught.reason === "timeout") {
    return {
      kind: "pending",
      message: caught.message,
      txId: caught instanceof WavePendingError ? caught.txId : null,
    };
  }
  return {
    kind: "failed",
    message: chainWavesErrorMessage(locale, caught, "waveCreate"),
  };
}

/**
 * The Create Wave form's path once new waves are made on the 6529 Network.
 * It checks the type, name and description, holds while the gateway
 * catches up, and reads the parent of a subwave. The writer then checks
 * what the chain would refuse, and only then are the picture and media
 * uploaded and WAVE_CREATE signed with the connected wallet. Once a block
 * holds it, it asks 6529.io for the wave every 5 seconds for up to 5
 * minutes, until 6529.io has copied it.
 */
export function useChainWaveCreate() {
  const locale = useBrowserLocale();
  const wagmiConfig = useContext(WagmiContext);
  const signer = useChainSigner();
  const inDesktop = useIsDesktopBrowserWallet();
  const [waveReceipt, setWaveReceipt] = useState<Hex | null>(null);
  const [stage, setFormStage] = useState<ChainWaveCreateStage | null>(null);
  const mounted = useRef(true);
  const listing = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      listing.current?.abort();
    };
  }, []);
  const setStage = (next: ChainWaveCreateStage | null): void => {
    if (mounted.current) {
      setFormStage(next);
    }
  };

  /** Asks 6529.io for the wave until it lists it, or the wait ends. */
  const waitForWave = async (waveId: string): Promise<boolean> => {
    const controller = new AbortController();
    listing.current = controller;
    const active = (): boolean => mounted.current && !controller.signal.aborted;
    const deadline = Date.now() + OPEN_WAIT_MS;
    const timer = setTimeout(() => controller.abort(), OPEN_WAIT_MS);
    try {
      while (active()) {
        if (await isListed(waveId, controller.signal)) {
          return active();
        }
        if (!active()) {
          break;
        }
        setStage("opening");
        await wait(Math.min(OPEN_POLL_MS, deadline - Date.now()));
      }
      return false;
    } finally {
      clearTimeout(timer);
      listing.current = null;
    }
  };

  const create = async ({
    config,
    drop,
    parentWaveId,
  }: {
    readonly config: CreateWaveConfig;
    readonly drop: CreateDropConfig;
    readonly parentWaveId: string | null;
  }): Promise<ChainWaveCreateResult> => {
    setStage("preparing");
    try {
      if (wagmiConfig === undefined) {
        throw new ChainOperationError(
          "rejected",
          t(locale, "chainIdentity.waves.create.noWallet")
        );
      }
      if (desktopWaveUnavailable(inDesktop)) {
        throw rejected(t(locale, "chainIdentity.waves.create.inDesktop"));
      }
      const wallet = signer(wagmiConfig);
      // A restored older draft can carry another type.
      if (config.overview.type !== ApiWaveType.Chat) {
        throw rejected(t(locale, "chainIdentity.waves.create.chatOnly"));
      }
      checkedWaveName(config.overview.name);
      assertPlainDescription(drop);
      // The writer holds again before its own reads.
      await assertGatewayReady();
      const parent =
        parentWaveId === null
          ? null
          : await commonApiFetch<ApiWave>({
              endpoint: `waves/${encodeURIComponent(parentWaveId)}`,
            }).catch(() => {
              throw rejected(
                t(locale, "chainIdentity.waves.create.parentUnreadable")
              );
            });
      const hasFiles =
        Boolean(config.overview.image) ||
        drop.parts.some((part) => part.media.length > 0);
      // Called by the writer once every check has passed, and only once.
      const content = async () => {
        if (hasFiles) {
          setStage("uploading");
        }
        try {
          // The wave's opening drop is chat; only decision entries keep
          // originals.
          const description = await getCreateWaveDropRequest(
            drop,
            ApiMediaUploadPurpose.Chat
          );
          const picture = config.overview.image
            ? await multiPartUpload({
                file: config.overview.image,
                path: "wave",
              })
            : null;
          return { picture: picture?.url ?? null, description };
        } catch (error) {
          // 6529.io's own upload failures, in its own words, never as a
          // 6529 Network problem.
          throw rejected(
            getUploadFailureMessage(
              error,
              t(locale, "drop.upload.uploadFailed")
            )
          );
        } finally {
          setStage("preparing");
        }
      };
      const metadata = Object.fromEntries(
        getCreateWaveDisplayMetadataRequests({
          display: config.display,
          waveType: config.overview.type,
          ongoingRanking: config.dates.ongoingRanking ?? false,
        }).map((request) => [request.data_key, request.data_value])
      );
      const receipt = await createChainWave(wagmiConfig, wallet, {
        name: config.overview.name,
        content,
        chatEnabled: config.chat.enabled,
        linksDisabled: false,
        adminDropDeletionEnabled: config.drops.adminCanDeleteDrops,
        metadata: Object.keys(metadata).length > 0 ? metadata : null,
        parentWaveId,
        parentIsSubwave: Boolean(parent?.parent_wave),
        groups: {
          read: config.groups.canView,
          post: config.groups.canChat,
          admin: config.groups.admin,
        },
        inDesktop,
        onStage: (next) => setStage(formStage(next)),
      });
      if (mounted.current) setWaveReceipt(receipt.waveId);
      setStage("in_block");
      const opened = await waitForWave(receipt.waveId);
      return { kind: "made", waveId: receipt.waveId, opened };
    } catch (caught) {
      return await unmadeResult(locale, caught);
    } finally {
      if (mounted.current) setWaveReceipt(null);
      setStage(null);
    }
  };

  return { create, stage, waveReceipt };
}
