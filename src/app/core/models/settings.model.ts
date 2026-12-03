import { TemplateLanguage } from './template.model';

export type ThemePreference = 'light' | 'dark' | 'system';

/** How you introduce yourself in one language. */
export interface ProfileText {
  /** One sentence about who you are (short enough for a LinkedIn invite). */
  pitch: string;
  /** Two or three sentences about your background. */
  summary: string;
  /** Results worth mentioning, one per line. */
  highlights: string;
}

/** Professional profile used to give recruiters context in the message templates. */
export interface CandidateProfile {
  portfolioUrl: string;
  /** Main technologies, matched against the stack of each job. */
  skills: string[];
  pt: ProfileText;
  en: ProfileText;
}

export const EMPTY_PROFILE_TEXT: ProfileText = { pitch: '', summary: '', highlights: '' };

export const EMPTY_PROFILE: CandidateProfile = {
  portfolioUrl: '',
  skills: [],
  pt: EMPTY_PROFILE_TEXT,
  en: EMPTY_PROFILE_TEXT,
};

/** Recommended pitch length so the LinkedIn invite stays under the limit. */
export const PITCH_RECOMMENDED_LENGTH = 160;

export interface UserSettings {
  candidateName: string;
  profile: CandidateProfile;
  /** Used to identify international opportunities. */
  homeCountry: string;
  theme: ThemePreference;
  defaultCurrency: string;
  templateLanguage: TemplateLanguage;
  /** Follow-up suggestions offered as quick options (in days). */
  followUpIntervals: number[];
  defaultFollowUpDays: number;
  /** Days without activity before an application is flagged as stale. */
  staleThresholdDays: number;
  /** Notify about due follow-ups when the app opens. */
  inAppNotifications: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  candidateName: '',
  profile: EMPTY_PROFILE,
  homeCountry: 'Brasil',
  theme: 'system',
  defaultCurrency: 'BRL',
  templateLanguage: 'pt',
  followUpIntervals: [3, 7, 14],
  defaultFollowUpDays: 7,
  staleThresholdDays: 14,
  inAppNotifications: true,
};
