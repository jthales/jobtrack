import { Provider, signal } from '@angular/core';
import { AppData } from '../core/models';
import {
  DataRepository,
  StorageBackend,
  StorageMode,
  SyncConflictError,
} from '../core/persistence/data-repository';
import { ServerInfo } from '../core/persistence/server.repository';
import { PersistenceService } from '../core/services/persistence.service';

/**
 * In-memory {@link DataRepository} for tests. Values are deep-copied like real storage.
 * With backend `server` it behaves like the JSON database: writes based on an old
 * revision are rejected with {@link SyncConflictError}.
 */
export class MemoryRepository extends DataRepository {
  readonly label = 'Memória (teste)';
  readonly available = true;
  value: unknown = null;
  failLoad = false;
  saves = 0;
  revision = 0;
  private knownRevision: number | null = null;
  private onChange: (() => void) | null = null;

  override readonly backend: StorageBackend;

  constructor(
    readonly mode: StorageMode,
    backend: StorageBackend = 'browser',
  ) {
    super();
    this.backend = backend;
  }

  async load(): Promise<unknown> {
    if (this.failLoad) throw new Error('Dados corrompidos');
    this.knownRevision = this.revision;
    return this.copy(this.value);
  }

  async save(data: AppData): Promise<void> {
    if (this.backend === 'server') {
      if (this.knownRevision === null) this.knownRevision = this.revision;
      if (this.knownRevision !== this.revision) {
        this.knownRevision = this.revision;
        throw new SyncConflictError(this.copy(this.value));
      }
    }
    this.saves++;
    this.value = this.copy(data);
    this.revision++;
    this.knownRevision = this.revision;
  }

  async clear(): Promise<void> {
    this.value = null;
    this.revision++;
    this.knownRevision = this.revision;
  }

  override watch(onChange: () => void): () => void {
    this.onChange = onChange;
    return () => (this.onChange = null);
  }

  /** Simulates another browser saving (and, when `notify`, the live update reaching us). */
  externalWrite(data: AppData | null, notify = true): void {
    this.value = this.copy(data);
    this.revision++;
    if (notify) this.onChange?.();
  }

  private copy(value: unknown): unknown {
    return value === null ? null : JSON.parse(JSON.stringify(value));
  }
}

/** Drop-in replacement for {@link PersistenceService} backed by memory repositories. */
export class MemoryPersistence {
  readonly local = new MemoryRepository('local');
  readonly session = new MemoryRepository('session');
  readonly server = new MemoryRepository('local', 'server');
  private readonly _mode = signal<StorageMode>('local');
  readonly mode = this._mode.asReadonly();
  private readonly _backend = signal<StorageBackend>('browser');
  readonly backend = this._backend.asReadonly();
  readonly serverInfo = signal<ServerInfo | null>(null).asReadonly();
  readonly localAvailable = true;

  get repository(): DataRepository {
    return this.repositoryFor(this._mode());
  }

  get browserRepository(): MemoryRepository {
    return this.local;
  }

  repositoryFor(mode: StorageMode): MemoryRepository {
    if (mode === 'session') return this.session;
    return this._backend() === 'server' ? this.server : this.local;
  }

  async init(): Promise<void> {
    /* nothing to detect */
  }

  async refreshServerInfo(): Promise<ServerInfo | null> {
    return null;
  }

  setBackend(backend: StorageBackend): void {
    this._backend.set(backend);
  }

  setMode(mode: StorageMode): void {
    this._mode.set(mode);
  }
}

export function provideMemoryPersistence(persistence = new MemoryPersistence()): Provider {
  return { provide: PersistenceService, useValue: persistence };
}
