"use client";

import { useCallback, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { WagmiContext, type Config } from "wagmi";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  useChainWavesActive,
  useWaveMovedToChain,
} from "@/hooks/useWavesMovePhase";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ChainGroupReceipt } from "@/lib/chain-waves/groupWriters";
import type { WaveDocumentEdit } from "@/lib/chain-waves/waveDocument";
import type {
  ChainWaveGroupRole,
  ChainWaveSettingsReceipt,
  WaveOn6529io,
  writeChainWaveGroup,
  writeChainWaveSettings,
} from "@/lib/chain-waves/waveSettings";

/** The settings writers a guarded write calls. */
interface WaveSettingsWriters {
  readonly writeChainWaveSettings: typeof writeChainWaveSettings;
  readonly writeChainWaveGroup: typeof writeChainWaveGroup;
}

const MANAGER_KEY = "chain-wave-manager";
const MANAGER_STALE_MS = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The waves with a settings write on its way in this page, whichever row
 * sent it: a second write would sign against the same wave version, and
 * the chain would refuse it in a block and still take the fee.
 */
const writesInFlight = new Set<string>();
/**
 * How long a write that was sent but not yet in a block keeps its wave:
 * it may still land, and a second write would sign against the same
 * version.
 */
const PENDING_HOLD_MS = 5 * 60_000;

/** What 6529.io says of the wave, for the writer to check the chain against. */
function waveOn6529io(wave: ApiWave): WaveOn6529io {
  return {
    legacyId: UUID.test(wave.id) ? wave.id : null,
    readGroup: wave.visibility.scope.group?.id ?? null,
    postGroup: wave.chat.enabled
      ? (wave.chat.scope.group?.id ?? null)
      : undefined,
    adminGroup: wave.wave.admin_group.group?.id ?? null,
  };
}

interface WaveChainSettings {
  /**
   * The wave moved to the 6529 Network and this build sends its settings
   * there: the editors follow the chain's rule, not 6529.io's.
   */
  readonly onChain: boolean;
  /**
   * The connected wallet's identity may sign the wave's settings: its
   * controller or a member of its admin group (this site doesn't read
   * admin roles). False while it is read.
   */
  readonly canSign: boolean;
  /**
   * The chain's answer: "loading" while it is read, "unknown" when the
   * gateway can't say, "none" outside a moved wave or with no wallet.
   */
  readonly manager: "loading" | "yes" | "no" | "unknown" | "none";
  /**
   * The connected wallet's identity is the wave's controller, the only one
   * who may change its admin group. False while it is read.
   */
  readonly controller: boolean;
  /** The connected wallet the writes sign with, or null for none. */
  readonly signer: string | null;
  /** Saves document fields on the 6529 Network with the connected wallet. */
  readonly save: (edit: WaveDocumentEdit) => Promise<ChainWaveSettingsReceipt>;
  /**
   * Sets which group the wave uses for `roles` on the 6529 Network:
   * 6529.io's id of the group or its chain id, or null for none.
   */
  readonly saveGroup: (
    roles: readonly ChainWaveGroupRole[],
    groupId: string | null
  ) => Promise<ChainWaveSettingsReceipt>;
  /**
   * Makes a group on the 6529 Network from 6529.io's group form, for the
   * wave's change that follows. Refused in 6529 Desktop before anything is
   * read or signed: the wave's change can't follow there (`saveGroup`), so
   * the group would be made, its fee paid, and never used.
   */
  readonly createGroup: (payload: ApiCreateGroup) => Promise<ChainGroupReceipt>;
  /**
   * Changes a group on the 6529 Network in place (GROUP_REPLACE): every wave
   * that uses it follows. `groupId` is 6529.io's id of the group or its
   * chain id. Null when the group already is that form: nothing was stored
   * or signed.
   */
  readonly replaceGroup: (
    groupId: string,
    payload: ApiCreateGroup
  ) => Promise<ChainGroupReceipt | null>;
}

/**
 * Logs and tests only: the page words it as `refusal.inDesktop`, the
 * wave's groups change that a new group is made for.
 */
const NEW_GROUP_IN_DESKTOP =
  "6529 Desktop can't change a wave's groups on the 6529 Network yet, so no group was made and nothing was signed. Open this wave on 6529.io in your web browser to change them.";

/**
 * Whether `config` signs through 6529 Desktop's wallet forwarding, which
 * signs only what its page lists. Read from the signing config when a write
 * runs, so the wave header pays no wallet hook for it.
 */
async function inDesktopWallet(config: Config): Promise<boolean> {
  const [{ getAccount }, { DESKTOP_BROWSER_WALLET_CONNECTOR_ID }] =
    await Promise.all([
      import("wagmi/actions"),
      import("@/wagmiConfig/desktopBrowserWalletConnector"),
    ]);
  return (
    getAccount(config).connector?.id === DESKTOP_BROWSER_WALLET_CONNECTOR_ID
  );
}

/**
 * A moved wave's settings on the 6529 Network: whether the connected wallet
 * may change them under the chain's rule, and the write that does. The
 * chain code loads only when a moved wave's settings are shown. `ask`
 * false reads nothing (the answer is "none"): the wave header, shown on
 * every wave, asks only for someone 6529.io lists as the wave's admin, so
 * every wave view doesn't cost the gateway four reads.
 */
export function useWaveChainSettings(
  wave: ApiWave,
  { ask = true }: { readonly ask?: boolean } = {}
): WaveChainSettings {
  const chainActive = useChainWavesActive();
  const moved = useWaveMovedToChain(wave);
  const onChain = chainActive && moved;
  const viewer = useChainViewer();
  const config = useContext(WagmiContext);
  const queryClient = useQueryClient();
  const enabled = ask && onChain && viewer !== null;
  const { data, isPending, isError } = useQuery({
    queryKey: [MANAGER_KEY, wave.id, viewer],
    queryFn: async ({ signal }) => {
      const { chainWaveManager } =
        await import("@/lib/chain-waves/waveSettings");
      return chainWaveManager(wave.id, viewer as Hex, signal);
    },
    enabled,
    staleTime: MANAGER_STALE_MS,
    retry: 1,
  });
  let manager: WaveChainSettings["manager"] = "none";
  if (enabled) {
    if (isPending) {
      manager = "loading";
    } else if (isError) {
      manager = "unknown";
    } else if (data === null) {
      // A wallet with no identity on the 6529 Network signs nothing there.
      manager = "no";
    } else if (data.manager === null) {
      manager = "unknown";
    } else {
      manager = data.manager ? "yes" : "no";
    }
  }

  /**
   * Runs one settings write with the connected wallet, one per wave at a
   * time: a second would sign against the same wave version.
   */
  const guarded = useCallback(
    async (
      write: (
        settings: WaveSettingsWriters,
        signing: { readonly config: Config; readonly wallet: Hex }
      ) => Promise<ChainWaveSettingsReceipt>
    ): Promise<ChainWaveSettingsReceipt> => {
      const { WaveSettingsRefusal } =
        await import("@/lib/chain-waves/settingsRefusal");
      if (!config || viewer === null) {
        throw new WaveSettingsRefusal(
          "connectWallet",
          "Connect your wallet to change this wave's settings on the 6529 Network."
        );
      }
      if (writesInFlight.has(wave.id)) {
        throw new WaveSettingsRefusal(
          "inFlight",
          "Another change to this wave's settings is on its way. Wait for it to finish, then try again."
        );
      }
      writesInFlight.add(wave.id);
      let pending = false;
      try {
        return await write(await import("@/lib/chain-waves/waveSettings"), {
          config,
          wallet: viewer as Hex,
        });
      } catch (error) {
        pending =
          error instanceof Error && error.name === "ChainEntryPendingError";
        throw error;
      } finally {
        if (pending) {
          setTimeout(() => writesInFlight.delete(wave.id), PENDING_HOLD_MS);
        } else {
          writesInFlight.delete(wave.id);
        }
        await queryClient.invalidateQueries({
          queryKey: [MANAGER_KEY, wave.id],
        });
      }
    },
    [config, queryClient, viewer, wave.id]
  );

  const save = useCallback(
    (edit: WaveDocumentEdit) =>
      guarded(({ writeChainWaveSettings }, signing) =>
        writeChainWaveSettings(signing.config, signing.wallet, {
          waveId: wave.id,
          edit,
          on6529io: waveOn6529io(wave),
        })
      ),
    [guarded, wave]
  );

  const saveGroup = useCallback(
    (roles: readonly ChainWaveGroupRole[], groupId: string | null) =>
      guarded(async ({ writeChainWaveGroup }, signing) =>
        writeChainWaveGroup(signing.config, signing.wallet, {
          waveId: wave.id,
          roles,
          groupId,
          on6529io: waveOn6529io(wave),
          inDesktop: await inDesktopWallet(signing.config),
        })
      ),
    [guarded, wave]
  );

  const signingWallet = useCallback(async (): Promise<{
    readonly config: Config;
    readonly wallet: Hex;
  }> => {
    const { WaveSettingsRefusal } =
      await import("@/lib/chain-waves/settingsRefusal");
    if (!config || viewer === null) {
      throw new WaveSettingsRefusal(
        "connectWallet",
        "Connect your wallet to change this wave's settings on the 6529 Network."
      );
    }
    return { config, wallet: viewer as Hex };
  }, [config, viewer]);

  const createGroup = useCallback(
    async (payload: ApiCreateGroup): Promise<ChainGroupReceipt> => {
      const signing = await signingWallet();
      if (await inDesktopWallet(signing.config)) {
        const { WaveSettingsRefusal } =
          await import("@/lib/chain-waves/settingsRefusal");
        throw new WaveSettingsRefusal("inDesktop", NEW_GROUP_IN_DESKTOP);
      }
      const { writeChainGroupCreate } =
        await import("@/lib/chain-waves/groupWriters");
      return writeChainGroupCreate(signing.config, signing.wallet, {
        payload,
      });
    },
    [signingWallet]
  );

  const replaceGroup = useCallback(
    async (
      groupId: string,
      payload: ApiCreateGroup
    ): Promise<ChainGroupReceipt | null> => {
      const signing = await signingWallet();
      const { isGroupUnchanged, writeChainGroupReplace } =
        await import("@/lib/chain-waves/groupWriters");
      try {
        return await writeChainGroupReplace(signing.config, signing.wallet, {
          payload,
          groupId,
        });
      } catch (error) {
        if (isGroupUnchanged(error)) {
          return null;
        }
        throw error;
      }
    },
    [signingWallet]
  );

  return {
    onChain,
    canSign: manager === "yes",
    manager,
    controller: enabled && data?.controller === true,
    signer: viewer,
    save,
    saveGroup,
    createGroup,
    replaceGroup,
  };
}
