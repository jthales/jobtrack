import { upsertApplication } from '../domain/application.ops';
import { upsertContact } from '../domain/contact.ops';
import { createEmptyData, OpContext } from '../domain/op-context';
import { buildSampleData } from '../domain/sample-data';
import { AppData, ApplicationInput, ContactInput, CURRENT_SCHEMA_VERSION } from '../models';
import { normalizeText } from '../utils/text.utils';
import {
  BackupError,
  createBackup,
  MAX_BACKUP_SIZE_BYTES,
  mergeAppData,
  parseBackup,
} from './backup';

let seq = 0;
const newId = () => `id-${++seq}`;
const ctxAt = (today: string): OpContext => ({ now: `${today}T12:00:00.000Z`, today, newId });
const NOW = '2026-12-01T12:00:00.000Z';

function appInput(overrides: Partial<ApplicationInput> = {}): ApplicationInput {
  return {
    companyName: 'Polvo',
    jobTitle: 'Senior Engineer',
    jobUrl: '',
    description: '',
    location: '',
    country: 'Brasil',
    workModel: 'remote',
    contractType: 'pj',
    salaryMin: null,
    salaryMax: null,
    currency: 'BRL',
    techStack: [],
    seniority: 'senior',
    appliedAt: '2026-11-01',
    platform: 'linkedin',
    platformOther: '',
    trackingUrl: '',
    status: 'applied',
    resumeVersion: '',
    notes: '',
    priority: 'medium',
    lastInteractionAt: null,
    nextFollowUpAt: null,
    ...overrides,
  };
}

function contactInput(overrides: Partial<ContactInput> = {}): ContactInput {
  return {
    fullName: 'Rafael Moura',
    companyName: 'Polvo',
    jobTitle: '',
    contactType: 'recruiter',
    linkedinUrl: '',
    email: '',
    whatsapp: '',
    country: '',
    notes: '',
    firstContactAt: null,
    lastInteractionAt: null,
    relationshipStatus: 'new',
    ...overrides,
  };
}

const clone = (data: AppData): AppData => JSON.parse(JSON.stringify(data)) as AppData;

function counts(data: AppData) {
  return {
    applications: data.applications.length,
    companies: data.companies.length,
    contacts: data.contacts.length,
    applicationContacts: data.applicationContacts.length,
    interactions: data.interactions.length,
    followUps: data.followUps.length,
    timelineEvents: data.timelineEvents.length,
    templates: data.templates.length,
  };
}

describe('backup', () => {
  beforeEach(() => {
    seq = 0;
  });

  describe('parseBackup', () => {
    it('round-trips an exported backup', () => {
      const data = buildSampleData('2026-12-01', newId);
      const backup = createBackup(data, NOW);
      expect(backup).toMatchObject({
        app: 'jobtrack',
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportedAt: NOW,
      });

      const parsed = parseBackup(JSON.stringify(backup));
      expect(parsed.exportedAt).toBe(NOW);
      expect(parsed.skipped).toBe(0);
      expect(parsed.data).toEqual(data);
      expect(parsed.summary).toEqual({
        applications: data.applications.length,
        contacts: data.contacts.length,
        interactions: data.interactions.length,
        followUps: data.followUps.length,
        templates: data.templates.length,
      });
    });

    it('accepts a bare dataset without envelope', () => {
      const parsed = parseBackup(
        JSON.stringify({
          applications: [{ id: 'a1', companyId: 'c1', jobTitle: 'Dev' }],
          companies: [{ id: 'c1', name: 'Polvo' }],
        }),
      );
      expect(parsed.exportedAt).toBeNull();
      expect(parsed.summary.applications).toBe(1);
      expect(parsed.data.companies[0].name).toBe('Polvo');
    });

    it('rejects invalid files with clear messages', () => {
      const cases: [string, RegExp][] = [
        ['not json', /JSON válido/],
        ['[]', /Estrutura do backup inválida/],
        ['"text"', /Estrutura do backup inválida/],
        [
          JSON.stringify({ app: 'other', data: { applications: [] } }),
          /não é um backup do JobTrack/,
        ],
        [JSON.stringify({ app: 'jobtrack', data: 5 }), /Estrutura do backup inválida/],
        [JSON.stringify({ foo: 1 }), /Nenhum dado do JobTrack/],
        [JSON.stringify({ applications: [], contacts: 'x' }), /"contacts" deveria ser uma lista/],
        [
          JSON.stringify({ app: 'jobtrack', schemaVersion: 99, data: { applications: [] } }),
          /mais recente/,
        ],
      ];
      for (const [text, message] of cases) {
        expect(() => parseBackup(text)).toThrow(BackupError);
        expect(() => parseBackup(text)).toThrow(message);
      }
    });

    it('rejects files above the size limit', () => {
      expect(() => parseBackup(' '.repeat(MAX_BACKUP_SIZE_BYTES + 1))).toThrow(/muito grande/);
    });

    it('uses the envelope schemaVersion when data has none (and migrates v0)', () => {
      const parsed = parseBackup(
        JSON.stringify({ app: 'jobtrack', data: { applications: [], companies: [] } }),
      );
      expect(parsed.data.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    });
  });

  describe('mergeAppData', () => {
    it('is idempotent when importing the same data twice', () => {
      const data = buildSampleData('2026-12-01', newId);
      const merged = mergeAppData(data, clone(data), NOW);
      expect(counts(merged)).toEqual(counts(data));
      const twice = mergeAppData(merged, clone(data), NOW);
      expect(counts(twice)).toEqual(counts(data));
      expect(merged.updatedAt).toBe(NOW);
    });

    it('keeps the most recently updated version of each record', () => {
      const data = buildSampleData('2026-12-01', newId);
      const newer = clone(data);
      newer.applications[0] = {
        ...newer.applications[0],
        jobTitle: 'Updated',
        updatedAt: '2099-01-01T00:00:00.000Z',
      };
      expect(mergeAppData(data, newer, NOW).applications[0].jobTitle).toBe('Updated');

      const older = clone(data);
      older.applications[0] = {
        ...older.applications[0],
        jobTitle: 'Old',
        updatedAt: '2000-01-01T00:00:00.000Z',
      };
      expect(mergeAppData(data, older, NOW).applications[0].jobTitle).toBe(
        data.applications[0].jobTitle,
      );
    });

    it('adds new records and keeps current settings', () => {
      let current = createEmptyData(NOW);
      current = upsertApplication(
        current,
        appInput({ companyName: 'Alpha' }),
        ctxAt('2026-11-01'),
      ).data;
      current = { ...current, settings: { ...current.settings, candidateName: 'Current' } };

      let incoming = createEmptyData(NOW);
      incoming = upsertApplication(
        incoming,
        appInput({ companyName: 'Beta' }),
        ctxAt('2026-11-02'),
      ).data;
      incoming = { ...incoming, settings: { ...incoming.settings, candidateName: 'Incoming' } };

      const merged = mergeAppData(current, incoming, NOW);
      expect(merged.applications).toHaveLength(2);
      expect(merged.companies).toHaveLength(2);
      expect(merged.settings.candidateName).toBe('Current');
    });

    it('re-points incoming references to existing companies with the same name', () => {
      let current = createEmptyData(NOW);
      const currentApp = upsertApplication(
        current,
        appInput({ companyName: 'Polvo' }),
        ctxAt('2026-11-01'),
      );
      current = currentApp.data;

      let incoming = createEmptyData(NOW);
      const incomingApp = upsertApplication(
        incoming,
        appInput({ companyName: 'PÓLVO', jobTitle: 'Mobile' }),
        ctxAt('2026-11-02'),
      );
      incoming = incomingApp.data;
      incoming = upsertContact(
        incoming,
        contactInput({ companyName: 'Polvo' }),
        ctxAt('2026-11-02'),
      ).data;
      expect(incoming.companies[0].id).not.toBe(current.companies[0].id);

      const merged = mergeAppData(current, incoming, NOW);
      expect(merged.companies.filter((c) => normalizeText(c.name) === 'polvo')).toHaveLength(1);
      expect(merged.applications.find((a) => a.id === incomingApp.value.id)?.companyId).toBe(
        currentApp.value.companyId,
      );
      expect(merged.contacts[0].companyId).toBe(currentApp.value.companyId);
    });

    it('removes duplicated links pointing to the same application/contact pair', () => {
      const data = buildSampleData('2026-12-01', newId);
      const incoming = clone(data);
      const link = incoming.applicationContacts[0];
      incoming.applicationContacts = [{ ...link, id: 'another-link-id' }];
      const merged = mergeAppData(data, incoming, NOW);
      const pairs = merged.applicationContacts.map((l) => `${l.applicationId}|${l.contactId}`);
      expect(new Set(pairs).size).toBe(pairs.length);
      expect(merged.applicationContacts).toHaveLength(data.applicationContacts.length);
    });
  });
});
