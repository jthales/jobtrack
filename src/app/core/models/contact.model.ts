import { Entity, ID, ISODate } from './common.model';

export const CONTACT_TYPES = [
  'recruiter',
  'talent_acquisition',
  'hr_manager',
  'engineering_manager',
  'tech_lead',
  'employee_referral',
  'other',
] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

export const RELATIONSHIP_STATUSES = [
  'new',
  'invite_sent',
  'connected',
  'contacted',
  'responsive',
  'no_response',
  'inactive',
] as const;
export type RelationshipStatus = (typeof RELATIONSHIP_STATUSES)[number];

export interface RecruiterContact extends Entity {
  fullName: string;
  companyId: ID | null;
  jobTitle: string;
  contactType: ContactType;
  linkedinUrl: string;
  email: string;
  whatsapp: string;
  country: string;
  notes: string;
  firstContactAt: ISODate | null;
  lastInteractionAt: ISODate | null;
  relationshipStatus: RelationshipStatus;
}

export interface ContactInput {
  fullName: string;
  companyName: string;
  jobTitle: string;
  contactType: ContactType;
  linkedinUrl: string;
  email: string;
  whatsapp: string;
  country: string;
  notes: string;
  firstContactAt: ISODate | null;
  lastInteractionAt: ISODate | null;
  relationshipStatus: RelationshipStatus;
}

/**
 * Where the outreach to a contact stands *for a specific application*:
 * find who is recruiting → connect → send message/CV → ask for feedback → get an answer.
 */
export const OUTREACH_STATUSES = [
  'to_contact',
  'invite_sent',
  'invite_accepted',
  'message_sent',
  'resume_sent',
  'feedback_requested',
  'replied',
] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

/** N:N link between an application and a contact. */
export interface ApplicationContact extends Entity {
  applicationId: ID;
  contactId: ID;
  outreachStatus: OutreachStatus;
  /** Date of the last outreach status change (latest action wins). */
  outreachUpdatedAt: ISODate | null;
}

/** A contact row edited inside the application form. */
export interface ApplicationContactDraft {
  /** Existing contact, or `null` to create a new one from the fields below. */
  contactId: ID | null;
  fullName: string;
  contactType: ContactType;
  linkedinUrl: string;
  outreachStatus: OutreachStatus;
}
