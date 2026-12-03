import { AppData, ApplicationInput, ContactInput } from '../models';
import { upsertApplication } from './application.ops';
import { upsertContact } from './contact.ops';
import {
  completeFollowUp,
  deleteFollowUp,
  deleteInteraction,
  getFollowUpState,
  isOpenFollowUp,
  recordInteraction,
  reopenFollowUp,
  scheduleFollowUp,
  updateFollowUp,
  updateInteraction,
} from './follow-up.ops';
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
    companyName: 'Polvo',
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

function setup() {
  let data: AppData = createEmptyData('2026-11-01T12:00:00.000Z');
  const app = upsertApplication(data, appInput({ appliedAt: '2026-11-01' }), ctxAt('2026-11-01'));
  data = app.data;
  const contact = upsertContact(data, contactInput(), ctxAt('2026-11-01'));
  data = contact.data;
  return { data, app: app.value, contact: contact.value };
}

describe('follow-up.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  describe('getFollowUpState', () => {
    const today = '2026-12-01';
    it('derives overdue, due today, pending and done', () => {
      expect(getFollowUpState({ dueDate: '2026-11-30', completedAt: null }, today)).toBe('overdue');
      expect(getFollowUpState({ dueDate: '2026-12-01', completedAt: null }, today)).toBe(
        'due_today',
      );
      expect(getFollowUpState({ dueDate: '2026-12-02', completedAt: null }, today)).toBe('pending');
      expect(
        getFollowUpState({ dueDate: '2026-11-01', completedAt: '2026-11-02T10:00:00.000Z' }, today),
      ).toBe('done');
    });

    it('identifies open follow-ups', () => {
      expect(isOpenFollowUp({ completedAt: null })).toBe(true);
      expect(isOpenFollowUp({ completedAt: '2026-11-02T10:00:00.000Z' })).toBe(false);
    });
  });

  describe('scheduleFollowUp', () => {
    it('requires an application or a contact', () => {
      const { data } = setup();
      expect(() =>
        scheduleFollowUp(
          data,
          { applicationId: null, contactId: null, dueDate: '2026-12-01', note: '' },
          ctxAt('2026-12-01'),
        ),
      ).toThrow();
    });

    it('records a timeline event when linked to an application', () => {
      const { data, app, contact } = setup();
      const { data: next, value } = scheduleFollowUp(
        data,
        {
          applicationId: app.id,
          contactId: contact.id,
          dueDate: '2026-11-28',
          note: '  Cobrar retorno ',
        },
        ctxAt('2026-11-21'),
      );
      expect(value).toMatchObject({
        dueDate: '2026-11-28',
        note: 'Cobrar retorno',
        completedAt: null,
      });
      const event = next.timelineEvents.find((e) => e.kind === 'follow_up_scheduled');
      expect(event).toMatchObject({
        applicationId: app.id,
        contactId: contact.id,
        followUpId: value.id,
        date: '2026-11-21',
        title: 'Follow-up agendado para 28/11/2026 com Rafael Moura',
      });
    });

    it('does not create timeline events for contact-only follow-ups', () => {
      const { data, contact } = setup();
      const before = data.timelineEvents.length;
      const { data: next } = scheduleFollowUp(
        data,
        { applicationId: null, contactId: contact.id, dueDate: '2026-12-05', note: '' },
        ctxAt('2026-12-01'),
      );
      expect(next.followUps).toHaveLength(1);
      expect(next.timelineEvents).toHaveLength(before);
    });
  });

  describe('recordInteraction', () => {
    it('propagates dates, relationship status, first response, link and next follow-up', () => {
      const { data, app, contact } = setup();
      const { data: next, value } = recordInteraction(
        data,
        {
          contactId: contact.id,
          applicationId: app.id,
          type: 'response_received',
          date: '2026-12-01',
          notes: '  Respondeu  ',
          nextFollowUp: { dueDate: '2026-12-08', note: ' cobrar ' },
        },
        ctxAt('2026-12-01'),
      );

      expect(value.notes).toBe('Respondeu');
      expect(next.interactions).toContainEqual(value);

      const updatedContact = next.contacts.find((c) => c.id === contact.id);
      expect(updatedContact).toMatchObject({
        lastInteractionAt: '2026-12-01',
        firstContactAt: '2026-12-01',
        relationshipStatus: 'responsive',
      });

      const updatedApp = next.applications.find((a) => a.id === app.id);
      expect(updatedApp).toMatchObject({
        lastInteractionAt: '2026-12-01',
        firstResponseAt: '2026-12-01',
      });

      expect(next.applicationContacts).toHaveLength(1);
      expect(next.applicationContacts[0]).toMatchObject({
        applicationId: app.id,
        contactId: contact.id,
      });
      expect(
        next.timelineEvents.filter((e) => e.applicationId === app.id).map((e) => e.kind),
      ).toEqual(['created', 'contact_linked', 'follow_up_scheduled']);

      expect(next.followUps).toHaveLength(1);
      expect(next.followUps[0]).toMatchObject({
        applicationId: app.id,
        contactId: contact.id,
        dueDate: '2026-12-08',
        note: 'cobrar',
        completedAt: null,
      });
    });

    it('keeps the relationship status of the latest interaction when logging an older one', () => {
      const { data, contact } = setup();
      let next = recordInteraction(
        data,
        {
          contactId: contact.id,
          applicationId: null,
          type: 'message_sent',
          date: '2026-12-01',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-12-01'),
      ).data;
      next = recordInteraction(
        next,
        {
          contactId: contact.id,
          applicationId: null,
          type: 'connection_sent',
          date: '2026-11-20',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-12-01'),
      ).data;
      expect(next.contacts[0]).toMatchObject({
        relationshipStatus: 'contacted',
        firstContactAt: '2026-11-20',
        lastInteractionAt: '2026-12-01',
      });
    });

    it('only sets firstResponseAt for inbound responses and keeps the earliest one', () => {
      const { data, app } = setup();
      let next = recordInteraction(
        data,
        {
          contactId: null,
          applicationId: app.id,
          type: 'message_sent',
          date: '2026-11-20',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-11-20'),
      ).data;
      expect(next.applications[0].firstResponseAt).toBeNull();

      next = recordInteraction(
        next,
        {
          contactId: null,
          applicationId: app.id,
          type: 'response_received',
          date: '2026-12-01',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-12-01'),
      ).data;
      next = recordInteraction(
        next,
        {
          contactId: null,
          applicationId: app.id,
          type: 'interview_scheduled',
          date: '2026-11-25',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-12-01'),
      ).data;
      expect(next.applications[0].firstResponseAt).toBe('2026-11-25');
      expect(next.applications[0].lastInteractionAt).toBe('2026-12-01');
    });

    it('does not duplicate the contact link on repeated interactions', () => {
      const { data, app, contact } = setup();
      const input = {
        contactId: contact.id,
        applicationId: app.id,
        type: 'message_sent' as const,
        date: '2026-12-01',
        notes: '',
        nextFollowUp: null,
      };
      let next = recordInteraction(data, input, ctxAt('2026-12-01')).data;
      next = recordInteraction(next, input, ctxAt('2026-12-02')).data;
      expect(next.applicationContacts).toHaveLength(1);
      expect(next.timelineEvents.filter((e) => e.kind === 'contact_linked')).toHaveLength(1);
      expect(next.interactions).toHaveLength(2);
    });

    it('handles contact-only interactions without touching applications', () => {
      const { data, contact } = setup();
      const { data: next } = recordInteraction(
        data,
        {
          contactId: contact.id,
          applicationId: null,
          type: 'connection_sent',
          date: '',
          notes: '',
          nextFollowUp: null,
        },
        ctxAt('2026-12-01'),
      );
      expect(next.interactions[0].date).toBe('2026-12-01');
      expect(next.applications).toEqual(data.applications);
      expect(next.applicationContacts).toHaveLength(0);
      expect(next.contacts[0].relationshipStatus).toBe('invite_sent');
    });

    it('throws without contact and application', () => {
      const { data } = setup();
      expect(() =>
        recordInteraction(
          data,
          {
            contactId: null,
            applicationId: null,
            type: 'message_sent',
            date: '2026-12-01',
            notes: '',
            nextFollowUp: null,
          },
          ctxAt('2026-12-01'),
        ),
      ).toThrow();
    });
  });

  describe('completeFollowUp', () => {
    function scheduled() {
      const base = setup();
      const result = scheduleFollowUp(
        base.data,
        {
          applicationId: base.app.id,
          contactId: base.contact.id,
          dueDate: '2026-11-28',
          note: 'Cobrar retorno',
        },
        ctxAt('2026-11-21'),
      );
      return { ...base, data: result.data, followUp: result.value };
    }

    it('marks the follow-up as done, registers the interaction and schedules the next one', () => {
      const { data, app, contact, followUp } = scheduled();
      const ctx = ctxAt('2026-12-01');
      const next = completeFollowUp(
        data,
        followUp.id,
        {
          type: 'follow_up_done',
          date: '2026-12-01',
          notes: '',
          nextFollowUp: { dueDate: '2026-12-08', note: '' },
        },
        ctx,
      );

      const done = next.followUps.find((f) => f.id === followUp.id);
      expect(done?.completedAt).toBe(ctx.now);
      expect(getFollowUpState(done ?? followUp, '2026-12-01')).toBe('done');

      const interaction = next.interactions.find((i) => i.id === done?.completionInteractionId);
      expect(interaction).toMatchObject({
        type: 'follow_up_done',
        notes: 'Cobrar retorno',
        contactId: contact.id,
        applicationId: app.id,
        date: '2026-12-01',
      });

      const completedEvent = next.timelineEvents.find((e) => e.kind === 'follow_up_completed');
      expect(completedEvent).toMatchObject({
        followUpId: followUp.id,
        title: 'Follow-up realizado com Rafael Moura',
        date: '2026-12-01',
      });

      const open = next.followUps.filter((f) => !f.completedAt);
      expect(open).toHaveLength(1);
      expect(open[0]).toMatchObject({
        dueDate: '2026-12-08',
        applicationId: app.id,
        contactId: contact.id,
      });
    });

    it('is a no-op for already completed follow-ups and throws for unknown ids', () => {
      const { data, followUp } = scheduled();
      const input = {
        type: 'follow_up_done' as const,
        date: '2026-12-01',
        notes: 'ok',
        nextFollowUp: null,
      };
      const once = completeFollowUp(data, followUp.id, input, ctxAt('2026-12-01'));
      expect(completeFollowUp(once, followUp.id, input, ctxAt('2026-12-02'))).toBe(once);
      expect(() => completeFollowUp(data, 'missing', input, ctxAt('2026-12-01'))).toThrow(
        'Follow-up não encontrado.',
      );
    });

    it('can be reopened and interactions can be removed safely', () => {
      const { data, followUp } = scheduled();
      const done = completeFollowUp(
        data,
        followUp.id,
        { type: 'follow_up_done', date: '2026-12-01', notes: '', nextFollowUp: null },
        ctxAt('2026-12-01'),
      );
      const interactionId = done.followUps[0].completionInteractionId as string;

      const reopened = reopenFollowUp(done, followUp.id, ctxAt('2026-12-02'));
      expect(reopened.followUps[0]).toMatchObject({
        completedAt: null,
        completionInteractionId: null,
      });

      const withoutInteraction = deleteInteraction(done, interactionId);
      expect(withoutInteraction.interactions.find((i) => i.id === interactionId)).toBeUndefined();
      expect(withoutInteraction.followUps[0].completionInteractionId).toBeNull();
      expect(withoutInteraction.followUps[0].completedAt).not.toBeNull();
    });
  });

  it('updates and deletes follow-ups and interactions', () => {
    const { data, contact } = setup();
    const scheduled = scheduleFollowUp(
      data,
      { applicationId: null, contactId: contact.id, dueDate: '2026-12-05', note: '' },
      ctxAt('2026-12-01'),
    );
    const updated = updateFollowUp(
      scheduled.data,
      scheduled.value.id,
      { dueDate: '2026-12-10', note: '  nova nota ' },
      ctxAt('2026-12-02'),
    );
    expect(updated.followUps[0]).toMatchObject({
      dueDate: '2026-12-10',
      note: 'nova nota',
      updatedAt: '2026-12-02T12:00:00.000Z',
    });
    expect(deleteFollowUp(updated, scheduled.value.id).followUps).toHaveLength(0);

    const recorded = recordInteraction(
      data,
      {
        contactId: contact.id,
        applicationId: null,
        type: 'message_sent',
        date: '2026-12-01',
        notes: 'a',
        nextFollowUp: null,
      },
      ctxAt('2026-12-01'),
    );
    const edited = updateInteraction(
      recorded.data,
      recorded.value.id,
      { type: 'resume_sent', notes: '  b ' },
      ctxAt('2026-12-03'),
    );
    expect(edited.interactions[0]).toMatchObject({
      type: 'resume_sent',
      notes: 'b',
      date: '2026-12-01',
    });
  });
});
