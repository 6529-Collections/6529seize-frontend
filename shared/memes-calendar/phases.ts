import {
  dateFromMintNumber,
  mintEndInstantUtcForMintDay,
  mintStartInstantUtcForMintDay,
  usesUtcMintSchedule
} from './calendar';
import { MINT_TIME_ZONE } from './zone';

const MEMES_CALENDAR_VERSION = '2027-01-01.1';
type MintPhaseId = '0' | '1' | '2' | 'public';
interface MintPhaseWindow {
  id: MintPhaseId;
  name: string;
  isPublic: boolean;
  start: Date;
  end: Date;
}

export function mintPhaseWindowsForDay(day: Date): MintPhaseWindow[] {
  if (!Number.isFinite(day.getTime())) throw new RangeError('Invalid mint day');
  const fixed = usesUtcMintSchedule(day);
  const start = mintStartInstantUtcForMintDay(day);
  const at = (offsetMinutes: number) =>
    new Date(start.getTime() + offsetMinutes * 60_000);
  return [
    {
      id: '0',
      name: 'Phase 0',
      isPublic: false,
      start,
      end: at(40)
    },
    {
      id: '1',
      name: 'Phase 1',
      isPublic: false,
      start: at(50),
      end: at(70)
    },
    {
      id: '2',
      name: 'Phase 2',
      isPublic: false,
      start: at(80),
      end: at(100)
    },
    {
      id: 'public',
      name: 'Public',
      isPublic: true,
      start: at(fixed ? 110 : 100),
      end: mintEndInstantUtcForMintDay(day)
    }
  ];
}

export function getMintSchedule(mintNumber: number) {
  const mintStart = dateFromMintNumber(mintNumber);
  const mintEnd = mintEndInstantUtcForMintDay(mintStart);
  return {
    version: usesUtcMintSchedule(mintStart)
      ? MEMES_CALENDAR_VERSION
      : '2026-10-23.4',
    timeZone: usesUtcMintSchedule(mintStart) ? 'UTC' : MINT_TIME_ZONE,
    mintNumber,
    mintStart,
    mintEnd,
    phases: mintPhaseWindowsForDay(mintStart),
    previewAt: new Date(mintEnd.getTime() + 15 * 60 * 1000),
    postMintAt: new Date(mintEnd.getTime() + 60 * 60 * 1000)
  };
}
