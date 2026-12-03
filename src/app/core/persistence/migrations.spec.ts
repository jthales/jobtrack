import { DEFAULT_TEMPLATES } from '../domain/templates';
import { CURRENT_SCHEMA_VERSION } from '../models';
import { V3_DEFAULT_TEMPLATE_BODIES } from './legacy-templates';
import { migrateData, MigrationError, MIGRATIONS, readSchemaVersion } from './migrations';

describe('migrations', () => {
  it('upgrades unversioned data (v0) to the current version', () => {
    const migrated = migrateData({ applications: [] });
    expect(migrated['schemaVersion']).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated['applications']).toEqual([]);
  });

  it('returns current-version data untouched', () => {
    const raw = { schemaVersion: CURRENT_SCHEMA_VERSION, applications: [] };
    expect(migrateData(raw)).toBe(raw);
  });

  it('rejects data from a newer app version', () => {
    expect(() => migrateData({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(
      MigrationError,
    );
    expect(() => migrateData({ schemaVersion: 99 })).toThrow(/mais recente/);
  });

  it('rejects non-object payloads', () => {
    expect(() => migrateData([])).toThrow(MigrationError);
    expect(() => migrateData(null)).toThrow(MigrationError);
    expect(() => migrateData('data')).toThrow(MigrationError);
  });

  it('fails when a migration step is missing or does not advance', () => {
    expect(() => migrateData({ schemaVersion: 0 }, {})).toThrow(/Não há migração/);
    expect(() => migrateData({}, { 0: (data) => data })).toThrow(/não avançou/);
  });

  it('runs chained migrations in order', () => {
    const calls: number[] = [];
    const versions = [...Array(CURRENT_SCHEMA_VERSION).keys()];
    const migrations = Object.fromEntries(
      versions.map((version) => [
        version,
        (data: Record<string, unknown>) => {
          calls.push(version);
          return { ...data, schemaVersion: version + 1, [`step${version}`]: true };
        },
      ]),
    );
    const migrated = migrateData({ legacy: true }, migrations);
    expect(calls).toEqual(versions);
    expect(migrated).toMatchObject({
      legacy: true,
      step0: true,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    expect(Object.keys(MIGRATIONS).map(Number)).toEqual(versions);
  });

  it('v1 → v2 derives the outreach status of each application contact', () => {
    const migrated = MIGRATIONS[1]({
      schemaVersion: 1,
      contacts: [
        { id: 'c1', relationshipStatus: 'responsive' },
        { id: 'c2', relationshipStatus: 'connected' },
        { id: 'c3', relationshipStatus: 'new' },
      ],
      applicationContacts: [
        { id: 'l1', applicationId: 'a1', contactId: 'c1' },
        { id: 'l2', applicationId: 'a1', contactId: 'c2' },
        { id: 'l3', applicationId: 'a1', contactId: 'c3' },
        { id: 'l4', applicationId: 'a2', contactId: 'c1', outreachStatus: 'resume_sent' },
      ],
      interactions: [
        { type: 'connection_sent', applicationId: 'a1', contactId: 'c1', date: '2026-11-01' },
        { type: 'response_received', applicationId: 'a1', contactId: 'c1', date: '2026-11-05' },
        { type: 'message_sent', applicationId: 'a1', contactId: 'c1', date: '2026-11-03' },
        { type: 'no_response', applicationId: 'a1', contactId: 'c1', date: '2026-11-09' },
        { type: 'message_sent', applicationId: null, contactId: 'c3', date: '2026-11-09' },
      ],
    });

    expect(migrated['schemaVersion']).toBe(2);
    expect(migrated['applicationContacts']).toEqual([
      {
        id: 'l1',
        applicationId: 'a1',
        contactId: 'c1',
        outreachStatus: 'replied',
        outreachUpdatedAt: '2026-11-05',
      },
      {
        id: 'l2',
        applicationId: 'a1',
        contactId: 'c2',
        outreachStatus: 'invite_accepted',
        outreachUpdatedAt: null,
      },
      {
        id: 'l3',
        applicationId: 'a1',
        contactId: 'c3',
        outreachStatus: 'to_contact',
        outreachUpdatedAt: null,
      },
      { id: 'l4', applicationId: 'a2', contactId: 'c1', outreachStatus: 'resume_sent' },
    ]);
  });

  it('v3 → v4 updates built-in templates the user never edited and keeps edited ones', () => {
    const untouchedId = 'default-first_message-pt';
    const editedId = 'default-linkedin_connection-en';
    const migrated = MIGRATIONS[3]({
      schemaVersion: 3,
      templates: [
        {
          id: untouchedId,
          isDefault: true,
          name: 'Primeira mensagem',
          body: V3_DEFAULT_TEMPLATE_BODIES[untouchedId],
          updatedAt: '2026-11-01T00:00:00.000Z',
        },
        { id: editedId, isDefault: true, name: 'Connection request', body: 'My own text' },
        { id: 'custom-1', isDefault: false, name: 'Mine', body: 'Hello {{recruiterName}}' },
      ],
    });
    const templates = migrated['templates'] as Record<string, unknown>[];
    const current = DEFAULT_TEMPLATES.find(
      (t) => t.category === 'first_message' && t.language === 'pt',
    );

    expect(migrated['schemaVersion']).toBe(4);
    expect(templates[0]).toMatchObject({
      id: untouchedId,
      body: current?.body,
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    expect(templates[0]['body']).toContain('{{candidateSummary}}');
    expect(templates[1]['body']).toBe('My own text');
    expect(templates[2]['body']).toBe('Hello {{recruiterName}}');
    expect(Object.keys(V3_DEFAULT_TEMPLATE_BODIES)).toHaveLength(16);
  });

  it('reads schema versions defensively', () => {
    expect(readSchemaVersion({ schemaVersion: 1 })).toBe(1);
    expect(readSchemaVersion({ schemaVersion: -1 })).toBe(0);
    expect(readSchemaVersion({ schemaVersion: 1.5 })).toBe(0);
    expect(readSchemaVersion({ schemaVersion: '1' })).toBe(0);
    expect(readSchemaVersion({})).toBe(0);
  });
});
