import { Entity, ID, ISODate, ISODateTime } from './common.model';

export interface FollowUp extends Entity {
  applicationId: ID | null;
  contactId: ID | null;
  dueDate: ISODate;
  note: string;
  completedAt: ISODateTime | null;
  /** Interaction registered when the follow-up was marked as done. */
  completionInteractionId: ID | null;
}

/** Derived (never persisted) state of a follow-up relative to today. */
export type FollowUpState = 'pending' | 'due_today' | 'overdue' | 'done';

export interface FollowUpInput {
  applicationId: ID | null;
  contactId: ID | null;
  dueDate: ISODate;
  note: string;
}
