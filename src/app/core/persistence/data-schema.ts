import {
  AppData,
  Application,
  APPLICATION_STATUSES,
  ApplicationContact,
  CandidateProfile,
  Company,
  CONTACT_TYPES,
  CONTRACT_TYPES,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  Entity,
  FEEDBACK_STATUSES,
  FollowUp,
  ID,
  Interaction,
  INTERACTION_TYPES,
  MessageTemplate,
  OUTREACH_STATUSES,
  PLATFORMS,
  PRIORITIES,
  ProfileText,
  RecruiterContact,
  REJECTION_REASONS,
  RejectionInfo,
  RejectionReason,
  RELATIONSHIP_STATUSES,
  SENIORITY_LEVELS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_LANGUAGES,
  TIMELINE_EVENT_KINDS,
  TimelineEvent,
  UserSettings,
  WORK_MODELS,
} from '../models';
import { isISODate, toLocalISODate } from '../utils/date.utils';
import { parseTags } from '../utils/text.utils';
import { isValidHttpUrl, normalizeUrl } from '../utils/url.utils';

/*
 * Defensive normalisers used when loading persisted data and importing backups.
 * Every field is type-checked; invalid values fall back to safe defaults and
 * records without the minimum required data are discarded.
 */

type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const MAX_TEXT = 20_000;

function str(value: unknown, fallback = '', max = MAX_TEXT): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
    return Number(value);
  return null;
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function oneOfOrNull<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function date(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  if (isISODate(value)) return value;
  return toLocalISODate(value);
}

function dateTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

function url(value: unknown): string {
  const normalized = normalizeUrl(str(value, '', 2048));
  return isValidHttpUrl(normalized) ? normalized : '';
}

function id(value: unknown): ID | null {
  return typeof value === 'string' && value.trim() && value.length <= 128 ? value : null;
}

function entity(raw: UnknownRecord, now: string): Entity | null {
  const entityId = id(raw['id']);
  if (!entityId) return null;
  const createdAt = dateTime(raw['createdAt'], now);
  return { id: entityId, createdAt, updatedAt: dateTime(raw['updatedAt'], createdAt) };
}

export function normalizeCompany(raw: unknown, now: string): Company | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const name = str(raw['name'], '', 200).trim();
  if (!base || !name) return null;
  return {
    ...base,
    name,
    website: url(raw['website']),
    country: str(raw['country'], '', 100),
    notes: str(raw['notes']),
  };
}

function normalizeRejection(raw: unknown, now: string): RejectionInfo | null {
  if (!isRecord(raw)) return null;
  const reasons = Array.isArray(raw['reasons'])
    ? REJECTION_REASONS.filter((reason: RejectionReason) =>
        (raw['reasons'] as unknown[]).includes(reason),
      )
    : [];
  const feedbackStatus = oneOf(raw['feedbackStatus'], FEEDBACK_STATUSES, 'pending');
  return {
    reasons,
    feedbackStatus,
    feedback: str(raw['feedback']),
    lessons: str(raw['lessons']),
    feedbackAt: feedbackStatus === 'received' ? date(raw['feedbackAt']) : null,
    updatedAt: dateTime(raw['updatedAt'], now),
  };
}

export function normalizeApplication(raw: unknown, now: string): Application | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const companyId = id(raw['companyId']);
  const jobTitle = str(raw['jobTitle'], '', 300).trim();
  if (!base || !companyId || !jobTitle) return null;
  const techStack = Array.isArray(raw['techStack'])
    ? parseTags(raw['techStack'].filter((t): t is string => typeof t === 'string'))
    : parseTags(str(raw['techStack']));
  return {
    ...base,
    companyId,
    jobTitle,
    jobUrl: url(raw['jobUrl']),
    description: str(raw['description']),
    location: str(raw['location'], '', 200),
    country: str(raw['country'], '', 100),
    workModel: oneOf(raw['workModel'], WORK_MODELS, 'remote'),
    contractType: oneOf(raw['contractType'], CONTRACT_TYPES, 'other'),
    salaryMin: num(raw['salaryMin']),
    salaryMax: num(raw['salaryMax']),
    currency: str(raw['currency'], 'BRL', 10).toUpperCase() || 'BRL',
    techStack,
    seniority: oneOf(raw['seniority'], SENIORITY_LEVELS, 'mid'),
    appliedAt: date(raw['appliedAt']),
    platform: oneOf(raw['platform'], PLATFORMS, 'other'),
    platformOther: str(raw['platformOther'], '', 100),
    trackingUrl: url(raw['trackingUrl']),
    status: oneOf(raw['status'], APPLICATION_STATUSES, 'saved'),
    statusChangedAt: dateTime(raw['statusChangedAt'], base.createdAt),
    resumeVersion: str(raw['resumeVersion'], '', 200),
    notes: str(raw['notes']),
    priority: oneOf(raw['priority'], PRIORITIES, 'medium'),
    lastInteractionAt: date(raw['lastInteractionAt']),
    firstResponseAt: date(raw['firstResponseAt']),
    archived: bool(raw['archived']),
    archivedAt: raw['archivedAt'] ? dateTime(raw['archivedAt'], now) : null,
    rejection: normalizeRejection(raw['rejection'], now),
  };
}

export function normalizeContact(raw: unknown, now: string): RecruiterContact | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const fullName = str(raw['fullName'], '', 200).trim();
  if (!base || !fullName) return null;
  return {
    ...base,
    fullName,
    companyId: id(raw['companyId']),
    jobTitle: str(raw['jobTitle'], '', 200),
    contactType: oneOf(raw['contactType'], CONTACT_TYPES, 'recruiter'),
    linkedinUrl: url(raw['linkedinUrl']),
    email: str(raw['email'], '', 320),
    whatsapp: str(raw['whatsapp'], '', 40),
    country: str(raw['country'], '', 100),
    notes: str(raw['notes']),
    firstContactAt: date(raw['firstContactAt']),
    lastInteractionAt: date(raw['lastInteractionAt']),
    relationshipStatus: oneOf(raw['relationshipStatus'], RELATIONSHIP_STATUSES, 'new'),
  };
}

export function normalizeLink(raw: unknown, now: string): ApplicationContact | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const applicationId = id(raw['applicationId']);
  const contactId = id(raw['contactId']);
  if (!base || !applicationId || !contactId) return null;
  return {
    ...base,
    applicationId,
    contactId,
    outreachStatus: oneOf(raw['outreachStatus'], OUTREACH_STATUSES, 'to_contact'),
    outreachUpdatedAt: date(raw['outreachUpdatedAt']),
  };
}

export function normalizeInteraction(raw: unknown, now: string): Interaction | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const type = oneOfOrNull(raw['type'], INTERACTION_TYPES);
  if (!base || !type) return null;
  return {
    ...base,
    contactId: id(raw['contactId']),
    applicationId: id(raw['applicationId']),
    type,
    date: date(raw['date']) ?? base.createdAt.slice(0, 10),
    notes: str(raw['notes']),
  };
}

export function normalizeFollowUp(raw: unknown, now: string): FollowUp | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const dueDate = date(raw['dueDate']);
  if (!base || !dueDate) return null;
  return {
    ...base,
    applicationId: id(raw['applicationId']),
    contactId: id(raw['contactId']),
    dueDate,
    note: str(raw['note']),
    completedAt: raw['completedAt'] ? dateTime(raw['completedAt'], now) : null,
    completionInteractionId: id(raw['completionInteractionId']),
  };
}

export function normalizeTimelineEvent(raw: unknown, now: string): TimelineEvent | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const applicationId = id(raw['applicationId']);
  const kind = oneOfOrNull(raw['kind'], TIMELINE_EVENT_KINDS);
  if (!base || !applicationId || !kind) return null;
  return {
    ...base,
    applicationId,
    kind,
    date: date(raw['date']) ?? base.createdAt.slice(0, 10),
    title: str(raw['title'], '', 500),
    notes: str(raw['notes']),
    fromStatus: oneOfOrNull(raw['fromStatus'], APPLICATION_STATUSES),
    toStatus: oneOfOrNull(raw['toStatus'], APPLICATION_STATUSES),
    contactId: id(raw['contactId']),
    followUpId: id(raw['followUpId']),
  };
}

export function normalizeTemplate(raw: unknown, now: string): MessageTemplate | null {
  if (!isRecord(raw)) return null;
  const base = entity(raw, now);
  const name = str(raw['name'], '', 200).trim();
  const body = str(raw['body'], '', 10_000);
  if (!base || !name || !body.trim()) return null;
  return {
    ...base,
    name,
    body,
    category: oneOf(raw['category'], TEMPLATE_CATEGORIES, 'custom'),
    language: oneOf(raw['language'], TEMPLATE_LANGUAGES, 'pt'),
    isDefault: bool(raw['isDefault']),
  };
}

export const PROFILE_LIMITS = {
  pitch: 300,
  summary: 1200,
  highlights: 2000,
  skills: 40,
  skill: 60,
} as const;

function normalizeProfileText(raw: unknown): ProfileText {
  const source = isRecord(raw) ? raw : {};
  return {
    pitch: str(source['pitch'], '', PROFILE_LIMITS.pitch).trim(),
    summary: str(source['summary'], '', PROFILE_LIMITS.summary).trim(),
    highlights: str(source['highlights'], '', PROFILE_LIMITS.highlights).trim(),
  };
}

export function normalizeProfile(raw: unknown): CandidateProfile {
  const source = isRecord(raw) ? raw : {};
  const rawSkills = source['skills'];
  const skills = Array.isArray(rawSkills)
    ? parseTags(rawSkills.filter((s): s is string => typeof s === 'string'))
    : parseTags(str(rawSkills, '', 2000));
  return {
    portfolioUrl: url(source['portfolioUrl']),
    skills: skills.filter((s) => s.length <= PROFILE_LIMITS.skill).slice(0, PROFILE_LIMITS.skills),
    pt: normalizeProfileText(source['pt']),
    en: normalizeProfileText(source['en']),
  };
}

export function normalizeSettings(raw: unknown): UserSettings {
  const source = isRecord(raw) ? raw : {};
  const intervals = Array.isArray(source['followUpIntervals'])
    ? source['followUpIntervals']
        .map(num)
        .filter((n): n is number => n !== null && n > 0 && n <= 365)
        .map(Math.round)
    : [];
  const clamp = (value: unknown, fallback: number, min: number, max: number) => {
    const n = num(value);
    return n === null ? fallback : Math.min(max, Math.max(min, Math.round(n)));
  };
  return {
    candidateName: str(source['candidateName'], '', 200),
    profile: normalizeProfile(source['profile']),
    homeCountry: str(source['homeCountry'], DEFAULT_SETTINGS.homeCountry, 100),
    theme: oneOf(source['theme'], ['light', 'dark', 'system'] as const, DEFAULT_SETTINGS.theme),
    defaultCurrency: str(source['defaultCurrency'], DEFAULT_SETTINGS.defaultCurrency, 10) || 'BRL',
    templateLanguage: oneOf(
      source['templateLanguage'],
      TEMPLATE_LANGUAGES,
      DEFAULT_SETTINGS.templateLanguage,
    ),
    followUpIntervals: intervals.length
      ? [...new Set(intervals)].sort((a, b) => a - b)
      : [...DEFAULT_SETTINGS.followUpIntervals],
    defaultFollowUpDays: clamp(
      source['defaultFollowUpDays'],
      DEFAULT_SETTINGS.defaultFollowUpDays,
      1,
      365,
    ),
    staleThresholdDays: clamp(
      source['staleThresholdDays'],
      DEFAULT_SETTINGS.staleThresholdDays,
      1,
      365,
    ),
    inAppNotifications: bool(source['inAppNotifications'], DEFAULT_SETTINGS.inAppNotifications),
  };
}

export interface NormalizeReport {
  data: AppData;
  /** Records discarded because they were invalid or referenced missing data. */
  skipped: number;
}

function collect<T extends Entity>(
  raw: unknown,
  normalize: (item: unknown, now: string) => T | null,
  now: string,
) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set<ID>();
  const items: T[] = [];
  let skipped = 0;
  for (const item of list) {
    const normalized = normalize(item, now);
    if (!normalized || seen.has(normalized.id)) {
      skipped++;
      continue;
    }
    seen.add(normalized.id);
    items.push(normalized);
  }
  return { items, skipped };
}

/**
 * Validates a (migrated) dataset and repairs referential integrity:
 * missing companies are recreated, dangling links are removed.
 */
export function normalizeAppData(
  raw: UnknownRecord,
  now: string = new Date().toISOString(),
): NormalizeReport {
  let skipped = 0;
  const take = <T extends Entity>(key: string, fn: (item: unknown, now: string) => T | null) => {
    const result = collect(raw[key], fn, now);
    skipped += result.skipped;
    return result.items;
  };

  const companies = take('companies', normalizeCompany);
  const applications = take('applications', normalizeApplication);
  const contacts = take('contacts', normalizeContact);
  let links = take('applicationContacts', normalizeLink);
  let interactions = take('interactions', normalizeInteraction);
  let followUps = take('followUps', normalizeFollowUp);
  let timelineEvents = take('timelineEvents', normalizeTimelineEvent);
  const templates = take('templates', normalizeTemplate);

  const companyIds = new Set(companies.map((c) => c.id));
  for (const app of applications) {
    if (!companyIds.has(app.companyId)) {
      companies.push({
        id: app.companyId,
        createdAt: app.createdAt,
        updatedAt: app.createdAt,
        name: 'Empresa sem nome',
        website: '',
        country: app.country,
        notes: '',
      });
      companyIds.add(app.companyId);
    }
  }
  for (const contact of contacts) {
    if (contact.companyId && !companyIds.has(contact.companyId)) contact.companyId = null;
  }

  const appIds = new Set(applications.map((a) => a.id));
  const contactIds = new Set(contacts.map((c) => c.id));
  const before = links.length + interactions.length + followUps.length + timelineEvents.length;

  const linkKeys = new Set<string>();
  links = links.filter((link) => {
    const key = `${link.applicationId}|${link.contactId}`;
    const valid =
      appIds.has(link.applicationId) && contactIds.has(link.contactId) && !linkKeys.has(key);
    linkKeys.add(key);
    return valid;
  });
  const fixRefs = <T extends { applicationId: ID | null; contactId: ID | null }>(item: T): T => ({
    ...item,
    applicationId: item.applicationId && appIds.has(item.applicationId) ? item.applicationId : null,
    contactId: item.contactId && contactIds.has(item.contactId) ? item.contactId : null,
  });
  interactions = interactions.map(fixRefs).filter((i) => i.applicationId || i.contactId);
  followUps = followUps.map(fixRefs).filter((f) => f.applicationId || f.contactId);
  timelineEvents = timelineEvents.filter((e) => appIds.has(e.applicationId));

  skipped +=
    before - (links.length + interactions.length + followUps.length + timelineEvents.length);

  return {
    skipped,
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: dateTime(raw['updatedAt'], now),
      companies,
      applications,
      contacts,
      applicationContacts: links,
      interactions,
      followUps,
      timelineEvents,
      templates,
      settings: normalizeSettings(raw['settings']),
    },
  };
}
