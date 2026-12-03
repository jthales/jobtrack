import { CURRENT_SCHEMA_VERSION, DEFAULT_SETTINGS } from '../models';
import { isRecord, normalizeAppData, normalizeApplication, normalizeSettings } from './data-schema';

const NOW = '2026-12-01T12:00:00.000Z';
const T = '2026-11-01T12:00:00.000Z';

function rawDataset(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    updatedAt: T,
    companies: [
      { id: 'c1', name: 'Polvo', createdAt: T, updatedAt: T, website: 'javascript:alert(1)' },
      { id: 'c-bad', name: '   ' }, // skipped: no name
      'garbage', // skipped
    ],
    applications: [
      {
        id: 'a1',
        companyId: 'c1',
        jobTitle: 'Dev',
        jobUrl: 'javascript:alert(1)',
        trackingUrl: 'example.com/track',
        status: 'weird',
        salaryMin: '1000',
        techStack: 'Angular, RxJS',
        appliedAt: '2026-11-10T12:00:00.000Z',
        createdAt: T,
      },
      { id: 'a2', companyId: 'missing-co', jobTitle: 'QA', country: 'Portugal' }, // company recreated
      { id: 'a1', companyId: 'c1', jobTitle: 'Duplicate' }, // skipped: duplicate id
      { id: 'a3', companyId: 'c1' }, // skipped: no title
    ],
    contacts: [
      {
        id: 'k1',
        fullName: 'Ana',
        linkedinUrl: 'linkedin.com/in/ana',
        companyId: 'unknown-co',
        contactType: 'nope',
      },
    ],
    applicationContacts: [
      { id: 'l1', applicationId: 'a1', contactId: 'k1' },
      { id: 'l2', applicationId: 'a1', contactId: 'k1' }, // removed: duplicate pair
      { id: 'l3', applicationId: 'ghost', contactId: 'k1' }, // removed: dangling
    ],
    interactions: [
      {
        id: 'i1',
        type: 'message_sent',
        contactId: 'k1',
        applicationId: 'ghost',
        date: '2026-11-11',
      }, // detached
      { id: 'i2', type: 'bogus', contactId: 'k1' }, // skipped
      { id: 'i3', type: 'message_sent', contactId: 'ghost', applicationId: 'ghost' }, // removed
    ],
    followUps: [
      { id: 'f1', applicationId: 'a1', dueDate: '2026-12-01' },
      { id: 'f2', applicationId: 'a1' }, // skipped: no due date
    ],
    timelineEvents: [
      {
        id: 'e1',
        applicationId: 'a1',
        kind: 'created',
        date: '2026-11-10',
        title: 'x',
        toStatus: 'applied',
      },
      { id: 'e2', applicationId: 'ghost', kind: 'created' }, // removed: dangling
      { id: 'e3', applicationId: 'a1', kind: 'unknown' }, // skipped
    ],
    templates: [
      { id: 't1', name: 'T', body: 'Hi' },
      { id: 't2', name: 'Empty', body: '   ' }, // skipped
    ],
    settings: {
      followUpIntervals: [7, 3, 3, -1, 'x', 400],
      theme: 'neon',
      defaultFollowUpDays: 1000,
      staleThresholdDays: '10',
      candidateName: 42,
    },
  };
}

describe('data-schema', () => {
  it('detects plain records', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord('x')).toBe(false);
  });

  it('skips invalid records and repairs referential integrity', () => {
    const { data, skipped } = normalizeAppData(rawDataset(), NOW);

    // 8 invalid records + 4 dangling/duplicated references.
    expect(skipped).toBe(12);
    expect(data.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(data.updatedAt).toBe(T);

    expect(data.applications.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(data.companies.map((c) => c.id).sort()).toEqual(['c1', 'missing-co']);
    expect(data.companies.find((c) => c.id === 'missing-co')).toMatchObject({
      name: 'Empresa sem nome',
      country: 'Portugal',
    });
    expect(data.contacts[0].companyId).toBeNull();
    expect(data.applicationContacts.map((l) => l.id)).toEqual(['l1']);
    expect(data.interactions).toHaveLength(1);
    expect(data.interactions[0]).toMatchObject({ id: 'i1', applicationId: null, contactId: 'k1' });
    expect(data.followUps.map((f) => f.id)).toEqual(['f1']);
    expect(data.timelineEvents.map((e) => e.id)).toEqual(['e1']);
    expect(data.templates.map((t) => t.id)).toEqual(['t1']);
  });

  it('strips unsafe URLs and coerces field types', () => {
    const { data } = normalizeAppData(rawDataset(), NOW);
    const a1 = data.applications[0];
    expect(a1).toMatchObject({
      jobUrl: '',
      trackingUrl: 'https://example.com/track',
      status: 'saved',
      salaryMin: 1000,
      salaryMax: null,
      techStack: ['Angular', 'RxJS'],
      appliedAt: '2026-11-10',
      currency: 'BRL',
      priority: 'medium',
      archived: false,
    });
    expect(data.companies.find((c) => c.id === 'c1')?.website).toBe('');
    expect(data.contacts[0]).toMatchObject({
      linkedinUrl: 'https://linkedin.com/in/ana',
      contactType: 'recruiter',
      relationshipStatus: 'new',
    });

    const a2 = data.applications[1];
    expect(a2.createdAt).toBe(NOW);
    expect(a2.updatedAt).toBe(NOW);
    expect(a2.statusChangedAt).toBe(NOW);
  });

  it('rejects invalid identifiers and non-object records', () => {
    expect(normalizeApplication({ id: '', companyId: 'c', jobTitle: 'x' }, NOW)).toBeNull();
    expect(normalizeApplication({ id: 5, companyId: 'c', jobTitle: 'x' }, NOW)).toBeNull();
    expect(
      normalizeApplication({ id: 'x'.repeat(200), companyId: 'c', jobTitle: 'x' }, NOW),
    ).toBeNull();
    expect(normalizeApplication(null, NOW)).toBeNull();
    expect(
      normalizeApplication(
        { id: 'a', companyId: 'c', jobTitle: 'x', techStack: ['A', 1, 'B'] },
        NOW,
      )?.techStack,
    ).toEqual(['A', 'B']);
  });

  it('drops invalid calendar dates', () => {
    const app = normalizeApplication(
      { id: 'a', companyId: 'c', jobTitle: 'x', appliedAt: 'not-a-date' },
      NOW,
    );
    expect(app?.appliedAt).toBeNull();
  });

  it('drops impossible calendar dates such as 2026-02-30 instead of rolling them over to March', () => {
    const app = normalizeApplication(
      { id: 'a', companyId: 'c', jobTitle: 'x', appliedAt: '2026-02-30' },
      NOW,
    );
    expect(app?.appliedAt).toBeNull();
  });

  it('normalises settings with safe defaults', () => {
    expect(normalizeSettings(rawDataset()['settings'])).toEqual({
      ...DEFAULT_SETTINGS,
      followUpIntervals: [3, 7],
      theme: 'system',
      defaultFollowUpDays: 365,
      staleThresholdDays: 10,
      candidateName: '',
    });
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ theme: 'dark', inAppNotifications: false })).toMatchObject({
      theme: 'dark',
      inAppNotifications: false,
    });
  });

  it('accepts an empty payload', () => {
    const { data, skipped } = normalizeAppData({}, NOW);
    expect(skipped).toBe(0);
    expect(data.applications).toEqual([]);
    expect(data.templates).toEqual([]);
    expect(data.updatedAt).toBe(NOW);
    expect(data.settings).toEqual(DEFAULT_SETTINGS);
  });
});
