import {
  AppData,
  ID,
  Interaction,
  ManualEventInput,
  MANUAL_EVENT_KINDS,
  ManualEventKind,
  TimelineEvent,
  TimelineEventKind,
} from '../models';
import { INTERACTION_META, STATUS_META, TIMELINE_KIND_META } from './catalog';
import { newEntity, OpContext, OpResult, replaceById } from './op-context';

export type TimelineEventFields = Pick<TimelineEvent, 'applicationId' | 'kind' | 'date' | 'title'> &
  Partial<Pick<TimelineEvent, 'notes' | 'fromStatus' | 'toStatus' | 'contactId' | 'followUpId'>>;

export function createTimelineEvent(ctx: OpContext, fields: TimelineEventFields): TimelineEvent {
  return {
    ...newEntity(ctx),
    notes: '',
    fromStatus: null,
    toStatus: null,
    contactId: null,
    followUpId: null,
    ...fields,
  };
}

export function appendEvent(data: AppData, event: TimelineEvent): AppData {
  return { ...data, timelineEvents: [...data.timelineEvents, event] };
}

export function isManualKind(kind: TimelineEventKind): kind is ManualEventKind {
  return (MANUAL_EVENT_KINDS as readonly string[]).includes(kind);
}

export function addManualEvent(
  data: AppData,
  applicationId: ID,
  input: ManualEventInput,
  ctx: OpContext,
): OpResult<TimelineEvent> {
  const title = input.title.trim() || TIMELINE_KIND_META[input.kind].label;
  const event = createTimelineEvent(ctx, {
    applicationId,
    kind: input.kind,
    date: input.date || ctx.today,
    title,
    notes: input.notes.trim(),
  });
  return { data: appendEvent(data, event), value: event };
}

/** Notes are editable for every event; title/date only for manual ones. */
export function updateTimelineEvent(
  data: AppData,
  id: ID,
  patch: Partial<Pick<TimelineEvent, 'title' | 'notes' | 'date'>>,
  ctx: OpContext,
): AppData {
  return {
    ...data,
    timelineEvents: replaceById(data.timelineEvents, id, (event) => {
      const manual = isManualKind(event.kind);
      return {
        ...event,
        notes: patch.notes !== undefined ? patch.notes.trim() : event.notes,
        title: manual && patch.title?.trim() ? patch.title.trim() : event.title,
        date: manual && patch.date ? patch.date : event.date,
        updatedAt: ctx.now,
      };
    }),
  };
}

/** Only manual events can be removed — automatic history is preserved. */
export function deleteTimelineEvent(data: AppData, id: ID): AppData {
  const event = data.timelineEvents.find((item) => item.id === id);
  if (!event || !isManualKind(event.kind)) return data;
  return { ...data, timelineEvents: data.timelineEvents.filter((item) => item.id !== id) };
}

export interface TimelineItem {
  id: ID;
  source: 'event' | 'interaction';
  date: string;
  createdAt: string;
  title: string;
  notes: string;
  icon: string;
  color: string | null;
  contactId: ID | null;
  event: TimelineEvent | null;
  interaction: Interaction | null;
  canEditTitle: boolean;
  canDelete: boolean;
}

/** Merges automatic events, manual events and interactions into a single sorted timeline. */
export function buildApplicationTimeline(
  events: TimelineEvent[],
  interactions: Interaction[],
  applicationId: ID,
  order: 'asc' | 'desc' = 'desc',
): TimelineItem[] {
  const items: TimelineItem[] = [];

  for (const event of events) {
    if (event.applicationId !== applicationId) continue;
    const manual = isManualKind(event.kind);
    items.push({
      id: event.id,
      source: 'event',
      date: event.date,
      createdAt: event.createdAt,
      title: event.title,
      notes: event.notes,
      icon:
        event.toStatus && event.kind === 'status_change'
          ? STATUS_META[event.toStatus].icon
          : TIMELINE_KIND_META[event.kind].icon,
      color: event.toStatus ? STATUS_META[event.toStatus].color : null,
      contactId: event.contactId,
      event,
      interaction: null,
      canEditTitle: manual,
      canDelete: manual,
    });
  }

  for (const interaction of interactions) {
    if (interaction.applicationId !== applicationId) continue;
    const meta = INTERACTION_META[interaction.type];
    items.push({
      id: interaction.id,
      source: 'interaction',
      date: interaction.date,
      createdAt: interaction.createdAt,
      title: meta.label,
      notes: interaction.notes,
      icon: meta.icon,
      color: null,
      contactId: interaction.contactId,
      event: null,
      interaction,
      canEditTitle: false,
      canDelete: true,
    });
  }

  const direction = order === 'asc' ? 1 : -1;
  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -direction : direction;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -direction : direction;
    return 0;
  });
}
