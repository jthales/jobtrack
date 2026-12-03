import { Application } from './application.model';
import { ISODateTime } from './common.model';
import { Company } from './company.model';
import { ApplicationContact, RecruiterContact } from './contact.model';
import { FollowUp } from './follow-up.model';
import { Interaction } from './interaction.model';
import { UserSettings } from './settings.model';
import { MessageTemplate } from './template.model';
import { TimelineEvent } from './timeline.model';

/** Current version of the persisted data format. Bump it and add a migration on changes. */
export const CURRENT_SCHEMA_VERSION = 4;

/** Whole user dataset. This is what gets persisted and exported. */
export interface AppData {
  schemaVersion: number;
  updatedAt: ISODateTime;
  applications: Application[];
  companies: Company[];
  contacts: RecruiterContact[];
  applicationContacts: ApplicationContact[];
  interactions: Interaction[];
  followUps: FollowUp[];
  timelineEvents: TimelineEvent[];
  templates: MessageTemplate[];
  settings: UserSettings;
}

/** Collections that hold entities with ids (used by import/merge). */
export const ENTITY_COLLECTIONS = [
  'applications',
  'companies',
  'contacts',
  'applicationContacts',
  'interactions',
  'followUps',
  'timelineEvents',
  'templates',
] as const;
export type EntityCollection = (typeof ENTITY_COLLECTIONS)[number];

/** Envelope of a JSON backup file. */
export interface BackupFile {
  app: 'jobtrack';
  schemaVersion: number;
  exportedAt: ISODateTime;
  data: AppData;
}

export type ImportMode = 'merge' | 'replace';
