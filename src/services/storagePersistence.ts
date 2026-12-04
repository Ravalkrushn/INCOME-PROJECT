export type StoragePersistenceStatus = 'checking' | 'persistent' | 'temporary' | 'unavailable' | 'error';

export async function requestPersistentStorage(): Promise<StoragePersistenceStatus> {
  if (!navigator.storage?.persist || !navigator.storage.persisted) return 'unavailable';
  if (await navigator.storage.persisted()) return 'persistent';
  return (await navigator.storage.persist()) ? 'persistent' : 'temporary';
}
