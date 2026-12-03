import { vi } from 'vitest';
import { createEmptyData } from '../domain/op-context';
import { StorageQuotaError } from './data-repository';
import { STORAGE_KEY, WebStorageRepository } from './web-storage.repository';

function createFakeStorage() {
  const map = new Map<string, string>();
  const state: { failure: unknown } = { failure: null };
  const storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      if (state.failure) throw state.failure;
      map.set(key, String(value));
    },
  };
  return { storage: storage as unknown as Storage, map, state };
}

describe('WebStorageRepository', () => {
  it('describes itself', () => {
    const { storage } = createFakeStorage();
    expect(new WebStorageRepository('local', storage).label).toBe('Navegador (localStorage)');
    expect(new WebStorageRepository('session', storage).label).toBe(
      'Sessão temporária (sessionStorage)',
    );
    expect(new WebStorageRepository('local', storage).available).toBe(true);
  });

  it('saves, loads and clears JSON data', async () => {
    const { storage, map } = createFakeStorage();
    const repo = new WebStorageRepository('local', storage);
    expect(await repo.load()).toBeNull();

    const data = createEmptyData('2026-12-01T12:00:00.000Z');
    await repo.save(data);
    expect(JSON.parse(map.get(STORAGE_KEY) ?? '')).toEqual(data);
    expect(await repo.load()).toEqual(data);

    await repo.clear();
    expect(map.has(STORAGE_KEY)).toBe(false);
    expect(await repo.load()).toBeNull();
  });

  it('supports a custom key', async () => {
    const { storage, map } = createFakeStorage();
    const repo = new WebStorageRepository('session', storage, 'custom-key');
    await repo.save(createEmptyData());
    expect(map.has('custom-key')).toBe(true);
    expect(map.has(STORAGE_KEY)).toBe(false);
  });

  it('reports corrupted data', async () => {
    const { storage, map } = createFakeStorage();
    map.set(STORAGE_KEY, '{bad json');
    const repo = new WebStorageRepository('local', storage);
    await expect(repo.load()).rejects.toThrow(/corrompidos/);
  });

  it('maps quota errors to StorageQuotaError and rethrows others', async () => {
    const { storage, state } = createFakeStorage();
    const repo = new WebStorageRepository('local', storage);

    state.failure = new DOMException('full', 'QuotaExceededError');
    await expect(repo.save(createEmptyData())).rejects.toBeInstanceOf(StorageQuotaError);

    state.failure = new Error('boom');
    await expect(repo.save(createEmptyData())).rejects.toThrow('boom');
  });

  it('falls back to memory when storage is unavailable', async () => {
    const missing = new WebStorageRepository('local', undefined);
    expect(missing.available).toBe(false);
    const data = createEmptyData('2026-12-01T12:00:00.000Z');
    await missing.save(data);
    expect(await missing.load()).toEqual(data);
    await missing.clear();
    expect(await missing.load()).toBeNull();

    const { storage, state } = createFakeStorage();
    state.failure = new DOMException('blocked', 'SecurityError');
    expect(new WebStorageRepository('local', storage).available).toBe(false);
  });

  it('does not watch session storage', () => {
    const { storage } = createFakeStorage();
    const unsubscribe = new WebStorageRepository('session', storage).watch(() => undefined);
    expect(typeof unsubscribe).toBe('function');
    expect(() => unsubscribe()).not.toThrow();
  });

  it('notifies about changes made by other tabs in local mode', () => {
    const key = 'jobtrack:test-watch';
    const repo = new WebStorageRepository('local', window.localStorage, key);
    const onChange = vi.fn();
    const unsubscribe = repo.watch(onChange);

    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: window.localStorage }));
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'other-key', storageArea: window.localStorage }),
    );
    expect(onChange).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: window.localStorage }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
