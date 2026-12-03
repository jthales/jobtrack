import { AppData, ApplicationInput, ApplicationStatus, ContactInput, ID } from '../models';
import {
  changeApplicationStatus,
  setApplicationArchived,
  upsertApplication,
} from './application.ops';
import { upsertContact } from './contact.ops';
import { completeFollowUp, recordInteraction, scheduleFollowUp } from './follow-up.ops';
import { createEmptyData, OpContext } from './op-context';
import {
  buildStatusHistory,
  computeDashboardStats,
  findStaleApplications,
  hasResponse,
  suggestContactFollowUps,
} from './stats';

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
    fullName: 'Contato',
    companyName: '',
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

const TODAY = '2026-12-01';

function buildDataset() {
  let data: AppData = createEmptyData('2026-11-01T12:00:00.000Z');
  const add = (input: Partial<ApplicationInput>, today: string): ID => {
    const result = upsertApplication(data, appInput(input), ctxAt(today));
    data = result.data;
    return result.value.id;
  };
  const move = (id: ID, status: ApplicationStatus, today: string) => {
    data = changeApplicationStatus(data, id, status, ctxAt(today));
  };

  const A = add(
    { companyName: 'Alpha', appliedAt: '2026-11-01', platform: 'linkedin' },
    '2026-11-01',
  );
  const B = add({ companyName: 'Beta', appliedAt: '2026-11-01', platform: 'indeed' }, '2026-11-01');
  move(B, 'screening', '2026-11-05');
  move(B, 'technical_interview', '2026-11-10');
  move(B, 'offer', '2026-11-20');
  const C = add(
    { companyName: 'Gamma', appliedAt: '2026-11-02', platform: 'linkedin' },
    '2026-11-02',
  );
  move(C, 'rejected', '2026-11-10');
  const D = add({ companyName: 'Delta', status: 'saved', platform: 'glassdoor' }, '2026-11-03');
  const E = add(
    { companyName: 'Epsilon', appliedAt: '2026-11-04', platform: 'glassdoor' },
    '2026-11-04',
  );
  move(E, 'hr_interview', '2026-11-06');
  data = setApplicationArchived(data, E, true, ctxAt('2026-11-20'));
  const F = add(
    { companyName: 'Zeta', appliedAt: '2026-11-03', platform: 'linkedin' },
    '2026-11-03',
  );
  move(F, 'technical_interview', '2026-11-15');

  const schedule = (dueDate: string): ID => {
    const result = scheduleFollowUp(
      data,
      { applicationId: A, contactId: null, dueDate, note: '' },
      ctxAt('2026-11-20'),
    );
    data = result.data;
    return result.value.id;
  };
  schedule('2026-11-25');
  schedule(TODAY);
  schedule('2026-12-10');
  const done = schedule('2026-11-22');
  data = completeFollowUp(
    data,
    done,
    { type: 'follow_up_done', date: '2026-11-22', notes: '', nextFollowUp: null },
    ctxAt('2026-11-22'),
  );
  return { data, ids: { A, B, C, D, E, F } };
}

describe('stats', () => {
  beforeEach(() => {
    seq = 0;
  });

  describe('computeDashboardStats', () => {
    it('computes KPI counts', () => {
      const { data } = buildDataset();
      const stats = computeDashboardStats(data, TODAY);
      expect(stats).toMatchObject({
        total: 6,
        archived: 1,
        active: 5,
        saved: 1,
        inProgress: 3,
        interviews: 1,
        finished: 1,
        offers: 1,
        rejected: 1,
        hired: 0,
        followUpsPending: 1,
        followUpsDueToday: 1,
        followUpsOverdue: 1,
        followUpsDone: 1,
        responseRate: 60,
        avgResponseDays: 6,
      });
    });

    it('breaks down applications by status and platform', () => {
      const { data } = buildDataset();
      const stats = computeDashboardStats(data, TODAY);
      expect(stats.byStatus).toHaveLength(12);
      expect(stats.byStatus.reduce((sum, item) => sum + item.count, 0)).toBe(6);
      const count = (key: string) => stats.byStatus.find((item) => item.key === key)?.count;
      expect(count('applied')).toBe(1);
      expect(count('offer')).toBe(1);
      expect(count('hr_interview')).toBe(1);
      expect(count('screening')).toBe(0);
      expect(stats.byPlatform.map((p) => [p.label, p.count])).toEqual([
        ['LinkedIn', 3],
        ['Glassdoor', 2],
        ['Indeed', 1],
      ]);
    });

    it('builds the conversion funnel from the status history', () => {
      const { data } = buildDataset();
      const { funnel } = computeDashboardStats(data, TODAY);
      expect(funnel.map((step) => [step.label, step.count, step.rate])).toEqual([
        ['Candidaturas', 5, 100],
        ['Respostas', 3, 60],
        ['Entrevistas', 3, 60],
        ['Propostas', 1, 20],
        ['Contratações', 0, 0],
      ]);
    });

    it('ranks platforms by response rate', () => {
      const { data } = buildDataset();
      const { platformRanking } = computeDashboardStats(data, TODAY);
      expect(platformRanking).toEqual([
        { label: 'Indeed', applications: 1, responses: 1, interviews: 1, rate: 100 },
        { label: 'Glassdoor', applications: 1, responses: 1, interviews: 1, rate: 100 },
        { label: 'LinkedIn', applications: 3, responses: 1, interviews: 1, rate: 33.3 },
      ]);
    });

    it('groups applications per week over the last 12 weeks', () => {
      const { data } = buildDataset();
      const { overTime } = computeDashboardStats(data, TODAY);
      expect(overTime).toHaveLength(12);
      expect(overTime[0].weekStart).toBe('2026-09-14');
      expect(overTime[11].weekStart).toBe('2026-11-30');
      expect(overTime.reduce((sum, week) => sum + week.count, 0)).toBe(5);
      expect(overTime.find((w) => w.weekStart === '2026-10-26')?.count).toBe(2);
      expect(overTime.find((w) => w.weekStart === '2026-11-02')?.count).toBe(3);
    });

    it('handles an empty dataset', () => {
      const stats = computeDashboardStats(createEmptyData(), TODAY);
      expect(stats.total).toBe(0);
      expect(stats.responseRate).toBeNull();
      expect(stats.avgResponseDays).toBeNull();
      expect(stats.funnel[0]).toEqual({ label: 'Candidaturas', count: 0, rate: 0 });
      expect(stats.platformRanking).toEqual([]);
      expect(stats.recruiters).toEqual({
        contacted: 0,
        responded: 0,
        rate: null,
        topResponsive: [],
      });
    });

    it('computes recruiter response statistics', () => {
      let data = createEmptyData();
      const k1 = upsertContact(data, contactInput({ fullName: 'K1' }), ctxAt('2026-11-01'));
      data = k1.data;
      const k2 = upsertContact(data, contactInput({ fullName: 'K2' }), ctxAt('2026-11-01'));
      data = k2.data;
      const log = (
        contactId: ID,
        type: 'message_sent' | 'response_received' | 'connection_accepted' | 'connection_sent',
        date: string,
      ) => {
        data = recordInteraction(
          data,
          { contactId, applicationId: null, type, date, notes: '', nextFollowUp: null },
          ctxAt(date),
        ).data;
      };
      log(k1.value.id, 'message_sent', '2026-11-20');
      log(k1.value.id, 'response_received', '2026-11-22');
      log(k1.value.id, 'connection_accepted', '2026-11-23');
      log(k2.value.id, 'connection_sent', '2026-11-20');

      const { recruiters } = computeDashboardStats(data, TODAY);
      expect(recruiters.contacted).toBe(2);
      expect(recruiters.responded).toBe(1);
      expect(recruiters.rate).toBe(50);
      expect(recruiters.topResponsive).toHaveLength(1);
      expect(recruiters.topResponsive[0].contact.id).toBe(k1.value.id);
      expect(recruiters.topResponsive[0].responses).toBe(2);
    });
  });

  it('builds status history and response detection', () => {
    const { data, ids } = buildDataset();
    const history = buildStatusHistory(data.applications, data.timelineEvents);
    expect([...(history.get(ids.B) ?? [])].sort()).toEqual([
      'applied',
      'offer',
      'screening',
      'technical_interview',
    ]);
    expect([...(history.get(ids.C) ?? [])].sort()).toEqual(['applied', 'rejected']);

    const appC = data.applications.find((a) => a.id === ids.C);
    const appB = data.applications.find((a) => a.id === ids.B);
    if (!appB || !appC) throw new Error('fixture');
    expect(hasResponse(appC, history.get(ids.C), new Set())).toBe(false);
    expect(hasResponse(appC, history.get(ids.C), new Set([ids.C]))).toBe(true);
    expect(hasResponse(appB, history.get(ids.B), new Set())).toBe(true);
  });

  it('finds stale open applications', () => {
    let data = createEmptyData();
    const add = (input: Partial<ApplicationInput>, today: string): ID => {
      const result = upsertApplication(data, appInput(input), ctxAt(today));
      data = result.data;
      return result.value.id;
    };
    const s1 = add({ companyName: 'S1', appliedAt: '2026-11-01' }, '2026-11-01');
    const s2 = add({ companyName: 'S2', appliedAt: '2026-11-15' }, '2026-11-15');
    const closed = add({ companyName: 'Closed', appliedAt: '2026-10-01' }, '2026-10-01');
    data = changeApplicationStatus(data, closed, 'rejected', ctxAt('2026-10-05'));
    const archived = add({ companyName: 'Archived', appliedAt: '2026-10-01' }, '2026-10-01');
    data = setApplicationArchived(data, archived, true, ctxAt('2026-10-02'));
    add({ companyName: 'Recent', appliedAt: '2026-11-28' }, '2026-11-28');

    const stale = findStaleApplications(data.applications, TODAY, 14);
    expect(stale.map((item) => [item.application.id, item.days])).toEqual([
      [s1, 30],
      [s2, 16],
    ]);
    expect(
      findStaleApplications(data.applications, TODAY, 20).map((i) => i.application.id),
    ).toEqual([s1]);
  });

  it('suggests follow-ups for contacts awaiting an answer', () => {
    let data = createEmptyData();
    const add = (
      name: string,
      status: ContactInput['relationshipStatus'],
      last: string | null,
    ): ID => {
      const result = upsertContact(
        data,
        contactInput({ fullName: name, relationshipStatus: status, lastInteractionAt: last }),
        ctxAt('2026-11-01'),
      );
      data = result.data;
      return result.value.id;
    };
    const c1 = add('c1', 'contacted', '2026-11-21');
    const c2 = add('c2', 'invite_sent', '2026-11-11');
    const c3 = add('c3', 'connected', '2026-11-27');
    add('c4', 'contacted', '2026-11-30');
    add('c5', 'responsive', '2026-11-01');
    const c6 = add('c6', 'contacted', '2026-11-01');
    add('c7', 'no_response', null);
    data = scheduleFollowUp(
      data,
      { applicationId: null, contactId: c6, dueDate: '2026-12-05', note: '' },
      ctxAt('2026-11-20'),
    ).data;

    const suggestions = suggestContactFollowUps(data, TODAY, [3, 7, 14]);
    expect(
      suggestions.map((s) => [s.contact.id, s.daysSinceLastInteraction, s.suggestedDays, s.reason]),
    ).toEqual([
      [c2, 20, 14, 'Convite ainda não aceito'],
      [c1, 10, 7, 'Aguardando resposta'],
      [c3, 4, 3, 'Conectado, sem mensagem recente'],
    ]);

    // Custom intervals change the threshold.
    expect(suggestContactFollowUps(data, TODAY, [5]).map((s) => s.contact.id)).toEqual([c2, c1]);
  });
});
