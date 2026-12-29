import type { ApiDrop } from "@/generated/models/ApiDrop";

const EDIT_WINDOW_MS = 5 * 60_000;

/** Only Wave descriptions have no edit deadline. */
export function getDropEditDeadline(drop: ApiDrop): number | null {
  return drop.wave.description_drop_id === drop.id
    ? null
    : (drop.updated_at ?? drop.created_at) + EDIT_WINDOW_MS;
}

export function isDropEditWindowOpen(deadline: number | null): boolean {
  return (
    deadline === null || (Number.isFinite(deadline) && Date.now() <= deadline)
  );
}
