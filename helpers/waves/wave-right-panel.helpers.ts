export const getWaveRightPanelProfileIdentifier = (
  candidates: ReadonlyArray<string | null | undefined>
): string | undefined =>
  candidates
    .map((candidate) => candidate?.trim())
    .find((candidate): candidate is string => Boolean(candidate));
