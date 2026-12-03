import { Entity, ID, ISODate, ISODateTime } from './common.model';

/**
 * Pipeline stages in display order. The standard cycle is
 * applied → screening → hr_interview → technical_interview → final_interview
 * (see `PROCESS_CYCLE`); the other stages are optional detours.
 */
export const APPLICATION_STATUSES = [
  'saved',
  'applied',
  'recruiter_contact',
  'screening',
  'hr_interview',
  'technical_assessment',
  'technical_interview',
  'final_interview',
  'offer',
  'hired',
  'rejected',
  'withdrawn',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const WORK_MODELS = ['remote', 'hybrid', 'onsite'] as const;
export type WorkModel = (typeof WORK_MODELS)[number];

export const CONTRACT_TYPES = [
  'clt',
  'pj',
  'contractor',
  'b2b',
  'freelance',
  'w2',
  'other',
] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const SENIORITY_LEVELS = ['junior', 'mid', 'senior', 'lead', 'staff'] as const;
export type SeniorityLevel = (typeof SENIORITY_LEVELS)[number];

export const PLATFORMS = [
  'linkedin',
  'indeed',
  'glassdoor',
  'wellfound',
  'company_site',
  'referral',
  'other',
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const COMMON_CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'CAD'] as const;

/** Why a process did not move forward (informed by the company or the candidate's own reading). */
export const REJECTION_REASONS = [
  'experience',
  'technical',
  'tech_stack',
  'language',
  'communication',
  'culture_fit',
  'salary',
  'location',
  'profile_mismatch',
  'position_filled',
  'position_closed',
  'other',
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const FEEDBACK_STATUSES = ['pending', 'received', 'not_provided'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** What was learned from a rejection, used by the rejection analysis and the AI report. */
export interface RejectionInfo {
  reasons: RejectionReason[];
  feedbackStatus: FeedbackStatus;
  /** What the company or recruiter said. */
  feedback: string;
  /** The candidate's own analysis: what to improve next time. */
  lessons: string;
  feedbackAt: ISODate | null;
  updatedAt: ISODateTime;
}

export type RejectionInput = Omit<RejectionInfo, 'updatedAt'>;

export interface Application extends Entity {
  /** Reference to {@link Company}. One company may have many applications. */
  companyId: ID;
  jobTitle: string;
  jobUrl: string;
  description: string;
  location: string;
  country: string;
  workModel: WorkModel;
  contractType: ContractType;
  salaryMin: number | null;
  salaryMax: number | null;
  /** ISO 4217 code or free text when the user picks "other". */
  currency: string;
  techStack: string[];
  seniority: SeniorityLevel;

  appliedAt: ISODate | null;
  platform: Platform;
  /** Free-text name of the platform when `platform === 'other'`. */
  platformOther: string;
  trackingUrl: string;
  status: ApplicationStatus;
  statusChangedAt: ISODateTime;
  resumeVersion: string;
  notes: string;
  priority: Priority;
  lastInteractionAt: ISODate | null;
  /** First time the company answered (used for response-time statistics). */
  firstResponseAt: ISODate | null;

  archived: boolean;
  archivedAt: ISODateTime | null;
  /** Filled when the process ends in a rejection (kept if it is reopened). */
  rejection: RejectionInfo | null;
}

/** Data accepted by the application form (company is passed by name). */
export interface ApplicationInput {
  companyName: string;
  jobTitle: string;
  jobUrl: string;
  description: string;
  location: string;
  country: string;
  workModel: WorkModel;
  contractType: ContractType;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
  techStack: string[];
  seniority: SeniorityLevel;
  appliedAt: ISODate | null;
  platform: Platform;
  platformOther: string;
  trackingUrl: string;
  status: ApplicationStatus;
  resumeVersion: string;
  notes: string;
  priority: Priority;
  lastInteractionAt: ISODate | null;
  /** When set, creates/updates the application-level follow-up. `null` keeps none. */
  nextFollowUpAt: ISODate | null;
}
