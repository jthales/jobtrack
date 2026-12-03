import { Entity } from './common.model';

export const TEMPLATE_CATEGORIES = [
  'linkedin_connection',
  'first_message',
  'resume_submission',
  'follow_up_application',
  'follow_up_interview',
  'thanks_connection',
  'thanks_interview',
  'status_inquiry',
  'custom',
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TEMPLATE_LANGUAGES = ['pt', 'en'] as const;
export type TemplateLanguage = (typeof TEMPLATE_LANGUAGES)[number];

export const TEMPLATE_VARIABLES = [
  'recruiterName',
  'companyName',
  'jobTitle',
  'applicationDate',
  'candidateName',
  'relevantSkills',
  'candidatePitch',
  'candidateSummary',
  'candidateHighlights',
  'portfolioUrl',
] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

/** Filled from "Meu perfil" (not typed per message). */
export const PROFILE_VARIABLES = [
  'candidatePitch',
  'candidateSummary',
  'candidateHighlights',
  'portfolioUrl',
] as const satisfies readonly TemplateVariable[];
export type ProfileVariable = (typeof PROFILE_VARIABLES)[number];

/**
 * When one of these is empty, the paragraph that uses it is left out of the
 * message (instead of showing the placeholder): the text still reads well
 * before the profile is filled or when the job shares no skill with it.
 */
export const OPTIONAL_VARIABLES: readonly TemplateVariable[] = [
  ...PROFILE_VARIABLES,
  'relevantSkills',
];

export type TemplateVariables = Partial<Record<TemplateVariable, string>>;

export interface MessageTemplate extends Entity {
  name: string;
  category: TemplateCategory;
  language: TemplateLanguage;
  body: string;
  /** Built-in template shipped with the app (can be edited and restored). */
  isDefault: boolean;
}

export interface TemplateInput {
  name: string;
  category: TemplateCategory;
  language: TemplateLanguage;
  body: string;
}

/** LinkedIn limits connection notes to 300 characters. */
export const LINKEDIN_CONNECTION_LIMIT = 300;
