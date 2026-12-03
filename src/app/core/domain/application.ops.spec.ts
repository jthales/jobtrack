import { AppData, ApplicationInput, ContactInput } from '../models';
import {
  changeApplicationStatus,
  deleteApplication,
  duplicateApplication,
  findApplicationFollowUp,
  lastActivityDate,
  nextFollowUpFor,
  setApplicationArchived,
  setApplicationPriority,
  toApplicationInput,
  upsertApplication,
} from './application.ops';
import { upsertContact } from './contact.ops';
import { completeFollowUp, recordInteraction, scheduleFollowUp } from './follow-up.ops';
import { createEmptyData, OpContext } from './op-context';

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
    fullName: 'Rafael Moura',
    companyName: '',
    jobTitle: 'Recruiter',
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

const empty = (): AppData => createEmptyData('2026-11-01T12:00:00.000Z');

describe('application.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  describe('upsertApplication (create)', () => {
    it('creates the company, sanitises input and records a "created" event', () => {
      const ctx = ctxAt('2026-11-20');
      const { data, value } = upsertApplication(
        empty(),
        appInput({
          companyName: '  Polvo ',
          jobTitle: ' Senior Engineer ',
          jobUrl: 'example.com/job',
          currency: 'usd',
          techStack: ['Angular', 'angular', ' RxJS '],
          platformOther: 'should be cleared',
          appliedAt: '2026-11-18',
        }),
        ctx,
      );

      expect(data.companies).toHaveLength(1);
      expect(data.companies[0].name).toBe('Polvo');
      expect(value).toMatchObject({
        companyId: data.companies[0].id,
        jobTitle: 'Senior Engineer',
        jobUrl: 'https://example.com/job',
        currency: 'USD',
        techStack: ['Angular', 'RxJS'],
        platformOther: '',
        status: 'applied',
        appliedAt: '2026-11-18',
        statusChangedAt: ctx.now,
        createdAt: ctx.now,
        firstResponseAt: null,
        archived: false,
        archivedAt: null,
      });
      expect(value).not.toHaveProperty('companyName');
      expect(value).not.toHaveProperty('nextFollowUpAt');

      expect(data.timelineEvents).toHaveLength(1);
      expect(data.timelineEvents[0]).toMatchObject({
        applicationId: value.id,
        kind: 'created',
        date: '2026-11-18',
        title: 'Candidatura enviada',
        toStatus: 'applied',
      });
    });

    it('keeps "other" platform names', () => {
      const { value } = upsertApplication(
        empty(),
        appInput({ platform: 'other', platformOther: '  Remote OK ' }),
        ctxAt('2026-11-20'),
      );
      expect(value.platformOther).toBe('Remote OK');
    });

    it('reuses an existing company (case and accent insensitive)', () => {
      let data = upsertApplication(
        empty(),
        appInput({ companyName: 'Polvo' }),
        ctxAt('2026-11-01'),
      ).data;
      const second = upsertApplication(
        data,
        appInput({ companyName: 'PÓLVO', jobTitle: 'Staff' }),
        ctxAt('2026-11-02'),
      );
      data = second.data;
      expect(data.companies).toHaveLength(1);
      expect(data.applications).toHaveLength(2);
      expect(new Set(data.applications.map((a) => a.companyId)).size).toBe(1);
    });

    it('defaults appliedAt only when the status is not "saved"', () => {
      const saved = upsertApplication(empty(), appInput({ status: 'saved' }), ctxAt('2026-11-20'));
      expect(saved.value.appliedAt).toBeNull();
      expect(saved.data.timelineEvents[0]).toMatchObject({
        title: 'Vaga salva',
        date: '2026-11-20',
        toStatus: 'saved',
      });

      const screening = upsertApplication(
        empty(),
        appInput({ status: 'screening' }),
        ctxAt('2026-11-20'),
      );
      expect(screening.value.appliedAt).toBe('2026-11-20');
      expect(screening.data.timelineEvents[0].title).toBe('Candidatura cadastrada em "Seleção"');
    });

    it('creates the application-level follow-up from nextFollowUpAt', () => {
      const { data, value } = upsertApplication(
        empty(),
        appInput({ nextFollowUpAt: '2026-12-05' }),
        ctxAt('2026-11-20'),
      );
      expect(data.followUps).toHaveLength(1);
      expect(data.followUps[0]).toMatchObject({
        applicationId: value.id,
        contactId: null,
        dueDate: '2026-12-05',
      });
      expect(data.timelineEvents.map((e) => e.kind)).toEqual(['created', 'follow_up_scheduled']);
    });

    it('validates required fields', () => {
      expect(() =>
        upsertApplication(empty(), appInput({ companyName: '  ' }), ctxAt('2026-11-20')),
      ).toThrow('Informe o nome da empresa.');
      expect(() =>
        upsertApplication(empty(), appInput({ jobTitle: '' }), ctxAt('2026-11-20')),
      ).toThrow('Informe o cargo.');
    });
  });

  describe('upsertApplication (update)', () => {
    it('records status changes with from/to, statusChangedAt and first response', () => {
      const created = upsertApplication(
        empty(),
        appInput({ appliedAt: '2026-11-01' }),
        ctxAt('2026-11-01'),
      );
      const ctx = ctxAt('2026-11-10');
      const input = {
        ...toApplicationInput(created.data, created.value),
        status: 'screening' as const,
      };
      const { data, value } = upsertApplication(created.data, input, ctx, created.value.id);

      expect(value.id).toBe(created.value.id);
      expect(value.createdAt).toBe(created.value.createdAt);
      expect(value).toMatchObject({
        status: 'screening',
        statusChangedAt: ctx.now,
        updatedAt: ctx.now,
        firstResponseAt: '2026-11-10',
        appliedAt: '2026-11-01',
      });
      const change = data.timelineEvents.find((e) => e.kind === 'status_change');
      expect(change).toMatchObject({
        fromStatus: 'applied',
        toStatus: 'screening',
        date: '2026-11-10',
        title: 'Candidatura enviada → Seleção',
      });
    });

    it('does not record status events when the status is unchanged', () => {
      const created = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
      const input = { ...toApplicationInput(created.data, created.value), notes: 'nova nota' };
      const { data, value } = upsertApplication(
        created.data,
        input,
        ctxAt('2026-11-05'),
        created.value.id,
      );
      expect(value.notes).toBe('nova nota');
      expect(value.statusChangedAt).toBe(created.value.statusChangedAt);
      expect(data.timelineEvents.filter((e) => e.kind === 'status_change')).toHaveLength(0);
    });

    it('sets appliedAt when moving from saved to applied', () => {
      const created = upsertApplication(
        empty(),
        appInput({ status: 'saved' }),
        ctxAt('2026-11-01'),
      );
      const input = {
        ...toApplicationInput(created.data, created.value),
        status: 'applied' as const,
      };
      const { value } = upsertApplication(
        created.data,
        input,
        ctxAt('2026-11-07'),
        created.value.id,
      );
      expect(value.appliedAt).toBe('2026-11-07');
      expect(value.firstResponseAt).toBeNull();
    });

    it('updates or removes the application-level follow-up', () => {
      const created = upsertApplication(
        empty(),
        appInput({ nextFollowUpAt: '2026-12-05' }),
        ctxAt('2026-11-20'),
      );
      const id = created.value.id;
      const originalFollowUp = created.data.followUps[0];

      // A contact follow-up of the same application must never be touched by the form field.
      let data = upsertContact(
        created.data,
        contactInput(),
        ctxAt('2026-11-20'),
        undefined,
        id,
      ).data;
      const contactId = data.contacts[0].id;
      data = scheduleFollowUp(
        data,
        { applicationId: id, contactId, dueDate: '2026-12-01', note: '' },
        ctxAt('2026-11-20'),
      ).data;

      const app = data.applications[0];
      expect(toApplicationInput(data, app).nextFollowUpAt).toBe('2026-12-05');

      data = upsertApplication(
        data,
        { ...toApplicationInput(data, app), nextFollowUpAt: '2026-12-10' },
        ctxAt('2026-11-21'),
        id,
      ).data;
      const appLevel = findApplicationFollowUp(data, id);
      expect(appLevel?.id).toBe(originalFollowUp.id);
      expect(appLevel?.dueDate).toBe('2026-12-10');
      expect(data.followUps.filter((f) => !f.contactId)).toHaveLength(1);

      data = upsertApplication(
        data,
        { ...toApplicationInput(data, app), nextFollowUpAt: null },
        ctxAt('2026-11-22'),
        id,
      ).data;
      expect(findApplicationFollowUp(data, id)).toBeUndefined();
      expect(data.followUps).toHaveLength(1);
      expect(data.followUps[0].contactId).toBe(contactId);
    });

    it('prunes the previous company when an application is moved to another company', () => {
      const created = upsertApplication(
        empty(),
        appInput({ companyName: 'Alpha' }),
        ctxAt('2026-11-01'),
      );
      const input = { ...toApplicationInput(created.data, created.value), companyName: 'Beta' };
      const { data } = upsertApplication(
        created.data,
        input,
        ctxAt('2026-11-02'),
        created.value.id,
      );
      expect(data.companies.map((c) => c.name)).toEqual(['Beta']);
    });
  });

  describe('changeApplicationStatus', () => {
    it('returns the same reference for unchanged status or unknown ids', () => {
      const { data, value } = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
      expect(changeApplicationStatus(data, value.id, 'applied', ctxAt('2026-11-02'))).toBe(data);
      expect(changeApplicationStatus(data, 'missing', 'offer', ctxAt('2026-11-02'))).toBe(data);
    });

    it('applies status side effects and stores notes on the event', () => {
      const saved = upsertApplication(empty(), appInput({ status: 'saved' }), ctxAt('2026-11-01'));
      let data = changeApplicationStatus(
        saved.data,
        saved.value.id,
        'applied',
        ctxAt('2026-11-03'),
        'enviei hoje',
      );
      expect(data.applications[0]).toMatchObject({
        status: 'applied',
        appliedAt: '2026-11-03',
        firstResponseAt: null,
      });
      expect(data.timelineEvents.at(-1)).toMatchObject({
        kind: 'status_change',
        fromStatus: 'saved',
        toStatus: 'applied',
        notes: 'enviei hoje',
      });

      const rejected = changeApplicationStatus(
        data,
        saved.value.id,
        'rejected',
        ctxAt('2026-11-05'),
      );
      expect(rejected.applications[0].firstResponseAt).toBeNull();

      data = changeApplicationStatus(data, saved.value.id, 'offer', ctxAt('2026-11-09'));
      expect(data.applications[0].firstResponseAt).toBe('2026-11-09');
      data = changeApplicationStatus(data, saved.value.id, 'hired', ctxAt('2026-11-12'));
      expect(data.applications[0].firstResponseAt).toBe('2026-11-09');
    });
  });

  describe('duplicateApplication', () => {
    it('copies the application as a new saved opportunity with its contact links', () => {
      const created = upsertApplication(
        empty(),
        appInput({ appliedAt: '2026-11-01', techStack: ['Angular'] }),
        ctxAt('2026-11-01'),
      );
      let data = upsertContact(
        created.data,
        contactInput(),
        ctxAt('2026-11-01'),
        undefined,
        created.value.id,
      ).data;
      data = changeApplicationStatus(data, created.value.id, 'screening', ctxAt('2026-11-04'));
      data = setApplicationArchived(data, created.value.id, true, ctxAt('2026-11-05'));

      const { data: next, value: copy } = duplicateApplication(
        data,
        created.value.id,
        ctxAt('2026-11-06'),
      );
      const source = next.applications.find((a) => a.id === created.value.id);

      expect(copy.id).not.toBe(created.value.id);
      expect(copy).toMatchObject({
        jobTitle: 'Senior Engineer (cópia)',
        status: 'saved',
        appliedAt: null,
        lastInteractionAt: null,
        firstResponseAt: null,
        archived: false,
        archivedAt: null,
        companyId: created.value.companyId,
        createdAt: '2026-11-06T12:00:00.000Z',
      });
      expect(copy.techStack).toEqual(['Angular']);
      expect(copy.techStack).not.toBe(source?.techStack);

      const links = next.applicationContacts.filter((l) => l.applicationId === copy.id);
      expect(links).toHaveLength(1);
      expect(links[0].contactId).toBe(data.contacts[0].id);
      expect(new Set(next.applicationContacts.map((l) => l.id)).size).toBe(
        next.applicationContacts.length,
      );

      const events = next.timelineEvents.filter((e) => e.applicationId === copy.id);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        kind: 'created',
        title: 'Duplicada de "Senior Engineer"',
        toStatus: 'saved',
      });
    });

    it('throws for unknown applications', () => {
      expect(() => duplicateApplication(empty(), 'missing', ctxAt('2026-11-01'))).toThrow(
        'Candidatura não encontrada.',
      );
    });
  });

  describe('deleteApplication', () => {
    it('cascades application data but preserves contact history', () => {
      const created = upsertApplication(
        empty(),
        appInput({ companyName: 'Solo Corp' }),
        ctxAt('2026-11-01'),
      );
      const appId = created.value.id;
      let data = upsertContact(
        created.data,
        contactInput({ companyName: 'Other Co' }),
        ctxAt('2026-11-01'),
        undefined,
        appId,
      ).data;
      const contactId = data.contacts[0].id;

      data = recordInteraction(
        data,
        {
          contactId,
          applicationId: appId,
          type: 'message_sent',
          date: '2026-11-02',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-11-02'),
      ).data;
      data = recordInteraction(
        data,
        {
          contactId: null,
          applicationId: appId,
          type: 'resume_sent',
          date: '2026-11-02',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-11-02'),
      ).data;
      data = scheduleFollowUp(
        data,
        { applicationId: appId, contactId: null, dueDate: '2026-11-10', note: '' },
        ctxAt('2026-11-02'),
      ).data;
      data = scheduleFollowUp(
        data,
        { applicationId: appId, contactId, dueDate: '2026-11-12', note: '' },
        ctxAt('2026-11-02'),
      ).data;

      const next = deleteApplication(data, appId);

      expect(next.applications).toHaveLength(0);
      expect(next.applicationContacts).toHaveLength(0);
      expect(next.timelineEvents).toHaveLength(0);
      expect(next.contacts).toHaveLength(1);

      expect(next.interactions).toHaveLength(1);
      expect(next.interactions[0]).toMatchObject({
        contactId,
        applicationId: null,
        type: 'message_sent',
      });

      expect(next.followUps).toHaveLength(1);
      expect(next.followUps[0]).toMatchObject({
        contactId,
        applicationId: null,
        dueDate: '2026-11-12',
      });

      // "Solo Corp" is orphaned and pruned; the contact's company stays.
      expect(next.companies.map((c) => c.name)).toEqual(['Other Co']);
    });

    it('keeps companies still referenced by contacts', () => {
      const created = upsertApplication(
        empty(),
        appInput({ companyName: 'Polvo' }),
        ctxAt('2026-11-01'),
      );
      const data = upsertContact(
        created.data,
        contactInput({ companyName: 'polvo' }),
        ctxAt('2026-11-01'),
      ).data;
      const next = deleteApplication(data, created.value.id);
      expect(next.companies).toHaveLength(1);
      expect(next.contacts[0].companyId).toBe(next.companies[0].id);
    });
  });

  describe('archive and priority', () => {
    it('archives and restores with timeline events', () => {
      const { data, value } = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
      const ctx = ctxAt('2026-11-10');
      const archived = setApplicationArchived(data, value.id, true, ctx);
      expect(archived.applications[0]).toMatchObject({ archived: true, archivedAt: ctx.now });
      expect(archived.timelineEvents.at(-1)).toMatchObject({
        kind: 'archived',
        title: 'Candidatura arquivada',
      });
      expect(setApplicationArchived(archived, value.id, true, ctxAt('2026-11-11'))).toBe(archived);
      expect(setApplicationArchived(archived, 'missing', false, ctxAt('2026-11-11'))).toBe(
        archived,
      );

      const restored = setApplicationArchived(archived, value.id, false, ctxAt('2026-11-12'));
      expect(restored.applications[0]).toMatchObject({ archived: false, archivedAt: null });
      expect(restored.timelineEvents.at(-1)?.kind).toBe('unarchived');
    });

    it('changes priority', () => {
      const { data, value } = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
      const next = setApplicationPriority(data, value.id, 'high', ctxAt('2026-11-02'));
      expect(next.applications[0]).toMatchObject({
        priority: 'high',
        updatedAt: '2026-11-02T12:00:00.000Z',
      });
    });
  });

  describe('helpers', () => {
    it('finds the earliest open follow-up of an application', () => {
      const { data: created, value } = upsertApplication(empty(), appInput(), ctxAt('2026-11-01'));
      let data = upsertContact(created, contactInput(), ctxAt('2026-11-01')).data;
      const contactId = data.contacts[0].id;
      const early = scheduleFollowUp(
        data,
        { applicationId: value.id, contactId: null, dueDate: '2026-11-05', note: '' },
        ctxAt('2026-11-01'),
      );
      data = early.data;
      data = scheduleFollowUp(
        data,
        { applicationId: value.id, contactId, dueDate: '2026-11-07', note: '' },
        ctxAt('2026-11-01'),
      ).data;
      data = scheduleFollowUp(
        data,
        { applicationId: value.id, contactId: null, dueDate: '2026-11-09', note: '' },
        ctxAt('2026-11-01'),
      ).data;

      expect(nextFollowUpFor(data.followUps, value.id)?.dueDate).toBe('2026-11-05');
      data = completeFollowUp(
        data,
        early.value.id,
        { type: 'follow_up_done', date: '2026-11-05', notes: '', nextFollowUp: null },
        ctxAt('2026-11-05'),
      );
      expect(nextFollowUpFor(data.followUps, value.id)?.dueDate).toBe('2026-11-07');
      expect(findApplicationFollowUp(data, value.id)?.dueDate).toBe('2026-11-09');
      expect(nextFollowUpFor(data.followUps, 'missing')).toBeUndefined();
    });

    it('computes the last activity date', () => {
      const { value } = upsertApplication(
        empty(),
        appInput({ appliedAt: '2026-10-20' }),
        ctxAt('2026-11-01'),
      );
      expect(lastActivityDate(value)).toBe('2026-11-01');
      expect(lastActivityDate({ ...value, lastInteractionAt: '2026-11-15' })).toBe('2026-11-15');
    });

    it('round-trips the form model', () => {
      const input = appInput({
        companyName: 'Polvo',
        techStack: ['Angular', 'Node.js'],
        salaryMin: 1000,
        salaryMax: 2000,
        appliedAt: '2026-11-01',
        nextFollowUpAt: '2026-11-15',
        jobUrl: 'https://example.com/job',
      });
      const { data, value } = upsertApplication(empty(), input, ctxAt('2026-11-01'));
      expect(toApplicationInput(data, value)).toEqual(input);
    });
  });
});
