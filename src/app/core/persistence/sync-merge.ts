import { AppData, Entity, ENTITY_COLLECTIONS, ID, UserSettings } from '../models';
import { normalizeAppData } from './data-schema';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function byId<T extends Entity>(items: readonly T[]): Map<ID, T> {
  return new Map(items.map((item) => [item.id, item]));
}

/**
 * Three-way merge of one collection by id, using the last synced version (`base`)
 * to tell who changed what:
 * - changed on one side only → that side wins;
 * - changed on both sides → the most recently updated record wins;
 * - deleted on one side and untouched on the other → stays deleted;
 * - deleted on one side but edited on the other → the edit is kept (nothing is lost).
 */
function mergeCollection<T extends Entity>(
  base: readonly T[],
  local: readonly T[],
  remote: readonly T[],
): T[] {
  const baseMap = byId(base);
  const localMap = byId(local);
  const remoteMap = byId(remote);
  const changed = (item: T): boolean => !same(item, baseMap.get(item.id));
  const result: T[] = [];

  for (const remoteItem of remote) {
    const localItem = localMap.get(remoteItem.id);
    const existed = baseMap.has(remoteItem.id);
    if (!localItem) {
      // Deleted here: keep it only if it is new or was edited in the other browser.
      if (!existed || changed(remoteItem)) result.push(remoteItem);
      continue;
    }
    if (!changed(localItem)) result.push(remoteItem);
    else if (!changed(remoteItem)) result.push(localItem);
    else result.push(localItem.updatedAt >= remoteItem.updatedAt ? localItem : remoteItem);
  }
  for (const localItem of local) {
    if (remoteMap.has(localItem.id)) continue;
    // Deleted in the other browser: keep it only if it is new or was edited here.
    if (!baseMap.has(localItem.id) || changed(localItem)) result.push(localItem);
  }
  return result;
}

/** Settings are merged key by key: a key changed here wins, otherwise the other browser's value. */
function mergeSettings(
  base: UserSettings,
  local: UserSettings,
  remote: UserSettings,
): UserSettings {
  const merged = { ...remote } as Record<string, unknown>;
  const baseRecord = base as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(local)) {
    if (!same(value, baseRecord[key])) merged[key] = value;
  }
  return merged as unknown as UserSettings;
}

/**
 * Combines changes made in this browser (`local`) with changes saved by another
 * browser (`remote`), both starting from the last synced state (`base`).
 * The result is re-validated (dangling links, follow-ups etc. are repaired).
 */
export function mergeThreeWay(base: AppData, local: AppData, remote: AppData): AppData {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  const merged: AppData = {
    ...remote,
    updatedAt: local.updatedAt > remote.updatedAt ? local.updatedAt : remote.updatedAt,
    settings: mergeSettings(base.settings, local.settings, remote.settings),
  };
  for (const key of ENTITY_COLLECTIONS) {
    (merged as unknown as Record<string, Entity[]>)[key] = mergeCollection<Entity>(
      base[key],
      local[key],
      remote[key],
    );
  }

  // A company removed on one side (no more applications there) may still be used
  // by an application or contact created on the other side: bring it back.
  const companyIds = new Set(merged.companies.map((company) => company.id));
  const known = new Map([...local.companies, ...remote.companies].map((c) => [c.id, c]));
  const used = [
    ...merged.applications.map((app) => app.companyId),
    ...merged.contacts.map((contact) => contact.companyId),
  ];
  for (const id of used) {
    const company = id ? known.get(id) : undefined;
    if (company && !companyIds.has(company.id)) {
      merged.companies.push(company);
      companyIds.add(company.id);
    }
  }

  return normalizeAppData(merged as unknown as Record<string, unknown>, merged.updatedAt).data;
}
