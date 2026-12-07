import type { E2eePqProgress, E2eePqState } from "../types";
import type { EngineContext } from "./context";
import { E2eeError } from "./errors";
import {
  acceptPqKey,
  approveOwnDevice,
  approveThisDeviceWithRecoveryCode,
  enrolPq,
  pqStateOf,
} from "./pq";
import { pqVerdict } from "./pq-pins";
import { pqDeviceTrust } from "./trust";

/** What the post-quantum methods need from the engine. */
interface PqActionHooks {
  readonly requireReady: () => void;
  /** GET /e2ee/me and the background pass after it. */
  readonly refreshMe: () => Promise<void>;
  readonly revokeDevice: (deviceKey: string) => Promise<void>;
  readonly maintain: (g: string) => Promise<void>;
  readonly addOtherDevices: (g: string) => Promise<void>;
  /** Runs a tracked background task whose failure only sets the error. */
  readonly background: (task: () => Promise<void>) => void;
}

/**
 * The engine's post-quantum device approval methods (D258(b), engine/pq.ts):
 * each flow, then the chat maintenance that adds the devices approved now.
 */
export class PqActions {
  constructor(
    private readonly ctx: EngineContext,
    private readonly hooks: PqActionHooks
  ) {}

  state = (): E2eePqState => pqStateOf(this.ctx);

  async enrol(input: {
    readonly recoverySecret: Uint8Array;
    readonly keepDeviceKeys: readonly string[];
    readonly onProgress?: ((progress: E2eePqProgress) => void) | undefined;
  }): Promise<string> {
    this.hooks.requireReady();
    const id = await enrolPq(this.ctx, input, {
      revokeDevice: (deviceKey) => this.hooks.revokeDevice(deviceKey),
      refreshMe: () => this.hooks.refreshMe(),
    });
    await this.afterOwnApproval();
    return id;
  }

  async approveOwnDevice(code: string): Promise<string> {
    this.hooks.requireReady();
    const deviceKey = await approveOwnDevice(this.ctx, code);
    await this.afterOwnApproval();
    return deviceKey;
  }

  async approveThisDevice(recoverySecret: Uint8Array): Promise<void> {
    this.hooks.requireReady();
    await approveThisDeviceWithRecoveryCode(this.ctx, recoverySecret);
    await this.afterOwnApproval();
  }

  /**
   * Accepts the person's current key, then adds their devices approved
   * under it to each active chat they are in.
   */
  async acceptKey(profileId: string): Promise<void> {
    this.hooks.requireReady();
    await acceptPqKey(this.ctx, profileId);
    if (profileId === this.ctx.profileId) {
      await this.afterOwnApproval();
      return;
    }
    for (const [g, runtime] of [...this.ctx.store.groups]) {
      if (
        runtime.record.status === "active" &&
        runtime.record.members.some((leaf) => leaf.profileId === profileId)
      ) {
        await this.hooks.addOtherDevices(g);
      }
    }
  }

  /**
   * "Add device" under post-quantum approval, which it never overrides:
   * "accepted" when the device waited for a new key (now accepted),
   * "trusted" when it is approved already, "legacy" when today's rules
   * decide (the caller approves the wallet). A device only its owner can
   * approve, or one past the cutoff, throws E2EE_NOT_ALLOWED.
   */
  async trustGate(target: {
    readonly profileId: string;
    readonly deviceKey: string;
  }): Promise<"accepted" | "trusted" | "legacy"> {
    const trust = await this.ctx.queue.run(async () =>
      pqDeviceTrust(
        this.ctx,
        target.profileId,
        await pqVerdict(this.ctx, target.profileId, target.deviceKey)
      )
    );
    if (trust === "pq-new-key") {
      await this.acceptKey(target.profileId);
      return "accepted";
    }
    if (trust === "pq-unapproved" || trust === "pq-not-enrolled") {
      throw new E2eeError("E2EE_NOT_ALLOWED");
    }
    return trust === null ? "legacy" : "trusted";
  }

  /**
   * An approval of this profile's devices changed: the list is read again
   * and every active chat is maintained, which adds the devices approved now.
   */
  private async afterOwnApproval(): Promise<void> {
    await this.hooks.refreshMe().catch(() => undefined);
    for (const [g, runtime] of [...this.ctx.store.groups]) {
      if (runtime.record.status === "active") {
        this.hooks.background(() => this.hooks.maintain(g));
      }
    }
  }
}
