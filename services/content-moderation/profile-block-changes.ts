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
