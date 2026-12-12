import { decideFirst } from "./pq-first";
import type {
  E2eePqFirstDecision,
  E2eePqEnrolResult,
  E2eePqProgress,
  E2eePqState,
} from "../types";
import type { EngineContext } from "./context";
import { E2eeError } from "./errors";
import {
  acceptPqKey,
  approveOwnDevice,
  approveThisDeviceWithRecoveryCode,
  enrolPq,
  finishPqSigning,
  ignorePqKey,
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
    readonly expectedBackupId: string;
    readonly keepDeviceKeys: readonly string[];
    readonly confirmedDeviceKeys?: readonly string[] | undefined;
    readonly onProgress?: ((progress: E2eePqProgress) => void) | undefined;
    readonly signal?: AbortSignal | undefined;
  }): Promise<E2eePqEnrolResult> {
    this.hooks.requireReady();
    return enrolPq(this.ctx, input, {
      refreshMe: () => this.hooks.refreshMe(),
    });
  }

  async refreshFirst(): Promise<void> {
    this.hooks.requireReady();
    await this.hooks.refreshMe();
  }

  async decideFirst(input: E2eePqFirstDecision): Promise<void> {
    this.hooks.requireReady();
    await decideFirst(this.ctx, input, () => this.hooks.refreshMe());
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
   * Accepts the person's key the user saw, then adds their devices approved
   * under it to each active chat they are in.
   */
  async acceptKey(profileId: string, enrolmentId: string): Promise<void> {
    this.hooks.requireReady();
    await acceptPqKey(this.ctx, profileId, enrolmentId);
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

  async ignoreKey(profileId: string, enrolmentId: string): Promise<void> {
    this.hooks.requireReady();
    await this.ctx.queue.run(() =>
      ignorePqKey(this.ctx, profileId, enrolmentId)
    );
  }

  /** The signing that waited for the user (`signingWaits`), now. */
  async finishSigning(): Promise<void> {
    this.hooks.requireReady();
    await finishPqSigning(this.ctx);
    await this.afterOwnApproval();
  }

  /**
   * "Add device" under post-quantum approval, which it never overrides:
   * "trusted" when the device is approved already, "legacy" when today's
   * rules decide (the caller approves the wallet). A device only its owner
   * can approve, one past the cutoff, and one whose owner's new key waits
   * for an accept (which names the key the user saw, `acceptKey`) throw
   * E2EE_NOT_ALLOWED.
   */
  async trustGate(target: {
    readonly profileId: string;
    readonly deviceKey: string;
  }): Promise<"trusted" | "legacy"> {
    const trust = await this.ctx.queue.run(async () =>
      pqDeviceTrust(
        this.ctx,
        target.profileId,
        await pqVerdict(this.ctx, target.profileId, target.deviceKey)
      )
    );
    if (trust === null) {
      return "legacy";
    }
    if (trust !== "trusted") {
      throw new E2eeError("E2EE_NOT_ALLOWED");
    }
    return "trusted";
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
