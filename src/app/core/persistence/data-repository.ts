import { AppData } from '../models';

/** `local` = permanent storage (browser or JSON database); `session` = temporary, this tab only. */
export type StorageMode = 'local' | 'session';

/** Where permanent data lives: this browser's localStorage or the local JSON database server. */
export type StorageBackend = 'browser' | 'server';

/**
 * Abstraction over where the dataset lives. The UI and domain never talk to
 * the browser storage directly, so a future `FirebaseRepository`,
 * `SupabaseRepository` or `RestApiRepository` only needs to implement this
 * contract (methods are async on purpose).
 */
export abstract class DataRepository {
  abstract readonly mode: StorageMode;
  /** Human readable name shown in settings. */
  abstract readonly label: string;
  /** False when the underlying storage is blocked (private mode, policies). */
  abstract readonly available: boolean;

  /** Shared JSON database (every browser sees the same data) or this browser only. */
  readonly backend: StorageBackend = 'browser';

  /** Returns the raw persisted value (not yet migrated/validated) or `null` when empty. */
  abstract load(): Promise<unknown | null>;
  abstract save(data: AppData): Promise<void>;
  abstract clear(): Promise<void>;

  /** Subscribes to external changes (e.g. another tab). Returns an unsubscribe function. */
  watch(_onChange: () => void): () => void {
    void _onChange;
    return () => undefined;
  }
}

export class StorageQuotaError extends Error {
  constructor() {
    super(
      'Espaço de armazenamento do navegador esgotado. Exporte um backup e remova dados antigos.',
    );
  }
}

/**
 * Another browser saved first. Carries what is stored now so the caller can
 * merge its own changes on top and save again.
 */
export class SyncConflictError extends Error {
  constructor(readonly remote: unknown | null) {
    super('Os dados foram alterados em outro navegador.');
  }
}
