import { Entity, ID, ISODate } from './common.model';

export const INTERACTION_TYPES = [
  'connection_sent',
  'connection_accepted',
  'message_sent',
  'resume_sent',
  'feedback_requested',
  'response_received',
  'follow_up_done',
  'interview_scheduled',
  'no_response',
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

/** A touch-point with a contact and/or an application. Never sent automatically. */
export interface Interaction extends Entity {
  contactId: ID | null;
  applicationId: ID | null;
  type: InteractionType;
  date: ISODate;
  notes: string;
}

export interface InteractionInput {
  contactId: ID | null;
  applicationId: ID | null;
  type: InteractionType;
  date: ISODate;
  notes: string;
  /** Optionally schedules the next follow-up in the same operation. */
  nextFollowUp: FollowUpSchedule | null;
}

export interface FollowUpSchedule {
  dueDate: ISODate;
  note: string;
}
