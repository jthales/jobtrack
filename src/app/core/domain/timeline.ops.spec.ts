import { AppData, ApplicationInput } from '../models';
import { changeApplicationStatus, upsertApplication } from './application.ops';
import { INTERACTION_META, STATUS_META, TIMELINE_KIND_META } from './catalog';
import { recordInteraction } from './follow-up.ops';
import { createEmptyData, OpContext } from './op-context';
import {
  addManualEvent,
  buildApplicationTimeline,
  deleteTimelineEvent,
  isManualKind,
  updateTimelineEvent,
} from './timeline.ops';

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

function setup() {
  let data: AppData = createEmptyData('2026-11-01T12:00:00.000Z');
  const app = upsertApplication(data, appInput(), ctxAt('2026-11-01'));
  data = app.data;
  const other = upsertApplication(data, appInput({ jobTitle: 'Other role' }), ctxAt('2026-11-01'));
  data = other.data;

  const interaction = recordInteraction(
    data,
    {
      contactId: null,
      applicationId: app.value.id,
      type: 'message_sent',
      date: '2026-11-05',
      notes: 'oi',
      nextFollowUp: null,
    },
    ctxAt('2026-11-05'),
  );
  data = interaction.data;
  data = changeApplicationStatus(data, app.value.id, 'screening', ctxAt('2026-11-10'));
  const manual = addManualEvent(
    data,
    app.value.id,
    {
      kind: 'interview',
      title: 'Entrevista técnica',
      date: '2026-11-07',
      notes: ' system design ',
    },
    ctxAt('2026-11-08'),
  );
  data = manual.data;
  data = changeApplicationStatus(data, other.value.id, 'rejected', ctxAt('2026-11-09'));
  return { data, appId: app.value.id, interaction: interaction.value, manual: manual.value };
}

describe('timeline.ops', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('merges events and interactions of one application sorted by date', () => {
    const { data, appId, interaction, manual } = setup();
    const items = buildApplicationTimeline(data.timelineEvents, data.interactions, appId);

    expect(items.map((i) => i.date)).toEqual([
      '2026-11-10',
      '2026-11-07',
      '2026-11-05',
      '2026-11-01',
    ]);
    expect(items.every((i) => i.event === null || i.event.applicationId === appId)).toBe(true);

    const [status, interview, message, created] = items;
    expect(status).toMatchObject({
      source: 'event',
      title: 'Candidatura enviada → Seleção',
      icon: STATUS_META.screening.icon,
      color: STATUS_META.screening.color,
      canDelete: false,
      canEditTitle: false,
    });
    expect(interview).toMatchObject({
      id: manual.id,
      notes: 'system design',
      canDelete: true,
      canEditTitle: true,
    });
    expect(message).toMatchObject({
      id: interaction.id,
      source: 'interaction',
      title: INTERACTION_META.message_sent.label,
      icon: INTERACTION_META.message_sent.icon,
      notes: 'oi',
      canDelete: true,
      canEditTitle: false,
      interaction,
    });
    expect(created).toMatchObject({
      icon: TIMELINE_KIND_META.created.icon,
      color: STATUS_META.applied.color,
    });

    const asc = buildApplicationTimeline(data.timelineEvents, data.interactions, appId, 'asc');
    expect(asc.map((i) => i.id)).toEqual([...items].reverse().map((i) => i.id));
  });

  it('orders same-day items by creation time', () => {
    const { data, appId } = setup();
    let next = addManualEvent(
      data,
      appId,
      { kind: 'manual', title: 'A', date: '2026-11-20', notes: '' },
      ctxAt('2026-11-20', '09:00:00'),
    ).data;
    next = addManualEvent(
      next,
      appId,
      { kind: 'manual', title: 'B', date: '2026-11-20', notes: '' },
      ctxAt('2026-11-20', '15:00:00'),
    ).data;
    const items = buildApplicationTimeline(next.timelineEvents, next.interactions, appId);
    expect(items.slice(0, 2).map((i) => i.title)).toEqual(['B', 'A']);
  });

  it('fills defaults for manual events', () => {
    const { data, appId } = setup();
    const interview = addManualEvent(
      data,
      appId,
      { kind: 'interview', title: '  ', date: '', notes: '' },
      ctxAt('2026-11-20'),
    );
    expect(interview.value).toMatchObject({
      title: TIMELINE_KIND_META.interview.label,
      date: '2026-11-20',
      kind: 'interview',
    });
    const manual = addManualEvent(
      data,
      appId,
      { kind: 'manual', title: '', date: '2026-11-19', notes: '' },
      ctxAt('2026-11-20'),
    );
    expect(manual.value.title).toBe(TIMELINE_KIND_META.manual.label);
  });

  it('only lets manual events change title/date, but every event accepts notes', () => {
    const { data, manual } = setup();
    const statusEvent = data.timelineEvents.find(
      (e) => e.kind === 'status_change' && e.toStatus === 'screening',
    );
    const statusId = statusEvent?.id ?? '';
    const ctx = ctxAt('2026-11-21');

    const edited = updateTimelineEvent(
      data,
      statusId,
      { title: 'Hacked', date: '2020-01-01', notes: '  recrutador ligou ' },
      ctx,
    );
    expect(edited.timelineEvents.find((e) => e.id === statusId)).toMatchObject({
      title: statusEvent?.title,
      date: statusEvent?.date,
      notes: 'recrutador ligou',
      updatedAt: ctx.now,
    });

    const manualEdited = updateTimelineEvent(
      data,
      manual.id,
      { title: 'Painel final', date: '2026-11-09' },
      ctx,
    );
    expect(manualEdited.timelineEvents.find((e) => e.id === manual.id)).toMatchObject({
      title: 'Painel final',
      date: '2026-11-09',
      notes: 'system design',
    });

    const blankTitle = updateTimelineEvent(data, manual.id, { title: '   ' }, ctx);
    expect(blankTitle.timelineEvents.find((e) => e.id === manual.id)?.title).toBe(
      'Entrevista técnica',
    );
  });

  it('only deletes manual events', () => {
    const { data, manual } = setup();
    const statusId = data.timelineEvents.find((e) => e.kind === 'status_change')?.id ?? '';
    expect(deleteTimelineEvent(data, statusId)).toBe(data);
    expect(deleteTimelineEvent(data, 'missing')).toBe(data);
    const next = deleteTimelineEvent(data, manual.id);
    expect(next.timelineEvents.find((e) => e.id === manual.id)).toBeUndefined();
    expect(next.timelineEvents).toHaveLength(data.timelineEvents.length - 1);
  });

  it('identifies manual kinds', () => {
    expect(isManualKind('manual')).toBe(true);
    expect(isManualKind('interview')).toBe(true);
    expect(isManualKind('status_change')).toBe(false);
    expect(isManualKind('created')).toBe(false);
  });
});
