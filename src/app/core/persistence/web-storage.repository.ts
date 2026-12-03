import { AppData } from '../models';
import { DataRepository, StorageMode, StorageQuotaError } from './data-repository';

export const STORAGE_KEY = 'jobtrack:data';

function probe(storage: Storage | undefined): Storage | null {
  if (!storage) return null;
  try {
    const key = '__jobtrack_probe__';
    storage.setItem(key, '1');
    storage.removeItem(key);
    return storage;
  } catch {
    return null;
  }
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22)
  );
}

/** Persists the dataset as JSON in `localStorage` or `sessionStorage`. */
export class WebStorageRepository extends DataRepository {
  private readonly storage: Storage | null;
  private memoryFallback: string | null = null;

  constructor(
    readonly mode: StorageMode,
    storage: Storage | undefined,
    private readonly key: string = STORAGE_KEY,
  ) {
    super();
    this.storage = probe(storage);
  }

  get available(): boolean {
    return this.storage !== null;
  }

  get label(): string {
    return this.mode === 'local'
      ? 'Navegador (localStorage)'
      : 'Sessão temporária (sessionStorage)';
  }

  async load(): Promise<unknown | null> {
    const raw = this.storage ? this.storage.getItem(this.key) : this.memoryFallback;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      throw new Error('Os dados salvos estão corrompidos e não puderam ser lidos.');
    }
  }

  async save(data: AppData): Promise<void> {
    const serialized = JSON.stringify(data);
    if (!this.storage) {
      this.memoryFallback = serialized;
      return;
    }
    try {
      this.storage.setItem(this.key, serialized);
    } catch (error) {
      if (isQuotaError(error)) throw new StorageQuotaError();
      throw error;
    }
  }

  async clear(): Promise<void> {
    this.memoryFallback = null;
    this.storage?.removeItem(this.key);
  }

  override watch(onChange: () => void): () => void {
    if (this.mode !== 'local' || typeof window === 'undefined') return () => undefined;
    const listener = (event: StorageEvent) => {
      if (event.key === this.key && event.storageArea === this.storage) onChange();
    };
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  }
}
