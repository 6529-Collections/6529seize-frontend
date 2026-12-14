import type { E2eeImported, E2eeReportPreview } from "../types";
import type { EngineContext } from "./context";
import type { EngineController } from "./controller";
import { E2eeError } from "./errors";
import { requireSavedMessage } from "./history-read";
import { previewReport, sendReport } from "./report";
import { queueImported, queueMessage, queueTargeted } from "./send";

export class MessageActions {
  constructor(
    private readonly ctx: EngineContext,
    private readonly controller: EngineController,
    private readonly requireReady: () => void
  ) {}

  async send(
    g: string,
    input: {
      text: string;
      mentions?: string[];
      reply?: string | null;
      files?: File[];
    }
  ): Promise<void> {
    this.requireReady();
    if ((input.files?.length ?? 0) > 0 && !this.ctx.store.attachmentsEnabled) {
      throw new E2eeError("E2EE_ATTACHMENTS_DISABLED");
    }
    await queueMessage(this.ctx, g.toLowerCase(), input);
    await this.controller.flush(g.toLowerCase());
  }

  async sendImported(
    g: string,
    input: {
      text: string;
      imported: E2eeImported;
      reply?: string | null;
      files?: File[];
    }
  ): Promise<void> {
    this.requireReady();
    if ((input.files?.length ?? 0) > 0 && !this.ctx.store.attachmentsEnabled) {
      throw new E2eeError("E2EE_ATTACHMENTS_DISABLED");
    }
    if (await queueImported(this.ctx, g.toLowerCase(), input)) {
      await this.controller.flush(g.toLowerCase());
    }
  }

  private ownMessage = (g: string, id: string) =>
    requireSavedMessage(this.ctx, g, id);

  async edit(g: string, id: string, text: string): Promise<void> {
    this.requireReady();
    const message = await this.ctx.queue.run(() => this.ownMessage(g, id));
    if (
      message.senderProfileId !== this.ctx.profileId ||
      message.deleted ||
      message.poll
    ) {
      throw new E2eeError("E2EE_NOT_SENDER");
    }
    await queueTargeted(this.ctx, g.toLowerCase(), (base) => ({
      ...base,
      t: "edit",
      target: id,
      text,
      mentions: message.mentions,
    }));
    await this.controller.flush(g.toLowerCase());
  }

  async remove(g: string, id: string): Promise<void> {
    this.requireReady();
    const message = await this.ctx.queue.run(() => this.ownMessage(g, id));
    if (message.senderProfileId !== this.ctx.profileId) {
      throw new E2eeError("E2EE_NOT_SENDER");
    }
    await queueTargeted(this.ctx, g.toLowerCase(), (base) => ({
      ...base,
      t: "del",
      target: id,
    }));
    await this.controller.flush(g.toLowerCase());
  }

  async react(
    g: string,
    id: string,
    reaction: string,
    on: boolean
  ): Promise<void> {
    this.requireReady();
    await this.ctx.queue.run(() => this.ownMessage(g, id));
    await queueTargeted(this.ctx, g.toLowerCase(), (base) => ({
      ...base,
      t: on ? "react" : "unreact",
      target: id,
      r: reaction,
    }));
    await this.controller.flush(g.toLowerCase());
  }

  async report(
    g: string,
    id: string,
    reason: string,
    notes?: string,
    options?: { includeOriginal?: boolean }
  ): Promise<void> {
    this.requireReady();
    await sendReport(
      this.ctx,
      g,
      await this.ctx.queue.run(() => this.ownMessage(g, id)),
      {
        reason,
        notes,
        includeOriginal: options?.includeOriginal,
      }
    );
  }

  async reportPreview(g: string, id: string): Promise<E2eeReportPreview> {
    return previewReport(
      await this.ctx.queue.run(() => this.ownMessage(g, id))
    );
  }
}
