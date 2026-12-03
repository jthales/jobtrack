import { AppData, ApplicationInput, ApplicationStatus, ID } from '../models';
import { changeApplicationStatus, findRewind, upsertApplication } from './application.ops';
import { recordInteraction } from './follow-up.ops';
import { createEmptyData, OpContext } from './op-context';
import { buildStatusHistory } from './stats';

let seq = 0;
const ctxAt = (today: string, time = '12:00:00'): OpContext => ({
  now: `${today}T${time}.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

const INPUT: ApplicationInput = {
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
};

function setup(): { data: AppData; id: ID } {
  const { data, value } = upsertApplication(
    createEmptyData('2026-11-01T12:00:00.000Z'),
    INPUT,
    ctxAt('2026-11-01', '09:00:00'),
  );
  return { data, id: value.id };
}

/** Applies a sequence of moves, one per day starting on 2026-11-02. */
function moves(data: AppData, id: ID, statuses: ApplicationStatus[], startDay = 2): AppData {
  return statuses.reduce(
    (acc, status, index) =>
      changeApplicationStatus(
        acc,
        id,
        status,
        ctxAt(`2026-11-${String(startDay + index).padStart(2, '0')}`),
      ),
    data,
  );
}

const statusTitles = (data: AppData) =>
  data.timelineEvents.filter((e) => e.kind === 'status_change').map((e) => e.title);

describe('status history (forward and back)', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('records forward moves as "A → B"', () => {
    const { data, id } = setup();
    const next = moves(data, id, ['screening', 'hr_interview']);
    expect(statusTitles(next)).toEqual([
      'Candidatura enviada → Seleção',
      'Seleção → Entrevista com RH',
    ]);
    expect(findRewind(next, id, 'technical_interview')).toBeNull();
  });

  it('going back to a visited stage is a correction: the undone moves leave the history', () => {
    const { data, id } = setup();
    const advanced = moves(data, id, ['screening', 'hr_interview', 'technical_interview']);
    const back = changeApplicationStatus(advanced, id, 'screening', ctxAt('2026-11-10'));

    const app = back.applications[0];
    expect(app.status).toBe('screening');
    expect(statusTitles(back)).toEqual(['Candidatura enviada → Seleção']);
    // Time in the stage counts from when it was really entered.
    expect(app.statusChangedAt).toBe('2026-11-02T12:00:00.000Z');
    // The funnel no longer thinks the process reached interviews.
    const history = buildStatusHistory(back.applications, back.timelineEvents).get(id);
    expect([...(history ?? [])].sort()).toEqual(['applied', 'screening']);
  });

  it('a misclick forward and back leaves no trace and resets the first response', () => {
    const { data, id } = setup();
    const forward = changeApplicationStatus(data, id, 'screening', ctxAt('2026-11-05'));
    expect(forward.applications[0].firstResponseAt).toBe('2026-11-05');

    const back = changeApplicationStatus(forward, id, 'applied', ctxAt('2026-11-05'));
    expect(statusTitles(back)).toEqual([]);
    expect(back.applications[0].firstResponseAt).toBeNull();
  });

  it('keeps a first response that came from a logged answer', () => {
    const { data, id } = setup();
    let next = recordInteraction(
      data,
      {
        contactId: null,
        applicationId: id,
        type: 'response_received',
        date: '2026-11-03',
        notes: '',
        nextFollowUp: null,
      },
      ctxAt('2026-11-03'),
    ).data;
    next = moves(next, id, ['screening', 'applied'], 4);
    expect(next.applications[0].firstResponseAt).toBe('2026-11-03');
  });

  it('records going back to a stage never visited (not a correction)', () => {
    const { data, id } = setup();
    const next = moves(data, id, ['hr_interview', 'screening']);
    expect(statusTitles(next)).toEqual([
      'Candidatura enviada → Entrevista com RH',
      'Entrevista com RH → Seleção',
    ]);
  });

  it('reopening a closed process is recorded, and a rejection is never erased by going back', () => {
    const { data, id } = setup();
    const next = moves(data, id, ['screening', 'hr_interview', 'rejected', 'hr_interview']);
    expect(statusTitles(next).at(-1)).toBe('Reprovado → Entrevista com RH');

    expect(findRewind(next, id, 'screening')).toBeNull();
    const back = changeApplicationStatus(next, id, 'screening', ctxAt('2026-11-20'));
    expect(statusTitles(back)).toContain('Entrevista com RH → Reprovado');
    expect(statusTitles(back).at(-1)).toBe('Entrevista com RH → Seleção');
  });

  it('the application form applies the same rule', () => {
    const { data, id } = setup();
    const advanced = moves(data, id, ['screening', 'hr_interview']);
    const edited = upsertApplication(
      advanced,
      { ...INPUT, status: 'screening' },
      ctxAt('2026-11-10'),
      id,
    );
    expect(edited.value.status).toBe('screening');
    expect(statusTitles(edited.data)).toEqual(['Candidatura enviada → Seleção']);
  });
});
