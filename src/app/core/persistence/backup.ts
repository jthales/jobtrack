import {
  AppData,
  BackupFile,
  CURRENT_SCHEMA_VERSION,
  Entity,
  ENTITY_COLLECTIONS,
  ID,
} from '../models';
import { normalizeText } from '../utils/text.utils';
import { isRecord, normalizeAppData } from './data-schema';
import { migrateData, MigrationError } from './migrations';

export const MAX_BACKUP_SIZE_BYTES = 10 * 1024 * 1024;

export function createBackup(data: AppData, now: string = new Date().toISOString()): BackupFile {
  return { app: 'jobtrack', schemaVersion: CURRENT_SCHEMA_VERSION, exportedAt: now, data };
}

export interface ParsedBackup {
  data: AppData;
  exportedAt: string | null;
  skipped: number;
  summary: Record<'applications' | 'contacts' | 'interactions' | 'followUps' | 'templates', number>;
}

export class BackupError extends Error {}

/**
 * Parses and validates a backup file. Accepts the JobTrack envelope
 * (`{ app, schemaVersion, data }`) or a bare dataset.
 */
export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_SIZE_BYTES)
    throw new BackupError('Arquivo muito grande (máximo de 10 MB).');

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('O arquivo não é um JSON válido.');
  }
  if (!isRecord(json)) throw new BackupError('Estrutura do backup inválida.');

  let payload: unknown = json;
  let exportedAt: string | null = null;
  if ('data' in json) {
    if (json['app'] !== undefined && json['app'] !== 'jobtrack') {
      throw new BackupError('Este arquivo não é um backup do JobTrack.');
    }
    payload = isRecord(json['data'])
      ? { ...json['data'], schemaVersion: json['data']['schemaVersion'] ?? json['schemaVersion'] }
      : null;
    exportedAt = typeof json['exportedAt'] === 'string' ? json['exportedAt'] : null;
  }
  if (!isRecord(payload)) throw new BackupError('Estrutura do backup inválida.');

  const hasAnyCollection = ENTITY_COLLECTIONS.some((key) => Array.isArray(payload[key]));
  if (!hasAnyCollection) throw new BackupError('Nenhum dado do JobTrack encontrado no arquivo.');
  for (const key of ENTITY_COLLECTIONS) {
    if (payload[key] !== undefined && !Array.isArray(payload[key])) {
      throw new BackupError(`O campo "${key}" deveria ser uma lista.`);
    }
  }

  let migrated: Record<string, unknown>;
  try {
    migrated = migrateData(payload);
  } catch (error) {
    throw new BackupError(
      error instanceof MigrationError ? error.message : 'Não foi possível migrar os dados.',
    );
  }

  const { data, skipped } = normalizeAppData(migrated);
  return {
    data,
    exportedAt,
    skipped,
    summary: {
      applications: data.applications.length,
      contacts: data.contacts.length,
      interactions: data.interactions.length,
      followUps: data.followUps.length,
      templates: data.templates.length,
    },
  };
}

/**
 * Companies created independently on two browsers have different ids but the
 * same name. Incoming references are re-pointed to the existing company.
 */
function remapCompaniesByName(current: AppData, incoming: AppData): AppData {
  const currentIds = new Set(current.companies.map((c) => c.id));
  const byName = new Map(current.companies.map((c) => [normalizeText(c.name), c.id]));
  const remap = new Map<ID, ID>();
  for (const company of incoming.companies) {
    if (currentIds.has(company.id)) continue;
    const match = byName.get(normalizeText(company.name));
    if (match) remap.set(company.id, match);
  }
  if (remap.size === 0) return incoming;
  return {
    ...incoming,
    companies: incoming.companies.filter((c) => !remap.has(c.id)),
    applications: incoming.applications.map((a) => ({
      ...a,
      companyId: remap.get(a.companyId) ?? a.companyId,
    })),
    contacts: incoming.contacts.map((c) =>
      c.companyId && remap.has(c.companyId)
        ? { ...c, companyId: remap.get(c.companyId) ?? c.companyId }
        : c,
    ),
  };
}

function mergeById<T extends Entity>(current: T[], incoming: T[]): T[] {
  const result = new Map<ID, T>(current.map((item) => [item.id, item]));
  for (const item of incoming) {
    const existing = result.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) result.set(item.id, item);
  }
  return [...result.values()];
}

/**
 * Merges two datasets by unique id. When the same id exists on both sides the
 * most recently updated record wins, so importing the same backup twice never
 * duplicates anything. Current settings are kept.
 */
export function mergeAppData(
  current: AppData,
  incomingRaw: AppData,
  now: string = new Date().toISOString(),
): AppData {
  const incoming = remapCompaniesByName(current, incomingRaw);
  const merged: AppData = {
    ...current,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: now,
    applications: mergeById(current.applications, incoming.applications),
    companies: mergeById(current.companies, incoming.companies),
    contacts: mergeById(current.contacts, incoming.contacts),
    applicationContacts: mergeById(current.applicationContacts, incoming.applicationContacts),
    interactions: mergeById(current.interactions, incoming.interactions),
    followUps: mergeById(current.followUps, incoming.followUps),
    timelineEvents: mergeById(current.timelineEvents, incoming.timelineEvents),
    templates: mergeById(current.templates, incoming.templates),
  };
  // Re-run integrity checks: removes duplicated links that point to the same pair.
  return normalizeAppData(merged as unknown as Record<string, unknown>, now).data;
}
