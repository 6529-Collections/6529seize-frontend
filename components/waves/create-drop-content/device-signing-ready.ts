import { ApiDropType } from "@/generated/models/ApiDropType";
import { DeviceEventKind } from "@/lib/device-signing/interim-event";
import { prepareDeviceSignedWrite } from "@/lib/device-signing/prepare-signed-write";

/**
 * Before the composer clears a chat post: where this device must sign it and
 * can't yet, asks the user to turn on signed posts here. False when they
 * choose not now, so the composer keeps the draft and its reply. Entries go
 * through other paths and are not asked.
 */
export const isReadyToSendSigned = (
  dropType: ApiDropType | undefined,
  waveId: string
): Promise<boolean> =>
  dropType === ApiDropType.Chat
    ? prepareDeviceSignedWrite({ kind: DeviceEventKind.POST, wave: waveId })
    : Promise.resolve(true);
