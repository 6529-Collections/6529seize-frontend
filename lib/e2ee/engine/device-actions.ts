import type { EngineContext } from "./context";
import { submitRevocation } from "./enroll";
import { E2eeError } from "./errors";
import { renameEngineDevice } from "./rename";
import { pqMayRevoke } from "./pq-pins";
import {
  approveDevice,
  findApprovalTarget,
  ignoreUntrustedDevice,
} from "./trust";

/** What the device methods need from the engine. */
interface DeviceActionHooks {
  readonly requireReady: () => void;
  /** GET /e2ee/me and the background pass after it. */
  readonly refreshMe: () => Promise<void>;
  /** Drops this device's state after its own revocation. */
  readonly wipe: () => Promise<void>;
  /** The post-quantum rule for "Add device" (pq-actions.ts `trustGate`). */
  readonly trustGate: (target: {
    readonly profileId: string;
    readonly deviceKey: string;
  }) => Promise<"trusted" | "legacy">;
  readonly addOtherDevices: (g: string) => Promise<void>;
  readonly maintain: (g: string) => Promise<void>;
  /** The chats a revoked device of this profile was in (not scheduled). */
  readonly onRevoked: (deviceKey: string) => string[];
}

/** The engine's "Add device", "Ignore" and "Revoke" on a device. */
export class DeviceActions {
  constructor(
    private readonly ctx: EngineContext,
    private readonly hooks: DeviceActionHooks
  ) {}

  async renameThisDevice(label: string): Promise<void> {
    const device = this.ctx.device;
    if (!device) throw new E2eeError("E2EE_NOT_READY");
    await this.renameDevice(device.deviceKey, label);
  }

  async renameDevice(deviceKey: string, label: string): Promise<void> {
    await renameEngineDevice(this.ctx, deviceKey, label);
    // The list (and every other open device of the profile, on its next
    // sync) shows the new name.
    await this.hooks.refreshMe();
  }

  /**
   * "Add device": trusts the wallet for its owner and approves the device,
   * clears its notice from every chat, then adds it to each active chat the
   * owner is in (the only chats that listed it).
   */
  async trust(deviceKey: string): Promise<void> {
    this.hooks.requireReady();
    const target = findApprovalTarget(this.ctx, deviceKey.toLowerCase());
    if (!target) {
      return;
    }
    // D258(b): post-quantum approval is never overridden (pq-actions.ts).
    const gate = await this.hooks.trustGate(target);
    if (gate === "legacy") {
      await this.ctx.queue.run(() => approveDevice(this.ctx, target));
    }
    this.ctx.store.dropUntrusted(target.deviceKey);
    const chats = [...this.ctx.store.groups].filter(
      ([, runtime]) =>
        runtime.record.status === "active" &&
        runtime.record.members.some(
          (leaf) => leaf.profileId === target.profileId
        )
    );
    for (const [g] of chats) {
      await this.hooks.addOtherDevices(g);
    }
  }

  /** "Ignore": the device stays out and its notice goes away. */
  async ignore(deviceKey: string): Promise<void> {
    this.hooks.requireReady();
    const target = this.ctx.store.findUntrusted(deviceKey.toLowerCase());
    if (!target) {
      return;
    }
    await this.ctx.queue.run(() =>
      ignoreUntrustedDevice(this.ctx, target.deviceKey)
    );
    this.ctx.store.dropUntrusted(target.deviceKey);
  }

  async revoke(deviceKey: string): Promise<void> {
    this.hooks.requireReady();
    const target = deviceKey.toLowerCase();
    // D258(b) v1.2: an unapproved device never revokes an approved one.
    if (!pqMayRevoke(this.ctx, target)) {
      throw new E2eeError("E2EE_NOT_ALLOWED");
    }
    // Decided before the request: this device's own E2EE_DEVICE_REVOKED hint
    // can arrive first and start a wipe that clears ctx.device.
    const isThisDevice = target === this.ctx.device?.deviceKey;
    await submitRevocation(this.ctx, target);
    if (isThisDevice) {
      // Queued behind a wipe the hint started, so this resolves wiped.
      await this.hooks.wipe();
      return;
    }
    await this.hooks.refreshMe();
    for (const g of this.hooks.onRevoked(target)) {
      await this.hooks.maintain(g);
    }
  }
}
