import { normalizeAppData } from '../persistence/data-schema';
import { generateId } from '../utils/id.utils';
import { computeDashboardStats } from './stats';
import { buildSampleData } from './sample-data';

describe('sample-data', () => {
  const today = '2026-12-01';

  it('builds a consistent dataset that passes validation untouched', () => {
    let seq = 0;
    const data = buildSampleData(today, () => `id-${++seq}`);
    const { data: normalized, skipped } = normalizeAppData(
      data as unknown as Record<string, unknown>,
    );
    expect(skipped).toBe(0);
    expect(normalized).toEqual(data);
  });

  it('contains the main example with two linked contacts', () => {
    const data = buildSampleData(today);
    const polvo = data.companies.find((c) => c.name === 'Polvo Labs');
    const app = data.applications.find((a) => a.companyId === polvo?.id);
    expect(app?.jobTitle).toBe('Senior Software Engineer — Plataforma Web');
    expect(app?.status).toBe('screening');

    const contactIds = data.applicationContacts
      .filter((l) => l.applicationId === app?.id)
      .map((l) => l.contactId);
    const names = data.contacts
      .filter((c) => contactIds.includes(c.id))
      .map((c) => c.fullName)
      .sort();
    expect(names).toEqual(['Rafael Moura', 'Sophie-Anne']);

    const sophieFollowUp = data.followUps.find((f) => f.dueDate === today && !f.completedAt);
    expect(sophieFollowUp?.applicationId).toBe(app?.id);
  });

  it('produces unique ids, default templates and meaningful statistics', () => {
    const data = buildSampleData(today, generateId);
    const ids = [
      ...data.applications,
      ...data.companies,
      ...data.contacts,
      ...data.applicationContacts,
      ...data.interactions,
      ...data.followUps,
      ...data.timelineEvents,
      ...data.templates,
    ].map((entity) => entity.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(data.templates).toHaveLength(16);
    expect(data.settings.candidateName).toBe('Alex Rocha');

    const stats = computeDashboardStats(data, today);
    expect(stats.total).toBe(data.applications.length);
    expect(stats.total).toBeGreaterThanOrEqual(6);
    expect(stats.offers).toBeGreaterThanOrEqual(1);
    expect(stats.rejected).toBeGreaterThanOrEqual(1);
    expect(stats.followUpsDueToday + stats.followUpsOverdue).toBeGreaterThanOrEqual(1);
  });
});
