import { TestBed } from '@angular/core/testing';
import { upsertApplication } from '../domain/application.ops';
import { createEmptyData, createOpContext } from '../domain/op-context';
import { DEFAULT_TEMPLATES } from '../domain/templates';
import { AppData, ApplicationInput, CURRENT_SCHEMA_VERSION } from '../models';
import { MemoryPersistence, provideMemoryPersistence } from '../../testing/memory-persistence';
import { DataStore } from './data-store';

const INPUT: ApplicationInput = {
  companyName: 'Polvo',
  jobTitle: 'Senior Software Engineer',
  jobUrl: '',
  description: '',
  location: 'Remoto',
  country: 'Reino Unido',
  workModel: 'remote',
  contractType: 'contractor',
  salaryMin: null,
  salaryMax: null,
  currency: 'GBP',
  techStack: ['TypeScript'],
  seniority: 'senior',
  appliedAt: '2026-11-20',
  platform: 'linkedin',
  platformOther: '',
  trackingUrl: '',
  status: 'applied',
  resumeVersion: '',
  notes: '',
  priority: 'high',
  lastInteractionAt: null,
  nextFollowUpAt: null,
};

async function createStore(persistence: MemoryPersistence): Promise<DataStore> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideMemoryPersistence(persistence)] });
  const store = TestBed.inject(DataStore);
  await store.load();
  return store;
}

describe('DataStore', () => {
  let persistence: MemoryPersistence;

  beforeEach(() => {
    persistence = new MemoryPersistence();
  });

  it('starts empty with the default message templates on first run', async () => {
    const store = await createStore(persistence);

    expect(store.status()).toBe('ready');
    expect(store.isFirstRun()).toBe(true);
    expect(store.hasData()).toBe(false);
    expect(store.templates()).toHaveLength(DEFAULT_TEMPLATES.length);
  });

  it('persists mutations and restores them after a reload', async () => {
    const store = await createStore(persistence);
    const created = store.runWithResult((data, ctx) => upsertApplication(data, INPUT, ctx));
    await store.flush();

    expect(persistence.local.saves).toBeGreaterThan(0);

    const reloaded = await createStore(persistence);
    expect(reloaded.isFirstRun()).toBe(false);
    expect(reloaded.applicationsById().get(created.id)?.jobTitle).toBe('Senior Software Engineer');
    expect(reloaded.companyName(created.companyId)).toBe('Polvo');
    expect(
      reloaded.timelineEvents().some((e) => e.applicationId === created.id && e.kind === 'created'),
    ).toBe(true);
  });

  it('upgrades unversioned data and saves it back with the current schema version', async () => {
    persistence.local.value = {
      applications: [],
      contacts: [],
      settings: { candidateName: 'Ana' },
    };

    const store = await createStore(persistence);
    await store.flush();

    expect(store.settings().candidateName).toBe('Ana');
    expect((persistence.local.value as { schemaVersion: number }).schemaVersion).toBe(
      CURRENT_SCHEMA_VERSION,
    );
  });

  it('blocks writes and never overwrites storage when loading fails', async () => {
    persistence.local.value = { schemaVersion: 1, applications: [] };
    persistence.local.failLoad = true;

    const store = await createStore(persistence);

    expect(store.status()).toBe('error');
    expect(store.loadError()).toContain('corrompidos');
    expect(() => store.updateSettings({ candidateName: 'X' })).toThrow();
    await store.flush();
    expect(persistence.local.saves).toBe(0);
  });

  it('keeps permanent data intact while working in temporary (session) mode', async () => {
    const store = await createStore(persistence);
    store.runWithResult((data, ctx) => upsertApplication(data, INPUT, ctx));
    await store.flush();

    await store.switchStorageMode('session', true);
    expect(store.storageMode()).toBe('session');
    expect(store.applications()).toHaveLength(1);

    store.runWithResult((data, ctx) =>
      upsertApplication(data, { ...INPUT, companyName: 'Temp Co' }, ctx),
    );
    await store.flush();
    expect(store.applications()).toHaveLength(2);

    await store.switchStorageMode('local', false);
    expect(store.storageMode()).toBe('local');
    expect(store.applications()).toHaveLength(1);
    expect(persistence.session.value).toBeNull();
  });

  describe('with the JSON database', () => {
    beforeEach(() => persistence.setBackend('server'));

    const stored = () => persistence.server.value as AppData;

    it('copies this browser data into an empty database on first use', async () => {
      const browser = await createStore(persistence);
      persistence.setBackend('browser');
      await browser.load();
      browser.runWithResult((data, ctx) => upsertApplication(data, INPUT, ctx));
      await browser.flush();

      persistence.setBackend('server');
      const store = await createStore(persistence);
      await store.flush();

      expect(store.storageBackend()).toBe('server');
      expect(store.isFirstRun()).toBe(false);
      expect(stored().applications).toHaveLength(1);
    });

    it('merges its changes with a save made by another browser in the meantime', async () => {
      const store = await createStore(persistence);
      const mine = store.runWithResult((data, ctx) => upsertApplication(data, INPUT, ctx));
      await store.flush();

      // Another browser adds an application, but its live update has not arrived yet.
      const other = upsertApplication(
        stored(),
        { ...INPUT, companyName: 'Orbital' },
        createOpContext(),
      );
      persistence.server.externalWrite(other.data, false);

      store.updateSettings({ candidateName: 'Ana' });
      await store.flush();

      expect(
        store
          .applications()
          .map((app) => app.id)
          .sort(),
      ).toEqual([mine.id, other.value.id].sort());
      expect(stored().applications).toHaveLength(2);
      expect(stored().settings.candidateName).toBe('Ana');
    });

    it('applies live updates without losing unsaved local changes', async () => {
      const store = await createStore(persistence);
      await store.flush();

      const other = upsertApplication(
        createEmptyData(),
        { ...INPUT, companyName: 'Orbital' },
        createOpContext(),
      );
      persistence.server.externalWrite(other.data);
      await store.flush();
      expect(store.applications().map((app) => app.id)).toEqual([other.value.id]);

      store.updateSettings({ candidateName: 'Ana' });
      persistence.server.externalWrite({
        ...stored(),
        settings: { ...stored().settings, homeCountry: 'Portugal' },
      });
      await store.flush();
      await store.flush();

      expect(store.settings().candidateName).toBe('Ana');
      expect(store.settings().homeCountry).toBe('Portugal');
      expect(stored().settings.candidateName).toBe('Ana');
    });

    it('merges records saved only in this browser into the database', async () => {
      persistence.server.value = createEmptyData();
      const browserData = upsertApplication(
        createEmptyData(),
        { ...INPUT, companyName: 'Local Co' },
        createOpContext(),
      ).data;
      await persistence.local.save(browserData);

      const store = await createStore(persistence);
      expect(await store.browserOnlyRecords()).toBe(1);
      expect(await store.importBrowserData()).toBe(1);
      expect(await store.browserOnlyRecords()).toBe(0);
      expect(stored().applications).toHaveLength(1);
    });
  });

  it('clearAll wipes stored data and returns to the first-run state', async () => {
    const store = await createStore(persistence);
    store.runWithResult((data, ctx) => upsertApplication(data, INPUT, ctx));
    await store.flush();

    await store.clearAll();

    expect(store.hasData()).toBe(false);
    expect(store.isFirstRun()).toBe(true);
    expect(persistence.local.value).toBeNull();
    expect(store.templates()).toHaveLength(DEFAULT_TEMPLATES.length);
  });
});
