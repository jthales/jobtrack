import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { createEmptyData, createOpContext, OpContext, OpResult } from '../domain/op-context';
import { createDefaultTemplates } from '../domain/templates';
import {
  AppData,
  Application,
  ApplicationContact,
  Company,
  CURRENT_SCHEMA_VERSION,
  FollowUp,
  ID,
  ISODate,
  RecruiterContact,
  UserSettings,
} from '../models';
import { mergeAppData } from '../persistence/backup';
import { normalizeAppData, normalizeSettings } from '../persistence/data-schema';
import { StorageBackend, StorageMode, SyncConflictError } from '../persistence/data-repository';
import { migrateData } from '../persistence/migrations';
import { mergeThreeWay } from '../persistence/sync-merge';
import { PersistenceService } from './persistence.service';
import { ToastService } from './toast.service';

export type StoreStatus = 'loading' | 'ready' | 'error';

/** Remembers (per browser) that the "merge this browser's data" hint was already shown. */
const BROWSER_MERGE_OFFERED_KEY = 'jobtrack:browser-merge-offered';
const MAX_CONFLICT_RETRIES = 5;

function readRaw(raw: unknown): AppData {
  return normalizeAppData(migrateData(raw)).data;
}

function freshData(): AppData {
  const fresh = createEmptyData();
  fresh.templates = createDefaultTemplates({ now: fresh.updatedAt });
  return fresh;
}

function countRecords(data: AppData): number {
  return (
    data.applications.length +
    data.contacts.length +
    data.interactions.length +
    data.followUps.length
  );
}

function groupBy<T, K>(items: T[], key: (item: T) => K | null): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

/**
 * Single source of truth for the user's data, built on signals.
 * Mutations go through pure domain operations (`run`) and are persisted
 * automatically through the active {@link DataRepository}.
 */
@Injectable({ providedIn: 'root' })
export class DataStore {
  private readonly persistence = inject(PersistenceService);
  private readonly toast = inject(ToastService);

  private readonly _state = signal<AppData>(createEmptyData());
  private readonly _status = signal<StoreStatus>('loading');
  private readonly _loadError = signal<string | null>(null);
  private readonly _isFirstRun = signal(false);
  /** Serializes every read/write against the repository. */
  private saveChain: Promise<void> = Promise.resolve();
  /** Last state known to be identical to what is stored (base of the 3-way merge). */
  private synced: AppData = createEmptyData();
  private lastSerialized = '';
  private unwatch: () => void = () => undefined;

  readonly state = this._state.asReadonly();
  readonly status = this._status.asReadonly();
  readonly loadError = this._loadError.asReadonly();
  readonly isFirstRun = this._isFirstRun.asReadonly();
  readonly storageMode = this.persistence.mode;
  /** `server` = shared JSON database; `browser` = this browser's localStorage. */
  readonly storageBackend = this.persistence.backend;

  // ---- Collections --------------------------------------------------------
  readonly applications = computed(() => this._state().applications);
  readonly companies = computed(() => this._state().companies);
  readonly contacts = computed(() => this._state().contacts);
  readonly links = computed(() => this._state().applicationContacts);
  readonly interactions = computed(() => this._state().interactions);
  readonly followUps = computed(() => this._state().followUps);
  readonly timelineEvents = computed(() => this._state().timelineEvents);
  readonly templates = computed(() => this._state().templates);
  readonly settings = computed(() => this._state().settings);

  // ---- Indexes ------------------------------------------------------------
  readonly companiesById = computed(
    () => new Map<ID, Company>(this.companies().map((c) => [c.id, c])),
  );
  readonly contactsById = computed(
    () => new Map<ID, RecruiterContact>(this.contacts().map((c) => [c.id, c])),
  );
  readonly applicationsById = computed(
    () => new Map<ID, Application>(this.applications().map((a) => [a.id, a])),
  );

  readonly contactsByApplication = computed(() => {
    const contacts = this.contactsById();
    const map = new Map<ID, RecruiterContact[]>();
    for (const link of this.links()) {
      const contact = contacts.get(link.contactId);
      if (!contact) continue;
      const list = map.get(link.applicationId);
      if (list) list.push(contact);
      else map.set(link.applicationId, [contact]);
    }
    return map;
  });

  /** Link (with outreach status) per `applicationId|contactId`. */
  readonly linkByPair = computed(
    () =>
      new Map<string, ApplicationContact>(
        this.links().map((link) => [`${link.applicationId}|${link.contactId}`, link]),
      ),
  );

  outreachOf(applicationId: ID, contactId: ID): ApplicationContact | undefined {
    return this.linkByPair().get(`${applicationId}|${contactId}`);
  }

  readonly applicationsByContact = computed(() => {
    const apps = this.applicationsById();
    const map = new Map<ID, Application[]>();
    for (const link of this.links()) {
      const app = apps.get(link.applicationId);
      if (!app) continue;
      const list = map.get(link.contactId);
      if (list) list.push(app);
      else map.set(link.contactId, [app]);
    }
    return map;
  });

  readonly openFollowUps = computed(() => this.followUps().filter((f) => !f.completedAt));

  readonly followUpsByApplication = computed(() =>
    groupBy(this.followUps(), (f: FollowUp) => f.applicationId),
  );
  readonly followUpsByContact = computed(() =>
    groupBy(this.followUps(), (f: FollowUp) => f.contactId),
  );
  readonly interactionsByContact = computed(() => groupBy(this.interactions(), (i) => i.contactId));

  /** Earliest open follow-up date per application. */
  readonly nextFollowUpByApplication = computed(() => {
    const map = new Map<ID, ISODate>();
    for (const followUp of this.openFollowUps()) {
      if (!followUp.applicationId) continue;
      const current = map.get(followUp.applicationId);
      if (!current || followUp.dueDate < current) map.set(followUp.applicationId, followUp.dueDate);
    }
    return map;
  });

  readonly companyNames = computed(() =>
    [...this.companies()].map((c) => c.name).sort((a, b) => a.localeCompare(b, 'pt-BR')),
  );

  readonly countries = computed(() => {
    const set = new Set<string>();
    for (const app of this.applications()) if (app.country.trim()) set.add(app.country.trim());
    for (const contact of this.contacts())
      if (contact.country.trim()) set.add(contact.country.trim());
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  });

  readonly hasData = computed(() => this.applications().length > 0 || this.contacts().length > 0);

  constructor() {
    void this.load();
    inject(DestroyRef).onDestroy(() => this.unwatch());
  }

  companyName(companyId: ID | null | undefined): string {
    return (companyId && this.companiesById().get(companyId)?.name) || '';
  }

  // ---- Loading & persistence ---------------------------------------------

  async load(): Promise<void> {
    this._status.set('loading');
    this._loadError.set(null);
    this.unwatch();
    await this.persistence.init();
    await this.saveChain;
    const repository = this.persistence.repository;
    const onDatabase = repository.backend === 'server';
    try {
      const raw = await repository.load();
      if (raw === null) {
        this.markSynced(createEmptyData());
        const browserData = onDatabase ? await this.readBrowserData() : null;
        if (browserData && countRecords(browserData) > 0) {
          // First time on an empty JSON database: bring this browser's data along.
          this._state.set(browserData);
          this._isFirstRun.set(false);
          this.persist();
          this.toast.success(
            'Seus dados deste navegador foram copiados para o banco de dados JSON.',
          );
        } else {
          this._state.set(freshData());
          this._isFirstRun.set(true);
        }
      } else {
        const data = readRaw(raw);
        this._state.set(data);
        this.markSynced(data);
        this._isFirstRun.set(false);
        const version = (raw as { schemaVersion?: unknown }).schemaVersion;
        if (version !== CURRENT_SCHEMA_VERSION) this.persist();
        if (onDatabase) void this.offerBrowserMerge();
      }
      this._status.set('ready');
      this.unwatch = repository.watch(() => this.enqueue(() => this.syncWithStorage()));
    } catch (error) {
      // Never overwrite stored data we could not read.
      this._loadError.set(error instanceof Error ? error.message : 'Falha ao carregar os dados.');
      this._status.set('error');
    }
  }

  private markSynced(data: AppData): void {
    this.synced = data;
    this.lastSerialized = JSON.stringify(data);
  }

  private enqueue(task: () => Promise<void>): void {
    this.saveChain = this.saveChain.then(task).catch((error: unknown) => {
      this.toast.fromError(error, 'Não foi possível sincronizar os dados.');
    });
  }

  /**
   * Another tab/browser changed the stored data: combine it with any local
   * change not saved yet (nothing is lost) and save the result when needed.
   */
  private async syncWithStorage(): Promise<void> {
    if (this._status() !== 'ready') return;
    const repository = this.persistence.repository;
    let raw: unknown;
    try {
      raw = await repository.load();
    } catch {
      return; // offline or malformed external write: keep working with what we have
    }
    if (raw === null) {
      // Wiped elsewhere ("Apagar tudo").
      this.markSynced(createEmptyData());
      this._state.set(freshData());
      this._isFirstRun.set(true);
      return;
    }
    const local = this._state();
    const remote = readRaw(raw);
    const remoteJson = JSON.stringify(remote);
    const hasLocalChanges = JSON.stringify(local) !== this.lastSerialized;
    if (remoteJson === this.lastSerialized) {
      // Nothing new out there; retry local changes that failed to save (e.g. server was off).
      if (hasLocalChanges) await this.saveWithMerge(local);
      return;
    }
    const merged = hasLocalChanges ? mergeThreeWay(this.synced, local, remote) : remote;
    this.markSynced(remote);
    this._state.set(merged);
    this._isFirstRun.set(false);
    this.toast.info(
      repository.backend === 'server'
        ? 'Dados atualizados a partir de outro navegador.'
        : 'Dados atualizados a partir de outra aba.',
    );
    if (JSON.stringify(merged) !== remoteJson) await this.saveWithMerge(merged);
  }

  /** Saves `snapshot`; when another browser saved first, merges both sides and retries. */
  private async saveWithMerge(snapshot: AppData): Promise<void> {
    const repository = this.persistence.repository;
    let candidate = snapshot;
    for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
      try {
        await repository.save(candidate);
        this.markSynced(candidate);
        return;
      } catch (error) {
        if (!(error instanceof SyncConflictError)) throw error;
        const remote = error.remote === null ? createEmptyData() : readRaw(error.remote);
        // Changes made while the request was in flight are part of the current state.
        const merged = mergeThreeWay(this.synced, this._state(), remote);
        this.markSynced(remote);
        if (merged !== this._state()) this._state.set(merged);
        candidate = merged;
      }
    }
    throw new Error('Não foi possível salvar: os dados estão mudando em outro navegador.');
  }

  private persist(): void {
    if (this._status() === 'error') return;
    const snapshot = this._state();
    this.saveChain = this.saveChain
      .then(() => this.saveWithMerge(snapshot))
      .catch((error: unknown) => {
        this.toast.fromError(
          error,
          this.persistence.repository.backend === 'server'
            ? 'Não foi possível salvar no banco de dados JSON.'
            : 'Não foi possível salvar os dados no navegador.',
        );
      });
  }

  /** Resolves when pending writes are flushed (used before reloads and in tests). */
  flush(): Promise<void> {
    return this.saveChain;
  }

  // ---- Mutations ----------------------------------------------------------

  private assertWritable(): void {
    if (this._status() === 'error') {
      throw new Error(
        'Os dados não foram carregados corretamente; alterações estão bloqueadas para evitar perdas.',
      );
    }
  }

  /** Applies a pure domain operation and persists the result. */
  run(operation: (data: AppData, ctx: OpContext) => AppData): void {
    this.assertWritable();
    const ctx = createOpContext();
    const next = operation(this._state(), ctx);
    if (next === this._state()) return;
    this._state.set({ ...next, updatedAt: ctx.now });
    this._isFirstRun.set(false);
    this.persist();
  }

  /** Same as {@link run} for operations that also return a value (e.g. the created entity). */
  runWithResult<T>(operation: (data: AppData, ctx: OpContext) => OpResult<T>): T {
    let value: T | undefined;
    this.run((data, ctx) => {
      const result = operation(data, ctx);
      value = result.value;
      return result.data;
    });
    return value as T;
  }

  updateSettings(patch: Partial<UserSettings>): void {
    this.run((data) => ({ ...data, settings: normalizeSettings({ ...data.settings, ...patch }) }));
  }

  /** Replaces the whole dataset (import/replace, sample data). */
  replaceAll(data: AppData): void {
    this.assertWritable();
    this._state.set({ ...data, updatedAt: new Date().toISOString() });
    this._isFirstRun.set(false);
    this.persist();
  }

  /** Wipes all data from the active storage and starts fresh. */
  async clearAll(): Promise<void> {
    await this.flush();
    await this.persistence.repository.clear();
    const fresh = createEmptyData();
    fresh.templates = createDefaultTemplates({ now: fresh.updatedAt });
    fresh.settings = { ...fresh.settings, theme: this._state().settings.theme };
    this._state.set(fresh);
    this._status.set('ready');
    this._loadError.set(null);
    this._isFirstRun.set(true);
    this.markSynced(createEmptyData());
  }

  /**
   * Switches between persistent (localStorage) and temporary (sessionStorage) storage.
   * - entering session mode: `carry` copies current data into the session, otherwise starts empty;
   * - leaving session mode: `carry` saves session data permanently, otherwise local data is reloaded.
   */
  async switchStorageMode(mode: StorageMode, carry: boolean): Promise<void> {
    if (mode === this.persistence.mode()) return;
    await this.flush();
    const current = this._state();
    const target = this.persistence.repositoryFor(mode);
    if (carry) {
      await target.save({ ...current, updatedAt: new Date().toISOString() });
    } else if (mode === 'session') {
      await target.clear();
    }
    if (this.persistence.mode() === 'session' && mode === 'local') {
      await this.persistence.repositoryFor('session').clear();
    }
    this.persistence.setMode(mode);
    await this.load();
  }

  // ---- JSON database ------------------------------------------------------

  /**
   * Switches this browser between the shared JSON database and its own storage.
   * `carry` copies the current data to the target, replacing what is stored there.
   */
  async switchBackend(backend: StorageBackend, carry: boolean): Promise<void> {
    await this.flush();
    const current = this._state();
    if (this.persistence.mode() === 'session') this.persistence.setMode('local');
    this.persistence.setBackend(backend);
    if (carry) {
      await this.persistence
        .repositoryFor('local')
        .save({ ...current, updatedAt: new Date().toISOString() });
    }
    await this.load();
  }

  /** Records saved only in this browser's own storage (not in the current data). */
  async browserOnlyRecords(): Promise<number> {
    const browserData = await this.readBrowserData();
    if (!browserData) return 0;
    const current = this._state();
    const known = new Set(
      [current.applications, current.contacts, current.interactions, current.followUps].flatMap(
        (list) => list.map((item) => item.id),
      ),
    );
    return [
      browserData.applications,
      browserData.contacts,
      browserData.interactions,
      browserData.followUps,
    ]
      .flat()
      .filter((item) => !known.has(item.id)).length;
  }

  /** Merges this browser's own data into the current (database) data, never duplicating. */
  async importBrowserData(): Promise<number> {
    const browserData = await this.readBrowserData();
    if (!browserData) return 0;
    const before = countRecords(this._state());
    this.replaceAll(mergeAppData(this._state(), browserData));
    await this.flush();
    return countRecords(this._state()) - before;
  }

  private async readBrowserData(): Promise<AppData | null> {
    try {
      const raw = await this.persistence.browserRepository.load();
      return raw === null ? null : readRaw(raw);
    } catch {
      return null;
    }
  }

  /** Once per browser: offer to merge records that exist only in this browser. */
  private async offerBrowserMerge(): Promise<void> {
    try {
      if (localStorage.getItem(BROWSER_MERGE_OFFERED_KEY)) return;
    } catch {
      return;
    }
    const count = await this.browserOnlyRecords();
    if (count === 0) return;
    try {
      localStorage.setItem(BROWSER_MERGE_OFFERED_KEY, '1');
    } catch {
      /* ignore */
    }
    this.toast.info(
      `Este navegador tem ${count} registro(s) salvos só nele. Juntar ao banco de dados JSON?`,
      {
        label: 'Mesclar',
        run: () =>
          void this.importBrowserData().then((added) =>
            this.toast.success(`${added} registro(s) deste navegador adicionados ao banco.`),
          ),
      },
    );
  }
}
