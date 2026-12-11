import {
  orOnRevert,
  PRODUCT,
  type GovernedFunction,
  type ModuleSlot,
  type NetworkSetting,
  type NetworkState,
  type RoleState,
  type ScheduledCall,
  type StreamGovernance,
  type StreamProtocol,
} from "@6529-collections/stream-sdk";
import { decodeAbiParameters, getAbiItem, stringToHex, toFunctionSelector, type Address, type Hex } from "viem";

import {
  accessManagerAbi,
  economicsAbi,
  editionAuctionAbi,
  englishAuctionAbi,
  independentEditionAuctionAbi,
  streamAbi,
  streamDirectoryAbi,
  streamEditionsAbi,
} from "./abis";
import { getStreamClient } from "./clientSource";
import { getStreamInstance } from "./instances";
import { scanLogs } from "./reads";
import { isZeroAddress, sameAddress } from "./state";

export type { GovernedFunction, NetworkState } from "@6529-collections/stream-sdk";

/**
 * The network view: how a Stream instance is governed right now, read from the
 * chain, in the SDK's `NetworkState` shape. The governance table it checks
 * against (roles, genesis holders, governed functions with their selectors and
 * waits, settings and module slots) is the SDK instance's. The reads go
 * through the site's shared clients and log cache. Nothing here sends a
 * transaction.
 */

/** A governed function as the SDK instance's governance table states it. */
type GovernanceFunction = StreamGovernance["functions"][number];

/** The contract and function a scheduled call runs, when its target and selector are in the table. */
export function describeScheduledCall(
  functions: readonly Pick<GovernanceFunction, "contract" | "address" | "signature" | "selector">[],
  target: Address,
  data: Hex
): string | null {
  const selector = data.slice(0, 10).toLowerCase();
  const governed = functions.find((entry) => sameAddress(entry.address, target) && entry.selector.toLowerCase() === selector);
  return governed ? `${governed.contract}.${governed.signature}` : null;
}

interface ScheduledEvent {
  readonly operationId: Hex;
  readonly nonce: number;
  readonly schedule: number;
  readonly caller: Address;
  readonly target: Address;
  readonly data: Hex;
}

/**
 * The latest scheduling of each operation that no `OperationExecuted` or
 * `OperationCanceled` with the same ID and nonce has closed. The access manager
 * reuses an operation ID with a higher nonce when a call is scheduled again.
 * Events are given in chain order.
 */
export function openOperations(
  scheduled: readonly ScheduledEvent[],
  closed: readonly { readonly operationId: Hex; readonly nonce: number }[]
): ScheduledEvent[] {
  const latest = new Map<string, ScheduledEvent>();
  for (const event of scheduled) latest.set(event.operationId.toLowerCase(), event);
  const done = new Set(closed.map((event) => `${event.operationId.toLowerCase()}:${event.nonce}`));
  return [...latest.values()].filter((event) => !done.has(`${event.operationId.toLowerCase()}:${event.nonce}`));
}

/** A setting's answer compared with its genesis value; an unreadable setting counts as changed. */
export function compareSetting(now: bigint | null, atGenesis: string): { readonly atGenesis: bigint; readonly changed: boolean } {
  const genesis = BigInt(atGenesis);
  return { atGenesis: genesis, changed: now !== genesis };
}

/** The bytes32 key of a module slot: its name, left-aligned (`bytes32("RENDERER")`). */
export function slotKey(name: string): Hex {
  return stringToHex(name, { size: 32 });
}

const OPERATION_SCHEDULED = getAbiItem({ abi: accessManagerAbi, name: "OperationScheduled" });
const OPERATION_EXECUTED = getAbiItem({ abi: accessManagerAbi, name: "OperationExecuted" });
const OPERATION_CANCELED = getAbiItem({ abi: accessManagerAbi, name: "OperationCanceled" });
const ROLE_GRANTED = getAbiItem({ abi: accessManagerAbi, name: "RoleGranted" });

/** The instance this view's governance table belongs to. */
export const NETWORK_VIEW_INSTANCE = "r12";

type InstanceAddresses = ReturnType<typeof getStreamInstance>["addresses"];

/** Each module slot on the token contracts and the directory, and each contract's module wait. */
function readModules(a: InstanceAddresses, slots: StreamProtocol["slots"]) {
  const client = getStreamClient();
  const holdersOfSlots = [
    { on: "Stream6529", address: a.stream, kind: "token", abi: streamAbi },
    { on: "StreamEditions6529", address: a.streamEditions, kind: "token", abi: streamEditionsAbi },
    { on: "StreamDirectory6529", address: a.streamDirectory, kind: "directory", abi: streamDirectoryAbi },
  ] as const;
  const slotReads = holdersOfSlots.flatMap((holder) =>
    slots.filter((slot) => slot.on === holder.kind).map((slot) => ({ holder, slot, key: slotKey(slot.name) }))
  );
  const modulesPromise = Promise.all(
    slotReads.map(async ({ holder, slot, key }): Promise<ModuleSlot> => {
      // The token contracts and the directory answer the same two functions.
      const on = { address: holder.address, abi: streamDirectoryAbi } as const;
      const [module, pending] = await Promise.all([
        orOnRevert(client.readContract({ ...on, functionName: "moduleOf", args: [key] }), null),
        orOnRevert(client.readContract({ ...on, functionName: "pendingModule", args: [key] }), null),
      ]);
      return {
        on: holder.on,
        address: holder.address,
        slot: slot.name,
        what: slot.what,
        module: module && !isZeroAddress(module) ? module : null,
        pending: pending && !isZeroAddress(pending.module) ? { module: pending.module, readyAt: pending.readyAt } : null,
      };
    })
  );
  const moduleDelaysPromise = Promise.all(
    holdersOfSlots.map(async (holder) => ({
      on: holder.on,
      seconds: await client.readContract({ address: holder.address, abi: holder.abi, functionName: "moduleDelay" }),
    }))
  );

  return { modulesPromise, moduleDelaysPromise };
}

/** Each setting now, next to its value at genesis. */
function readSettings(settings: StreamGovernance["settings"]): Promise<NetworkSetting[]> {
  const client = getStreamClient();
  // Read by raw selector, as the SDK does (some getters are not in the ABIs).
  return Promise.all(
    settings.map(async (setting): Promise<NetworkSetting> => {
      const answer = await orOnRevert(client.call({ to: setting.address, data: toFunctionSelector(setting.getter) }), null);
      const value = answer?.data && answer.data !== "0x" ? decodeAbiParameters([{ type: "uint256" }], answer.data)[0] : null;
      return { contract: setting.contract, address: setting.address, getter: setting.getter, now: value, ...compareSetting(value, setting.atGenesis) };
    })
  );

}

/**
 * A read-only view of how the instance is governed right now: the network
 * account, the modules in force and any waiting to replace them, each role and
 * who holds it, the role each governed function needs, the settings, and the
 * calls scheduled in the access manager with the time each can run.
 *
 * Role holders checked are the network, the genesis holders, the open gate,
 * every account a `RoleGranted` event names, and any `extraAccounts`: the access
 * manager cannot list a role's members, so `hasRole` confirms each one.
 * The SDK's `readNetwork` reads the same view through a client it is given;
 * this one reads through the site's shared Sepolia clients and log cache, and
 * closes a scheduled call by its `OperationExecuted` or `OperationCanceled`
 * event before asking the manager for its schedule.
 */
export async function readNetwork(
  options: { readonly extraAccounts?: readonly { readonly account: Address; readonly label: string }[] } = {}
): Promise<NetworkState> {
  const instance = getStreamInstance();
  if (instance.name !== NETWORK_VIEW_INSTANCE) {
    throw new Error(`The network view reads ${NETWORK_VIEW_INSTANCE}, not ${instance.name}.`);
  }
  const a = instance.addresses;
  const accessManager = a.accessManager;
  const client = getStreamClient();
  const manager = { address: accessManager, abi: accessManagerAbi } as const;
  const now = (await client.getBlock({ blockTag: "latest" })).timestamp;
  const { network: networkAtGenesis, governance, protocol } = instance.sdk;
  const functionsTable = governance.functions;

  const { modulesPromise, moduleDelaysPromise } = readModules(a, protocol.slots);

  // --- events of the access manager: scheduled calls and later role grants (one cached scan)
  const [scheduledLogs, executedLogs, canceledLogs, grantedLogs] = await Promise.all([
    scanLogs({ address: accessManager, event: OPERATION_SCHEDULED }),
    scanLogs({ address: accessManager, event: OPERATION_EXECUTED }),
    scanLogs({ address: accessManager, event: OPERATION_CANCELED }),
    scanLogs({ address: accessManager, event: ROLE_GRANTED }),
  ]);

  // --- roles
  const candidates = [
    { account: networkAtGenesis, label: "The network" },
    ...governance.holdersAtGenesis.map((holder) => ({ account: holder.account, label: holder.label })),
    ...(a.openGate ? [{ account: a.openGate, label: "The test-only open gate" }] : []),
    ...(options.extraAccounts ?? []),
    ...grantedLogs.map((log) => ({ account: log.args.account, label: "" })),
  ].filter((candidate, index, all) => all.findIndex((other) => sameAddress(other.account, candidate.account)) === index);
  const rolesPromise = Promise.all(
    governance.roles.map(async (role): Promise<RoleState> => {
      const id = BigInt(role.id);
      const checked = await Promise.all(
        candidates.map(async (candidate) => {
          const [isMember, executionDelay] = await client.readContract({ ...manager, functionName: "hasRole", args: [id, candidate.account] });
          return { ...candidate, isMember, executionDelay };
        })
      );
      return { id, name: role.name, executionDelay: role.executionDelay, holders: checked.filter((holder) => holder.isMember) };
    })
  );

  // --- governed functions
  const roleIds = new Map(governance.roles.map((role) => [role.name, BigInt(role.id)]));
  const functionsPromise = Promise.all(
    functionsTable.map(async (governed): Promise<GovernedFunction> => {
      // The manager's own functions are guarded inside it, not through a target role.
      const roleIdNow = sameAddress(governed.address, accessManager)
        ? (roleIds.get(governed.role) ?? 0n)
        : await client.readContract({ ...manager, functionName: "getTargetFunctionRole", args: [governed.address, governed.selector as Hex] });
      return {
        contract: governed.contract,
        address: governed.address,
        signature: governed.signature,
        role: governed.role,
        delay: governed.delay,
        roleIdNow,
        unchanged: roleIdNow === roleIds.get(governed.role),
        note: governed.note ?? null,
      };
    })
  );

  const settingsPromise = readSettings(governance.settings);

  // --- scheduled calls: every OperationScheduled not closed, confirmed by its schedule
  const open = openOperations(
    scheduledLogs.map((log) => ({ ...log.args })),
    [...executedLogs, ...canceledLogs].map((log) => ({ operationId: log.args.operationId, nonce: log.args.nonce }))
  );
  const scheduledPromise = Promise.all(
    open.map(async (operation): Promise<ScheduledCall | null> => {
      const executableAt = await client.readContract({ ...manager, functionName: "getSchedule", args: [operation.operationId] });
      // Zero: executed, canceled or expired.
      if (executableAt === 0) return null;
      return {
        operationId: operation.operationId,
        caller: operation.caller,
        target: operation.target,
        what: describeScheduledCall(functionsTable, operation.target, operation.data),
        data: operation.data,
        executableAt,
        ready: BigInt(executableAt) <= now,
      };
    })
  ).then((calls) => calls.filter((call): call is ScheduledCall => call !== null).sort((x, y) => x.executableAt - y.executableAt));

  // --- network and pending network, auction pauses, minter permissions, the museum
  const restPromise = Promise.all([
    client.readContract({ ...manager, functionName: "network" }),
    client.readContract({ ...manager, functionName: "pendingNetwork" }),
    client.readContract({ address: a.englishAuction, abi: englishAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.editionAuction, abi: editionAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.independentEditionAuction, abi: independentEditionAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.stream, abi: streamAbi, functionName: "isMinter", args: [a.englishAuction] }),
    client.readContract({ address: a.streamEditions, abi: streamEditionsAbi, functionName: "isMinter", args: [a.editionAuction] }),
    client.readContract({ address: a.economics, abi: economicsAbi, functionName: "museum" }),
  ] as const);
  const products = [
    ["stream", PRODUCT.STREAM],
    ["editions", PRODUCT.EDITIONS],
    ["independent", PRODUCT.INDEPENDENT],
  ] as const;
  const economicsPromise = Promise.all(
    products.map(async ([product, id]) => {
      const terms = await client.readContract({ address: a.economics, abi: economicsAbi, functionName: "economics", args: [id] });
      return { product, feeRecipient: terms.feeRecipient, feeShare: terms.feeShare, royaltyRate: terms.royaltyRate };
    })
  );

  const [modules, moduleDelays, roles, functions, settings, scheduled, rest, economics] = await Promise.all([
    modulesPromise,
    moduleDelaysPromise,
    rolesPromise,
    functionsPromise,
    settingsPromise,
    scheduledPromise,
    restPromise,
    economicsPromise,
  ]);
  const [network, pendingNetwork, englishPaused, editionPaused, independentPaused, auctionMints, editionMints, museum] = rest;
  return {
    network,
    pendingNetwork: isZeroAddress(pendingNetwork) ? null : pendingNetwork,
    networkUnchanged: sameAddress(network, networkAtGenesis),
    accessManager,
    modules,
    moduleDelays,
    roles,
    functions,
    settings,
    scheduled,
    paused: { englishAuction: englishPaused, editionAuction: editionPaused, independentEditionAuction: independentPaused },
    minters: { englishAuctionOnStream: auctionMints, editionAuctionOnEditions: editionMints },
    economics,
    museum,
    readAt: now,
  };
}
