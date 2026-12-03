import { ApplicationStatus } from './application.model';
import { Entity, ID, ISODate } from './common.model';

export const TIMELINE_EVENT_KINDS = [
  'created',
  'status_change',
  'follow_up_scheduled',
  'follow_up_completed',
  'contact_linked',
  'contact_unlinked',
  'archived',
  'unarchived',
  'interview',
  'manual',
] as const;
export type TimelineEventKind = (typeof TIMELINE_EVENT_KINDS)[number];

/** Kinds the user can create by hand. */
export const MANUAL_EVENT_KINDS = ['manual', 'interview'] as const;
export type ManualEventKind = (typeof MANUAL_EVENT_KINDS)[number];

/**
 * Application history entry. Interactions are stored separately and merged
 * into the timeline at read time, so they are never duplicated.
 */
export interface TimelineEvent extends Entity {
  applicationId: ID;
  kind: TimelineEventKind;
  date: ISODate;
  title: string;
  notes: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  contactId: ID | null;
  followUpId: ID | null;
}

export interface ManualEventInput {
  kind: ManualEventKind;
  title: string;
  date: ISODate;
  notes: string;
}
