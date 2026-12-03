import { Injectable, signal } from '@angular/core';
import { DataRepository, StorageBackend, StorageMode } from '../persistence/data-repository';
import { detectServer, ServerInfo, ServerRepository } from '../persistence/server.repository';
import { WebStorageRepository } from '../persistence/web-storage.repository';

/** Session-scoped flag: temporary mode ends when the tab is closed. */
const MODE_KEY = 'jobtrack:storage-mode';
/** Per-browser choice between the JSON database and this browser's storage. */
export const BACKEND_KEY = 'jobtrack:backend';

function safeSession(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : undefined;
  } catch {
    return undefined;
  }
}

function safeLocal(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Chooses which {@link DataRepository} backs the app. This is the single place
 * to plug a cloud repository in the future (e.g. after authentication).
 *
 * Permanent data lives in the local JSON database server when it is running
 * (shared by every browser), otherwise in this browser's localStorage.
 * Once a browser has used the database it keeps using it, so an offline server
 * shows an error instead of silently switching to stale browser data.
 */
@Injectable({ providedIn: 'root' })
export class PersistenceService {
  private readonly local = new WebStorageRepository('local', safeLocal());
  private readonly session = new WebStorageRepository('session', safeSession());
  private readonly server = new ServerRepository();
  private initPromise: Promise<void> | null = null;

  private readonly _mode = signal<StorageMode>(this.readInitialMode());
  readonly mode = this._mode.asReadonly();

  private readonly _backend = signal<StorageBackend>('browser');
  /** Where permanent data lives for this browser. */
  readonly backend = this._backend.asReadonly();

  private readonly _serverInfo = signal<ServerInfo | null>(null);
  /** Set when the JSON database server answered (file path, revision). */
  readonly serverInfo = this._serverInfo.asReadonly();

  get repository(): DataRepository {
    return this.repositoryFor(this._mode());
  }

  repositoryFor(mode: StorageMode): DataRepository {
    if (mode === 'session') return this.session;
    return this._backend() === 'server' ? this.server : this.local;
  }

  /** This browser's own permanent storage, whatever backend is active. */
  get browserRepository(): DataRepository {
    return this.local;
  }

  get localAvailable(): boolean {
    return this.local.available;
  }

  /** Detects the JSON database server once and picks the backend (see class docs). */
  init(): Promise<void> {
    this.initPromise ??= this.detect();
    return this.initPromise;
  }

  /** Re-checks whether the server is running (used by the settings page). */
  async refreshServerInfo(): Promise<ServerInfo | null> {
    const info = await detectServer();
    this._serverInfo.set(info);
    return info;
  }

  setBackend(backend: StorageBackend): void {
    this._backend.set(backend);
    try {
      safeLocal()?.setItem(BACKEND_KEY, backend);
    } catch {
      /* ignore: the choice simply won't be remembered */
    }
  }

  setMode(mode: StorageMode): void {
    this._mode.set(mode);
    try {
      const storage = safeSession();
      if (mode === 'session') storage?.setItem(MODE_KEY, 'session');
      else storage?.removeItem(MODE_KEY);
    } catch {
      /* ignore: mode simply won't survive a reload */
    }
  }

  private async detect(): Promise<void> {
    const preference = this.readBackendPreference();
    if (preference === 'browser') {
      void this.refreshServerInfo();
      return;
    }
    const info = await this.refreshServerInfo();
    if (info) this.setBackend('server');
    else if (preference === 'server') this._backend.set('server');
  }

  private readBackendPreference(): StorageBackend | null {
    try {
      const value = safeLocal()?.getItem(BACKEND_KEY);
      return value === 'server' || value === 'browser' ? value : null;
    } catch {
      return null;
    }
  }

  private readInitialMode(): StorageMode {
    try {
      return safeSession()?.getItem(MODE_KEY) === 'session' ? 'session' : 'local';
    } catch {
      return 'local';
    }
  }
}
