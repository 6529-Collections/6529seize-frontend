const profileBlockChangeListeners = new Set<() => void>();
let profileBlockVersion = 0;

export function getProfileBlockVersion(): number {
  return profileBlockVersion;
}

export function publishProfileBlockChange(): void {
  profileBlockVersion++;
  profileBlockChangeListeners.forEach((listener) => listener());
}

export function subscribeToProfileBlockChanges(
  listener: () => void
): () => void {
  profileBlockChangeListeners.add(listener);
  return () => {
    profileBlockChangeListeners.delete(listener);
  };
}

export async function readWithCurrentProfileBlocks<T>(
  read: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const blockVersion = getProfileBlockVersion();
  const result = await read();
  if (blockVersion === getProfileBlockVersion()) return result;
  if (signal?.aborted) throw new DOMException("Request aborted", "AbortError");
  return readWithCurrentProfileBlocks(read, signal);
}
