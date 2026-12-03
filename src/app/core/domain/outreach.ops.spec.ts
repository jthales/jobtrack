import {
  AppData,
  ApplicationContactDraft,
  ApplicationInput,
  ApplicationStatus,
  ID,
} from '../models';
import { upsertApplication } from './application.ops';
import { cycleIndex, nextCycleStatus } from './catalog';
import { upsertContact } from './contact.ops';
import { recordInteraction } from './follow-up.ops';
import { findLink } from './link.ops';
import { createEmptyData, OpContext } from './op-context';
import { saveApplicationContacts, setOutreachStatus } from './outreach.ops';

let seq = 0;
const ctxAt = (today: string): OpContext => ({
  now: `${today}T12:00:00.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

const APP: ApplicationInput = {
  companyName: 'Polvo',
  jobTitle: 'Senior Software Engineer',
  jobUrl: '',
  description: '',
  location: '',
  country: 'Brasil',
  workModel: 'remote',
  contractType: 'contractor',
  salaryMin: null,
  salaryMax: null,
  currency: 'USD',
  techStack: [],
  seniority: 'senior',
  appliedAt: '2026-11-01',
  platform: 'linkedin',
  platformOther: '',
  trackingUrl: '',
  status: 'applied',
  resumeVersion: '',
  notes: '',
  priority: 'high',
  lastInteractionAt: null,
  nextFollowUpAt: null,
};

function draft(overrides: Partial<ApplicationContactDraft> = {}): ApplicationContactDraft {
  return {
    contactId: null,
    fullName: 'Rafael Moura',
    contactType: 'recruiter',
    linkedinUrl: '',
    outreachStatus: 'to_contact',
    ...overrides,
  };
}

function setup(): { data: AppData; appId: ID } {
  const { data, value } = upsertApplication(
    createEmptyData('2026-11-01T12:00:00.000Z'),
    APP,
    ctxAt('2026-11-01'),
  );
  return { data, appId: value.id };
}

describe('outreach.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  describe('saveApplicationContacts', () => {
    it('creates several people from the form, links them and records each outreach action', () => {
      const { data, appId } = setup();
      const next = saveApplicationContacts(
        data,
        appId,
        [
          draft({ linkedinUrl: 'linkedin.com/in/rafael', outreachStatus: 'resume_sent' }),
          draft({ fullName: 'Sophie-Anne', contactType: 'talent_acquisition' }),
        ],
        ctxAt('2026-11-02'),
      );

      expect(next.contacts.map((c) => c.fullName)).toEqual(['Rafael Moura', 'Sophie-Anne']);
      const polvo = next.companies.find((c) => c.name === 'Polvo');
      expect(next.contacts.every((c) => c.companyId === polvo?.id)).toBe(true);
      expect(next.contacts[0].linkedinUrl).toBe('https://linkedin.com/in/rafael');

      const [rafael, sophie] = next.contacts;
      expect(findLink(next, appId, rafael.id)).toMatchObject({
        outreachStatus: 'resume_sent',
        outreachUpdatedAt: '2026-11-02',
      });
      expect(findLink(next, appId, sophie.id)?.outreachStatus).toBe('to_contact');

      // "Currículo enviado" is an action → it goes to the history; "A contatar" is not.
      expect(next.interactions).toHaveLength(1);
      expect(next.interactions[0]).toMatchObject({
        type: 'resume_sent',
        contactId: rafael.id,
        applicationId: appId,
        date: '2026-11-02',
      });
      expect(rafael.relationshipStatus).not.toBe('new');
    });

    it('reuses a registered contact instead of duplicating it', () => {
      const { data, appId } = setup();
      const existing = upsertContact(
        data,
        {
          fullName: 'Rafael Moura',
          companyName: 'Polvo',
          jobTitle: 'Technical Recruiter',
          contactType: 'recruiter',
          linkedinUrl: 'https://www.linkedin.com/in/rafael',
          email: '',
          whatsapp: '',
          country: '',
          notes: '',
          firstContactAt: null,
          lastInteractionAt: null,
          relationshipStatus: 'new',
        },
        ctxAt('2026-11-01'),
      );

      const byName = saveApplicationContacts(
        existing.data,
        appId,
        [draft({ fullName: '  rafael moura ' })],
        ctxAt('2026-11-02'),
      );
      expect(byName.contacts).toHaveLength(1);
      expect(findLink(byName, appId, existing.value.id)).toBeDefined();

      const byLinkedin = saveApplicationContacts(
        existing.data,
        appId,
        [draft({ fullName: 'Rafa', linkedinUrl: 'www.linkedin.com/in/rafael' })],
        ctxAt('2026-11-02'),
      );
      expect(byLinkedin.contacts).toHaveLength(1);
    });

    it('updates statuses, unlinks removed rows and is a no-op when nothing changed', () => {
      const { data, appId } = setup();
      const first = saveApplicationContacts(
        data,
        appId,
        [draft({ outreachStatus: 'invite_sent' }), draft({ fullName: 'Sophie-Anne' })],
        ctxAt('2026-11-02'),
      );
      const [rafael, sophie] = first.contacts;
      const rows = (status: ApplicationContactDraft['outreachStatus']) => [
        draft({ contactId: rafael.id, outreachStatus: status }),
        draft({ contactId: sophie.id, fullName: 'Sophie-Anne' }),
      ];

      expect(saveApplicationContacts(first, appId, rows('invite_sent'), ctxAt('2026-11-03'))).toBe(
        first,
      );

      const second = saveApplicationContacts(
        first,
        appId,
        [draft({ contactId: rafael.id, outreachStatus: 'invite_accepted' })],
        ctxAt('2026-11-04'),
      );
      expect(findLink(second, appId, rafael.id)?.outreachStatus).toBe('invite_accepted');
      expect(findLink(second, appId, sophie.id)).toBeUndefined();
      expect(second.contacts).toHaveLength(2); // unlinking never deletes the person
      expect(second.timelineEvents.some((e) => e.kind === 'contact_unlinked')).toBe(true);
      expect(second.interactions.map((i) => i.type)).toEqual([
        'connection_sent',
        'connection_accepted',
      ]);
    });
  });

  describe('setOutreachStatus', () => {
    it('records "feedback solicitado" in the history and links the contact if needed', () => {
      const { data, appId } = setup();
      const contact = upsertContact(
        data,
        {
          fullName: 'Carla Mendes',
          companyName: 'Polvo',
          jobTitle: '',
          contactType: 'talent_acquisition',
          linkedinUrl: '',
          email: '',
          whatsapp: '',
          country: '',
          notes: '',
          firstContactAt: null,
          lastInteractionAt: null,
          relationshipStatus: 'new',
        },
        ctxAt('2026-11-01'),
      );
      const next = setOutreachStatus(
        contact.data,
        appId,
        contact.value.id,
        'feedback_requested',
        ctxAt('2026-11-10'),
      );
      expect(findLink(next, appId, contact.value.id)?.outreachStatus).toBe('feedback_requested');
      expect(next.interactions.at(-1)?.type).toBe('feedback_requested');
      expect(next.applications[0].lastInteractionAt).toBe('2026-11-10');
    });
  });

  describe('interactions keep the outreach status in sync', () => {
    it('moves to the latest action and ignores older ones registered later', () => {
      const { data, appId } = setup();
      const withContact = saveApplicationContacts(data, appId, [draft()], ctxAt('2026-11-02'));
      const contactId = withContact.contacts[0].id;
      const record = (d: AppData, type: 'response_received' | 'message_sent', date: string) =>
        recordInteraction(
          d,
          { contactId, applicationId: appId, type, date, notes: '', nextFollowUp: null },
          ctxAt('2026-11-20'),
        ).data;

      const replied = record(withContact, 'response_received', '2026-11-10');
      expect(findLink(replied, appId, contactId)?.outreachStatus).toBe('replied');

      const olderMessage = record(replied, 'message_sent', '2026-11-05');
      expect(findLink(olderMessage, appId, contactId)?.outreachStatus).toBe('replied');
    });
  });

  describe('standard cycle', () => {
    it('advances aplicação → seleção → RH → técnica → gestor → proposta → contratado', () => {
      let status: ApplicationStatus = 'applied';
      const visited: ApplicationStatus[] = [status];
      for (let next = nextCycleStatus(status); next; next = nextCycleStatus(status)) {
        status = next;
        visited.push(status);
      }
      expect(visited).toEqual([
        'applied',
        'screening',
        'hr_interview',
        'technical_interview',
        'final_interview',
        'offer',
        'hired',
      ]);
      expect(nextCycleStatus('saved')).toBe('applied');
      expect(nextCycleStatus('technical_assessment')).toBe('technical_interview');
      expect(nextCycleStatus('rejected')).toBeNull();
      expect(cycleIndex('recruiter_contact')).toBe(0);
      expect(cycleIndex('withdrawn')).toBeNull();
    });
  });
});
