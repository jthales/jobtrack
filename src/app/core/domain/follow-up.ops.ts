import {
  AppData,
  FollowUp,
  FollowUpInput,
  FollowUpState,
  ID,
  ISODate,
  Interaction,
  InteractionInput,
  InteractionType,
} from '../models';
import { formatDate, maxDate } from '../utils/date.utils';
import { INTERACTION_META } from './catalog';
import { applyOutreach, linkContact } from './link.ops';
import { newEntity, OpContext, OpResult, replaceById } from './op-context';
import { appendEvent, createTimelineEvent } from './timeline.ops';

/** Interactions that mean the company/contact answered the candidate. */
export const RESPONSE_INTERACTIONS: readonly InteractionType[] = [
  'response_received',
  'interview_scheduled',
];

export function getFollowUpState(
  followUp: Pick<FollowUp, 'dueDate' | 'completedAt'>,
  today: ISODate,
): FollowUpState {
  if (followUp.completedAt) return 'done';
  if (followUp.dueDate < today) return 'overdue';
  if (followUp.dueDate === today) return 'due_today';
  return 'pending';
}

/** Follow-ups that still require an action (pending, due today or overdue). */
export function isOpenFollowUp(followUp: Pick<FollowUp, 'completedAt'>): boolean {
  return !followUp.completedAt;
}

export function scheduleFollowUp(
  data: AppData,
  input: FollowUpInput,
  ctx: OpContext,
): OpResult<FollowUp> {
  if (!input.applicationId && !input.contactId) {
    throw new Error('Um follow-up precisa estar ligado a uma candidatura ou a um contato.');
  }
  const followUp: FollowUp = {
    ...newEntity(ctx),
    applicationId: input.applicationId,
    contactId: input.contactId,
    dueDate: input.dueDate,
    note: input.note.trim(),
    completedAt: null,
    completionInteractionId: null,
  };
  let next: AppData = { ...data, followUps: [...data.followUps, followUp] };

  if (input.applicationId) {
    const contact = input.contactId
      ? data.contacts.find((c) => c.id === input.contactId)
      : undefined;
    next = appendEvent(
      next,
      createTimelineEvent(ctx, {
        applicationId: input.applicationId,
        kind: 'follow_up_scheduled',
        date: ctx.today,
        title: `Follow-up agendado para ${formatDate(input.dueDate)}${contact ? ` com ${contact.fullName}` : ''}`,
        notes: followUp.note,
        contactId: input.contactId,
        followUpId: followUp.id,
      }),
    );
  }
  return { data: next, value: followUp };
}

export function updateFollowUp(
  data: AppData,
  id: ID,
  patch: Partial<Pick<FollowUp, 'dueDate' | 'note' | 'contactId' | 'applicationId'>>,
  ctx: OpContext,
): AppData {
  return {
    ...data,
    followUps: replaceById(data.followUps, id, (followUp) => ({
      ...followUp,
      ...patch,
      note: patch.note !== undefined ? patch.note.trim() : followUp.note,
      updatedAt: ctx.now,
    })),
  };
}

export function deleteFollowUp(data: AppData, id: ID): AppData {
  return { ...data, followUps: data.followUps.filter((followUp) => followUp.id !== id) };
}

/**
 * Registers an interaction and propagates its side effects:
 * contact/application dates, relationship status, first response,
 * automatic contact linking and the optional next follow-up.
 */
export function recordInteraction(
  data: AppData,
  input: InteractionInput,
  ctx: OpContext,
): OpResult<Interaction> {
  if (!input.contactId && !input.applicationId) {
    throw new Error('Selecione um contato ou uma candidatura para registrar a interação.');
  }
  const date = input.date || ctx.today;
  const interaction: Interaction = {
    ...newEntity(ctx),
    contactId: input.contactId,
    applicationId: input.applicationId,
    type: input.type,
    date,
    notes: input.notes.trim(),
  };
  const meta = INTERACTION_META[input.type];
  let next: AppData = { ...data, interactions: [...data.interactions, interaction] };

  if (input.contactId) {
    next = {
      ...next,
      contacts: replaceById(next.contacts, input.contactId, (contact) => {
        const isLatest = !contact.lastInteractionAt || date >= contact.lastInteractionAt;
        return {
          ...contact,
          firstContactAt:
            contact.firstContactAt && contact.firstContactAt <= date
              ? contact.firstContactAt
              : date,
          lastInteractionAt: maxDate(contact.lastInteractionAt, date),
          relationshipStatus: isLatest ? meta.relationship : contact.relationshipStatus,
          updatedAt: ctx.now,
        };
      }),
    };
  }

  if (input.applicationId) {
    next = {
      ...next,
      applications: replaceById(next.applications, input.applicationId, (app) => ({
        ...app,
        lastInteractionAt: maxDate(app.lastInteractionAt, date),
        firstResponseAt:
          RESPONSE_INTERACTIONS.includes(input.type) &&
          (!app.firstResponseAt || date < app.firstResponseAt)
            ? date
            : app.firstResponseAt,
        updatedAt: ctx.now,
      })),
    };
    if (input.contactId) {
      next = linkContact(next, input.applicationId, input.contactId, ctx);
      if (meta.outreach) {
        next = applyOutreach(next, input.applicationId, input.contactId, meta.outreach, date, ctx);
      }
    }
  }

  if (input.nextFollowUp) {
    next = scheduleFollowUp(
      next,
      {
        applicationId: input.applicationId,
        contactId: input.contactId,
        dueDate: input.nextFollowUp.dueDate,
        note: input.nextFollowUp.note,
      },
      ctx,
    ).data;
  }

  return { data: next, value: interaction };
}

export interface CompleteFollowUpInput {
  type: InteractionType;
  date: ISODate;
  notes: string;
  nextFollowUp: InteractionInput['nextFollowUp'];
}

/** "Marcar como realizado": registers the interaction, closes the follow-up and schedules the next one. */
export function completeFollowUp(
  data: AppData,
  id: ID,
  input: CompleteFollowUpInput,
  ctx: OpContext,
): AppData {
  const followUp = data.followUps.find((item) => item.id === id);
  if (!followUp) throw new Error('Follow-up não encontrado.');
  if (followUp.completedAt) return data;

  const { data: withInteraction, value: interaction } = recordInteraction(
    data,
    {
      contactId: followUp.contactId,
      applicationId: followUp.applicationId,
      type: input.type,
      date: input.date,
      notes: input.notes || followUp.note,
      nextFollowUp: input.nextFollowUp,
    },
    ctx,
  );

  let next: AppData = {
    ...withInteraction,
    followUps: replaceById(withInteraction.followUps, id, (item) => ({
      ...item,
      completedAt: ctx.now,
      completionInteractionId: interaction.id,
      updatedAt: ctx.now,
    })),
  };

  if (followUp.applicationId) {
    const contact = followUp.contactId
      ? data.contacts.find((c) => c.id === followUp.contactId)
      : undefined;
    next = appendEvent(
      next,
      createTimelineEvent(ctx, {
        applicationId: followUp.applicationId,
        kind: 'follow_up_completed',
        date: input.date || ctx.today,
        title: `Follow-up realizado${contact ? ` com ${contact.fullName}` : ''}`,
        notes: followUp.note,
        contactId: followUp.contactId,
        followUpId: followUp.id,
      }),
    );
  }
  return next;
}

/** Reopens a completed follow-up (undo). The interaction stays in the history. */
export function reopenFollowUp(data: AppData, id: ID, ctx: OpContext): AppData {
  return {
    ...data,
    followUps: replaceById(data.followUps, id, (item) => ({
      ...item,
      completedAt: null,
      completionInteractionId: null,
      updatedAt: ctx.now,
    })),
  };
}

export function updateInteraction(
  data: AppData,
  id: ID,
  patch: Partial<Pick<Interaction, 'type' | 'date' | 'notes'>>,
  ctx: OpContext,
): AppData {
  return {
    ...data,
    interactions: replaceById(data.interactions, id, (interaction) => ({
      ...interaction,
      ...patch,
      notes: patch.notes !== undefined ? patch.notes.trim() : interaction.notes,
      updatedAt: ctx.now,
    })),
  };
}

export function deleteInteraction(data: AppData, id: ID): AppData {
  return {
    ...data,
    interactions: data.interactions.filter((interaction) => interaction.id !== id),
    followUps: data.followUps.map((followUp) =>
      followUp.completionInteractionId === id
        ? { ...followUp, completionInteractionId: null }
        : followUp,
    ),
  };
}
