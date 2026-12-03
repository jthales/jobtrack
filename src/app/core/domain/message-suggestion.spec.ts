import {
  AppData,
  ApplicationInput,
  ApplicationStatus,
  ContactInput,
  ID,
  InteractionType,
  OutreachStatus,
  RelationshipStatus,
} from '../models';
import {
  changeApplicationStatus,
  setApplicationArchived,
  upsertApplication,
} from './application.ops';
import { upsertContact } from './contact.ops';
import { recordInteraction } from './follow-up.ops';
import { primaryApplicationFor, suggestMessage } from './message-suggestion';
import { createEmptyData, OpContext } from './op-context';
import { setOutreachStatus } from './outreach.ops';

let seq = 0;
const ctxAt = (today: string): OpContext => ({
  now: `${today}T12:00:00.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

const TODAY = '2026-12-10';

function appInput(overrides: Partial<ApplicationInput> = {}): ApplicationInput {
  return {
    companyName: 'Polvo Labs',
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
    appliedAt: '2026-11-30',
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

function contactInput(relationshipStatus: RelationshipStatus = 'new'): ContactInput {
  return {
    fullName: 'Rafael Moura',
    companyName: 'Polvo Labs',
    jobTitle: 'Talent Acquisition',
    contactType: 'talent_acquisition',
    linkedinUrl: '',
    email: '',
    whatsapp: '',
    country: '',
    notes: '',
    firstContactAt: null,
    lastInteractionAt: null,
    relationshipStatus,
  };
}

interface Scenario {
  data: AppData;
  app: ID;
  contact: ID;
}

/** An application (created on 2026-11-30) with one recruiter, optionally at an outreach step. */
function scenario(
  options: {
    status?: ApplicationStatus;
    statusOn?: string;
    outreach?: OutreachStatus[];
    relationship?: RelationshipStatus;
    link?: boolean;
  } = {},
): Scenario {
  let data: AppData = createEmptyData();
  const created = upsertApplication(data, appInput(), ctxAt('2026-11-30'));
  data = created.data;
  const app = created.value.id;
  if (options.status && options.status !== 'applied') {
    data = changeApplicationStatus(data, app, options.status, ctxAt(options.statusOn ?? TODAY));
  }
  const person = upsertContact(data, contactInput(options.relationship), ctxAt('2026-12-01'));
  data = person.data;
  const contact = person.value.id;
  if (options.link !== false) {
    for (const step of options.outreach ?? ['to_contact']) {
      data = setOutreachStatus(data, app, contact, step, ctxAt('2026-12-02'));
    }
  }
  return { data, app, contact };
}

function interact(s: Scenario, type: InteractionType, date: string): Scenario {
  const result = recordInteraction(
    s.data,
    { contactId: s.contact, applicationId: s.app, type, date, notes: '', nextFollowUp: null },
    ctxAt(date),
  );
  return { ...s, data: result.data };
}

function suggest(s: Scenario, target: Partial<{ app: ID | null; contact: ID | null }> = {}) {
  return suggestMessage(
    s.data,
    {
      applicationId: target.app === undefined ? s.app : target.app,
      contactId: target.contact === undefined ? s.contact : target.contact,
    },
    TODAY,
  );
}

describe('suggestMessage', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('starts with the connection invite when the recruiter was never contacted', () => {
    const result = suggest(scenario());
    expect(result?.category).toBe('linkedin_connection');
    expect(result?.reason).toContain('Rafael');
  });

  it('keeps the invite while it is not accepted', () => {
    const result = suggest(scenario({ outreach: ['invite_sent'] }));
    expect(result?.category).toBe('linkedin_connection');
    expect(result?.reason).toContain('ainda não aceitou');
  });

  it('thanks for the connection once the invite is accepted', () => {
    expect(suggest(scenario({ outreach: ['invite_sent', 'invite_accepted'] }))?.category).toBe(
      'thanks_connection',
    );
  });

  it('follows up after a message, a resume or a feedback request', () => {
    for (const step of ['message_sent', 'resume_sent', 'feedback_requested'] as const) {
      const result = suggest(scenario({ outreach: ['invite_accepted', step] }));
      expect(result?.category).toBe('follow_up_application');
    }
    expect(suggest(scenario({ outreach: ['message_sent'] }))?.reason).toContain('Mensagem enviada');
  });

  it('sends the resume when the recruiter replies, and follows up once it was sent', () => {
    expect(suggest(scenario({ outreach: ['message_sent', 'replied'] }))?.category).toBe(
      'resume_submission',
    );
    expect(suggest(scenario({ outreach: ['resume_sent', 'replied'] }))?.category).toBe(
      'follow_up_application',
    );
  });

  it('introduces the candidate to a connection who has not heard about this job', () => {
    expect(suggest(scenario({ relationship: 'responsive' }))?.category).toBe('first_message');
    expect(suggest(scenario({ relationship: 'contacted', link: false }))?.category).toBe(
      'first_message',
    );
  });

  it('thanks right after an interview and asks for next steps afterwards', () => {
    const fresh = scenario({ status: 'hr_interview', statusOn: TODAY, outreach: ['replied'] });
    expect(suggest(fresh)?.category).toBe('thanks_interview');

    const yesterday = scenario({ status: 'technical_interview', statusOn: '2026-12-09' });
    const connected = interact(yesterday, 'connection_accepted', '2026-12-02');
    expect(suggest(connected)?.category).toBe('thanks_interview');

    const thanked = interact(fresh, 'message_sent', TODAY);
    const afterThanks = suggest(thanked);
    expect(afterThanks?.category).toBe('follow_up_interview');
    expect(afterThanks?.reason).toContain('já escreveu');

    const old = scenario({
      status: 'final_interview',
      statusOn: '2026-12-05',
      outreach: ['replied'],
    });
    const late = suggest(old);
    expect(late?.category).toBe('follow_up_interview');
    expect(late?.reason).toContain('há 5 dias');
  });

  it('asks for next steps during a technical assessment', () => {
    const s = scenario({ status: 'technical_assessment', outreach: ['replied'] });
    expect(suggest(s)?.category).toBe('follow_up_interview');
  });

  it('asks for feedback when the process was rejected, even before connecting', () => {
    const s = scenario({ status: 'rejected' });
    expect(suggest(s)?.category).toBe('status_inquiry');
    expect(suggest(s, { contact: null })?.category).toBe('status_inquiry');
    expect(suggest(s)?.reason).toContain('peça um feedback');

    const asked = interact(s, 'feedback_requested', TODAY);
    expect(suggest(asked)?.category).toBe('status_inquiry');
    expect(suggest(asked)?.reason).toContain('já pediu feedback');
  });

  it('suggests nothing for offers, hires and withdrawals', () => {
    for (const status of ['offer', 'hired', 'withdrawn'] as const) {
      expect(suggest(scenario({ status, outreach: ['replied'] }))).toBeNull();
    }
  });

  it('uses the application alone when no contact is chosen', () => {
    const s = scenario();
    const result = suggest(s, { contact: null });
    expect(result?.category).toBe('follow_up_application');
    expect(result?.reason).toContain('há 10 dias');
    expect(suggest(scenario({ status: 'saved' }), { contact: null })).toBeNull();
    expect(suggest(s, { app: null, contact: null })).toBeNull();
  });

  it('uses the contact alone when no application is chosen', () => {
    expect(suggest(scenario({ relationship: 'connected' }), { app: null })?.category).toBe(
      'thanks_connection',
    );
    expect(suggest(scenario({ relationship: 'contacted' }), { app: null })?.category).toBe(
      'follow_up_application',
    );
    expect(suggest(scenario({ relationship: 'new' }), { app: null })?.category).toBe(
      'linkedin_connection',
    );
  });
});

describe('primaryApplicationFor', () => {
  it('prefers open applications, then the most recently active', () => {
    let data: AppData = createEmptyData();
    const add = (date: string, status: ApplicationStatus = 'applied'): ID => {
      const result = upsertApplication(data, appInput({ appliedAt: date }), ctxAt(date));
      data = result.data;
      if (status !== 'applied')
        data = changeApplicationStatus(data, result.value.id, status, ctxAt(date));
      return result.value.id;
    };
    const olderOpen = add('2026-11-01');
    const newerOpen = add('2026-11-20', 'screening');
    const rejected = add('2026-12-05', 'rejected');
    const archived = add('2026-12-06');
    data = setApplicationArchived(data, archived, true, ctxAt('2026-12-06'));

    const byId = (ids: ID[]) => data.applications.filter((a) => ids.includes(a.id));
    expect(primaryApplicationFor(byId([olderOpen, rejected, newerOpen, archived]))).toBe(newerOpen);
    expect(primaryApplicationFor(byId([archived, rejected]))).toBe(rejected);
    expect(primaryApplicationFor([])).toBeNull();
  });
});
