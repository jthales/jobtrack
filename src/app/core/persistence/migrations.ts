import { DEFAULT_TEMPLATES, defaultTemplateId } from '../domain/templates';
import { CURRENT_SCHEMA_VERSION } from '../models';
import { isRecord } from './data-schema';
import { V3_DEFAULT_TEMPLATE_BODIES } from './legacy-templates';

type RawData = Record<string, unknown>;
type Migration = (data: RawData) => RawData;

/**
 * Migrations indexed by the version they upgrade FROM.
 * Example for a future v2: `1: (data) => ({ ...data, schemaVersion: 2, newField: [] })`.
 * Version 0 represents unversioned data (early prototypes / hand-written files).
 */
export const MIGRATIONS: Record<number, Migration> = {
  0: (data) => ({ ...data, schemaVersion: 1 }),
  1: addOutreachStatus,
  // v2 → v3: applications gain an optional `rejection` (the normalizer defaults it to null).
  2: (data) => ({ ...data, schemaVersion: 3 }),
  3: refreshDefaultTemplates,
};

export class MigrationError extends Error {}

function records(value: unknown): RawData[] {
  return Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

// Frozen copies of the v2 mappings: migrations must not change when the catalog evolves.
const V2_OUTREACH_BY_INTERACTION: Readonly<Record<string, string>> = {
  connection_sent: 'invite_sent',
  connection_accepted: 'invite_accepted',
  message_sent: 'message_sent',
  resume_sent: 'resume_sent',
  feedback_requested: 'feedback_requested',
  follow_up_done: 'feedback_requested',
  response_received: 'replied',
  interview_scheduled: 'replied',
};
const V2_OUTREACH_BY_RELATIONSHIP: Readonly<Record<string, string>> = {
  invite_sent: 'invite_sent',
  connected: 'invite_accepted',
};

/**
 * v1 → v2: each application ↔ contact link gets an outreach status, derived
 * from the latest interaction between them (or from the LinkedIn connection
 * state of the contact when there is none).
 */
function addOutreachStatus(data: RawData): RawData {
  const latest = new Map<string, { date: string; createdAt: string; status: string }>();
  for (const interaction of records(data['interactions'])) {
    const status = V2_OUTREACH_BY_INTERACTION[text(interaction['type'])];
    const applicationId = text(interaction['applicationId']);
    const contactId = text(interaction['contactId']);
    const date = text(interaction['date']);
    if (!status || !applicationId || !contactId || !date) continue;
    const key = `${applicationId}|${contactId}`;
    const createdAt = text(interaction['createdAt']);
    const current = latest.get(key);
    if (
      !current ||
      date > current.date ||
      (date === current.date && createdAt >= current.createdAt)
    ) {
      latest.set(key, { date, createdAt, status });
    }
  }

  const relationship = new Map<string, string>(
    records(data['contacts']).map((c) => [text(c['id']), text(c['relationshipStatus'])]),
  );
  const links = Array.isArray(data['applicationContacts'])
    ? (data['applicationContacts'] as unknown[]).map((link) => {
        if (!isRecord(link) || 'outreachStatus' in link) return link;
        const found = latest.get(`${text(link['applicationId'])}|${text(link['contactId'])}`);
        if (found) return { ...link, outreachStatus: found.status, outreachUpdatedAt: found.date };
        const byRelationship =
          V2_OUTREACH_BY_RELATIONSHIP[relationship.get(text(link['contactId'])) ?? ''];
        return { ...link, outreachStatus: byRelationship ?? 'to_contact', outreachUpdatedAt: null };
      })
    : data['applicationContacts'];

  return { ...data, schemaVersion: 2, applicationContacts: links };
}

/**
 * v3 → v4: settings gain a professional `profile` (the normalizer fills it in)
 * and the built-in templates were rewritten to use it. Built-in templates the
 * user never edited (body identical to the v3 text) get the new text; edited
 * ones are kept as they are ("Restaurar padrões" brings the new text later).
 */
function refreshDefaultTemplates(data: RawData): RawData {
  const current = new Map(
    DEFAULT_TEMPLATES.map((t) => [defaultTemplateId(t.category, t.language), t.body]),
  );
  const templates = Array.isArray(data['templates'])
    ? (data['templates'] as unknown[]).map((template) => {
        if (!isRecord(template) || template['isDefault'] !== true) return template;
        const templateId = text(template['id']);
        const previous = V3_DEFAULT_TEMPLATE_BODIES[templateId];
        const next = current.get(templateId);
        if (!previous || !next || text(template['body']) !== previous) return template;
        return { ...template, body: next };
      })
    : data['templates'];
  return { ...data, schemaVersion: 4, templates };
}

export function readSchemaVersion(data: RawData): number {
  const version = data['schemaVersion'];
  return typeof version === 'number' && Number.isInteger(version) && version >= 0 ? version : 0;
}

/** Upgrades raw persisted data to {@link CURRENT_SCHEMA_VERSION}. */
export function migrateData(
  raw: unknown,
  migrations: Record<number, Migration> = MIGRATIONS,
): RawData {
  if (!isRecord(raw)) throw new MigrationError('Formato de dados inválido.');
  let data: RawData = raw;
  let version = readSchemaVersion(data);

  if (version > CURRENT_SCHEMA_VERSION) {
    throw new MigrationError(
      `Os dados foram criados por uma versão mais recente do JobTrack (formato v${version}). Atualize a aplicação.`,
    );
  }
  while (version < CURRENT_SCHEMA_VERSION) {
    const migration = migrations[version];
    if (!migration)
      throw new MigrationError(`Não há migração disponível a partir da versão ${version}.`);
    data = migration(data);
    const nextVersion = readSchemaVersion(data);
    if (nextVersion <= version)
      throw new MigrationError(`A migração da versão ${version} não avançou o formato.`);
    version = nextVersion;
  }
  return data;
}
