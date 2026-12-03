import { AppData, ApplicationInput, ContactInput, CURRENT_SCHEMA_VERSION } from '../models';
import { upsertApplication } from './application.ops';
import { findCompanyByName, pruneCompanies, resolveCompany } from './company.ops';
import { deleteContact, toContactInput, upsertContact } from './contact.ops';
import { recordInteraction, scheduleFollowUp } from './follow-up.ops';
import { isLinked, linkContact, unlinkContact } from './link.ops';
import { createEmptyData, createOpContext, OpContext, replaceById } from './op-context';
import { buildApplicationTimeline } from './timeline.ops';

let seq = 0;
const ctxAt = (today: string, time = '12:00:00'): OpContext => ({
  now: `${today}T${time}.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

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
    appliedAt: null,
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
    fullName: 'Sophie-Anne',
    companyName: '',
    jobTitle: 'Talent Acquisition',
    contactType: 'talent_acquisition',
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

const empty = (): AppData => createEmptyData('2026-11-01T12:00:00.000Z');

describe('contact.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('creates a contact, normalises fields and links it to an application', () => {
    const app = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
    const { data, value } = upsertContact(
      app.data,
      contactInput({
        fullName: '  Sophie-Anne ',
        companyName: 'polvo',
        linkedinUrl: 'linkedin.com/in/mj',
        email: ' mj@example.com ',
      }),
      ctxAt('2026-11-02'),
      undefined,
      app.value.id,
    );
    expect(value).toMatchObject({
      fullName: 'Sophie-Anne',
      companyId: app.value.companyId,
      linkedinUrl: 'https://linkedin.com/in/mj',
      email: 'mj@example.com',
      contactType: 'talent_acquisition',
    });
    expect(value).not.toHaveProperty('companyName');
    expect(data.companies).toHaveLength(1);
    expect(isLinked(data, app.value.id, value.id)).toBe(true);
    expect(data.timelineEvents.at(-1)).toMatchObject({
      kind: 'contact_linked',
      contactId: value.id,
      title: 'Contato vinculado: Sophie-Anne',
    });
  });

  it('allows contacts without company and updates existing ones', () => {
    const created = upsertContact(empty(), contactInput(), ctxAt('2026-11-01'));
    expect(created.value.companyId).toBeNull();
    expect(created.data.companies).toHaveLength(0);

    const ctx = ctxAt('2026-11-05');
    const updated = upsertContact(
      created.data,
      {
        ...toContactInput(created.data, created.value),
        fullName: 'Sophie Anne Laurent',
        companyName: 'Polvo',
      },
      ctx,
      created.value.id,
    );
    expect(updated.data.contacts).toHaveLength(1);
    expect(updated.value).toMatchObject({
      id: created.value.id,
      createdAt: created.value.createdAt,
      updatedAt: ctx.now,
      fullName: 'Sophie Anne Laurent',
    });
    expect(toContactInput(updated.data, updated.value).companyName).toBe('Polvo');
  });

  it('validates the name', () => {
    expect(() =>
      upsertContact(empty(), contactInput({ fullName: '  ' }), ctxAt('2026-11-01')),
    ).toThrow('Informe o nome do contato.');
  });

  it('reuses one contact across several applications', () => {
    let data = empty();
    const a1 = upsertApplication(data, appInput({ jobTitle: 'Web' }), ctxAt('2026-11-01'));
    data = a1.data;
    const a2 = upsertApplication(data, appInput({ jobTitle: 'Mobile' }), ctxAt('2026-11-01'));
    data = a2.data;
    const contact = upsertContact(
      data,
      contactInput(),
      ctxAt('2026-11-01'),
      undefined,
      a1.value.id,
    );
    data = linkContact(contact.data, a2.value.id, contact.value.id, ctxAt('2026-11-02'));
    expect(data.applicationContacts.filter((l) => l.contactId === contact.value.id)).toHaveLength(
      2,
    );
  });

  it('deletes a contact keeping application timeline interactions', () => {
    const app = upsertApplication(empty(), appInput({ companyName: 'Polvo' }), ctxAt('2026-11-01'));
    const appId = app.value.id;
    const created = upsertContact(
      app.data,
      contactInput({ companyName: 'Solo Contact Co' }),
      ctxAt('2026-11-01'),
      undefined,
      appId,
    );
    const contactId = created.value.id;
    let data = created.data;
    data = recordInteraction(
      data,
      {
        contactId,
        applicationId: appId,
        type: 'message_sent',
        date: '2026-11-02',
        notes: 'app',
        nextFollowUp: null,
      },
      ctxAt('2026-11-02'),
    ).data;
    data = recordInteraction(
      data,
      {
        contactId,
        applicationId: null,
        type: 'connection_sent',
        date: '2026-11-02',
        notes: 'solo',
        nextFollowUp: null,
      },
      ctxAt('2026-11-02'),
    ).data;
    data = scheduleFollowUp(
      data,
      { applicationId: null, contactId, dueDate: '2026-11-10', note: '' },
      ctxAt('2026-11-02'),
    ).data;
    data = scheduleFollowUp(
      data,
      { applicationId: appId, contactId, dueDate: '2026-11-11', note: '' },
      ctxAt('2026-11-02'),
    ).data;

    const next = deleteContact(data, contactId);

    expect(next.contacts).toHaveLength(0);
    expect(next.applicationContacts).toHaveLength(0);
    expect(next.interactions).toHaveLength(1);
    expect(next.interactions[0]).toMatchObject({
      contactId: null,
      applicationId: appId,
      notes: 'app',
    });
    expect(next.followUps).toHaveLength(1);
    expect(next.followUps[0]).toMatchObject({
      contactId: null,
      applicationId: appId,
      dueDate: '2026-11-11',
    });
    expect(next.companies.map((c) => c.name)).toEqual(['Polvo']);

    const timeline = buildApplicationTimeline(next.timelineEvents, next.interactions, appId);
    expect(timeline.some((item) => item.source === 'interaction' && item.notes === 'app')).toBe(
      true,
    );
  });
});

describe('link.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('links idempotently and ignores unknown entities', () => {
    const app = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
    const contact = upsertContact(app.data, contactInput(), ctxAt('2026-11-01'));
    const linked = linkContact(contact.data, app.value.id, contact.value.id, ctxAt('2026-11-02'));
    expect(linked.applicationContacts).toHaveLength(1);
    expect(linkContact(linked, app.value.id, contact.value.id, ctxAt('2026-11-03'))).toBe(linked);
    expect(linkContact(contact.data, 'missing', contact.value.id, ctxAt('2026-11-03'))).toBe(
      contact.data,
    );
    expect(linkContact(contact.data, app.value.id, 'missing', ctxAt('2026-11-03'))).toBe(
      contact.data,
    );
  });

  it('unlinks with a timeline event', () => {
    const app = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
    const contact = upsertContact(
      app.data,
      contactInput(),
      ctxAt('2026-11-01'),
      undefined,
      app.value.id,
    );
    const next = unlinkContact(contact.data, app.value.id, contact.value.id, ctxAt('2026-11-04'));
    expect(isLinked(next, app.value.id, contact.value.id)).toBe(false);
    expect(next.timelineEvents.at(-1)).toMatchObject({
      kind: 'contact_unlinked',
      title: 'Contato desvinculado: Sophie-Anne',
      date: '2026-11-04',
    });
    expect(unlinkContact(next, app.value.id, contact.value.id, ctxAt('2026-11-05'))).toBe(next);
  });
});

describe('company.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('finds companies ignoring case and accents', () => {
    const { data } = resolveCompany(empty(), 'São Paulo Tech', ctxAt('2026-11-01'));
    expect(findCompanyByName(data.companies, 'sao paulo tech')?.name).toBe('São Paulo Tech');
    expect(findCompanyByName(data.companies, '')).toBeUndefined();
  });

  it('resolves, creates and prunes companies', () => {
    const base = empty();
    expect(resolveCompany(base, '   ', ctxAt('2026-11-01'))).toEqual({
      data: base,
      companyId: null,
    });

    const created = resolveCompany(base, ' Polvo ', ctxAt('2026-11-01'), { country: 'EUA' });
    expect(created.data.companies[0]).toMatchObject({
      id: created.companyId,
      name: 'Polvo',
      country: 'EUA',
    });

    const again = resolveCompany(created.data, 'POLVO', ctxAt('2026-11-02'));
    expect(again.data).toBe(created.data);
    expect(again.companyId).toBe(created.companyId);

    // Unreferenced company is pruned; pruning a clean dataset returns the same reference.
    expect(pruneCompanies(created.data).companies).toHaveLength(0);
    expect(pruneCompanies(base)).toBe(base);
  });
});

describe('op-context', () => {
  it('creates empty data with independent default settings', () => {
    const a = createEmptyData('2026-11-01T00:00:00.000Z');
    const b = createEmptyData();
    a.settings.followUpIntervals.push(30);
    expect(b.settings.followUpIntervals).toEqual([3, 7, 14]);
    expect(a.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(a.updatedAt).toBe('2026-11-01T00:00:00.000Z');
  });

  it('creates contexts from a date', () => {
    const ctx = createOpContext(new Date(2026, 11, 1, 15, 30));
    expect(ctx.today).toBe('2026-12-01');
    expect(ctx.newId()).not.toBe(ctx.newId());
  });

  it('replaces items by id', () => {
    const list = [
      { id: 'a', createdAt: '', updatedAt: '', n: 1 },
      { id: 'b', createdAt: '', updatedAt: '', n: 2 },
    ];
    expect(replaceById(list, 'b', (item) => ({ ...item, n: 3 })).map((i) => i.n)).toEqual([1, 3]);
  });
});
