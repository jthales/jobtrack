import {
  AppData,
  Application,
  ApplicationStatus,
  FollowUp,
  ID,
  ISODate,
  RecruiterContact,
  TimelineEvent,
} from '../models';
import { addDays, diffInDays, startOfWeek, toLocalISODate } from '../utils/date.utils';
import {
  CLOSED_STATUSES,
  INTERACTION_META,
  INTERVIEW_STATUSES,
  IN_PROGRESS_STATUSES,
  PLATFORM_OPTIONS,
  platformLabel,
  RESPONSE_STATUSES,
  STATUS_LIST,
} from './catalog';
import { lastActivityDate } from './application.ops';
import { getFollowUpState, RESPONSE_INTERACTIONS } from './follow-up.ops';

/** Every status each application has been in (initial status + all transitions). */
export function buildStatusHistory(
  apps: Application[],
  events: TimelineEvent[],
): Map<ID, Set<ApplicationStatus>> {
  const history = new Map<ID, Set<ApplicationStatus>>();
  for (const app of apps) history.set(app.id, new Set([app.status]));
  for (const event of events) {
    const set = history.get(event.applicationId);
    if (!set) continue;
    if (event.toStatus) set.add(event.toStatus);
    if (event.fromStatus) set.add(event.fromStatus);
  }
  return history;
}

function reached(
  history: Set<ApplicationStatus> | undefined,
  statuses: readonly ApplicationStatus[],
): boolean {
  if (!history) return false;
  for (const status of statuses) if (history.has(status)) return true;
  return false;
}

/** An application "got a response" when it advanced past "applied" or an inbound interaction was logged. */
export function hasResponse(
  app: Application,
  history: Set<ApplicationStatus> | undefined,
  respondedApps: Set<ID>,
): boolean {
  return !!app.firstResponseAt || reached(history, RESPONSE_STATUSES) || respondedApps.has(app.id);
}

export interface CountItem {
  key: string;
  label: string;
  count: number;
  color?: string;
}

export interface PlatformRankingItem {
  label: string;
  applications: number;
  responses: number;
  interviews: number;
  rate: number;
}

export interface FunnelStep {
  label: string;
  count: number;
  /** Percentage relative to the first step. */
  rate: number;
}

export interface RecruiterStats {
  contacted: number;
  responded: number;
  rate: number | null;
  topResponsive: { contact: RecruiterContact; responses: number }[];
}

export interface DashboardStats {
  total: number;
  active: number;
  archived: number;
  saved: number;
  inProgress: number;
  interviews: number;
  finished: number;
  offers: number;
  rejected: number;
  hired: number;
  followUpsPending: number;
  followUpsDueToday: number;
  followUpsOverdue: number;
  followUpsDone: number;
  byStatus: CountItem[];
  byPlatform: CountItem[];
  overTime: { weekStart: ISODate; count: number }[];
  funnel: FunnelStep[];
  responseRate: number | null;
  avgResponseDays: number | null;
  platformRanking: PlatformRankingItem[];
  recruiters: RecruiterStats;
}

function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

export function computeDashboardStats(data: AppData, today: ISODate, weeks = 12): DashboardStats {
  const apps = data.applications;
  const activeApps = apps.filter((app) => !app.archived);
  const history = buildStatusHistory(apps, data.timelineEvents);

  const respondedApps = new Set<ID>();
  const inboundByContact = new Map<ID, number>();
  const outboundContacts = new Set<ID>();
  for (const interaction of data.interactions) {
    const direction = INTERACTION_META[interaction.type].direction;
    if (interaction.applicationId && RESPONSE_INTERACTIONS.includes(interaction.type)) {
      respondedApps.add(interaction.applicationId);
    }
    if (!interaction.contactId) continue;
    if (direction === 'outbound') outboundContacts.add(interaction.contactId);
    if (direction === 'inbound') {
      inboundByContact.set(
        interaction.contactId,
        (inboundByContact.get(interaction.contactId) ?? 0) + 1,
      );
    }
  }

  let followUpsPending = 0;
  let followUpsDueToday = 0;
  let followUpsOverdue = 0;
  let followUpsDone = 0;
  for (const followUp of data.followUps) {
    const state = getFollowUpState(followUp, today);
    if (state === 'pending') followUpsPending++;
    else if (state === 'due_today') followUpsDueToday++;
    else if (state === 'overdue') followUpsOverdue++;
    else followUpsDone++;
  }

  const byStatus: CountItem[] = STATUS_LIST.map((meta) => ({
    key: meta.value,
    label: meta.label,
    color: meta.color,
    count: apps.filter((app) => app.status === meta.value).length,
  }));

  const platformCounts = new Map<string, number>();
  for (const app of apps) {
    const label = platformLabel(app.platform, app.platformOther);
    platformCounts.set(label, (platformCounts.get(label) ?? 0) + 1);
  }
  const byPlatform: CountItem[] = [...platformCounts.entries()]
    .map(([label, count]) => ({ key: label, label, count }))
    .sort((a, b) => b.count - a.count);

  // Applications per week (last `weeks` weeks, by application date or creation date).
  const currentWeek = startOfWeek(today);
  const firstWeek = addDays(currentWeek, -(weeks - 1) * 7);
  const weekly = new Map<ISODate, number>();
  for (let i = 0; i < weeks; i++) weekly.set(addDays(firstWeek, i * 7), 0);
  for (const app of apps) {
    if (app.status === 'saved' && !app.appliedAt) continue;
    const date = app.appliedAt ?? toLocalISODate(app.createdAt);
    if (!date) continue;
    const week = startOfWeek(date);
    if (weekly.has(week)) weekly.set(week, (weekly.get(week) ?? 0) + 1);
  }
  const overTime = [...weekly.entries()].map(([weekStart, count]) => ({ weekStart, count }));

  // Conversion funnel: applied → response → interview → offer → hired.
  const appliedApps = apps.filter(
    (app) => app.status !== 'saved' || reached(history.get(app.id), IN_PROGRESS_STATUSES),
  );
  const responded = appliedApps.filter((app) =>
    hasResponse(app, history.get(app.id), respondedApps),
  );
  const interviewed = appliedApps.filter((app) =>
    reached(history.get(app.id), [...INTERVIEW_STATUSES, 'offer', 'hired']),
  );
  const offered = appliedApps.filter((app) => reached(history.get(app.id), ['offer', 'hired']));
  const hiredApps = appliedApps.filter((app) => reached(history.get(app.id), ['hired']));
  const base = appliedApps.length;
  const funnel: FunnelStep[] = [
    { label: 'Candidaturas', count: base, rate: base ? 100 : 0 },
    { label: 'Respostas', count: responded.length, rate: percent(responded.length, base) },
    { label: 'Entrevistas', count: interviewed.length, rate: percent(interviewed.length, base) },
    { label: 'Propostas', count: offered.length, rate: percent(offered.length, base) },
    { label: 'Contratações', count: hiredApps.length, rate: percent(hiredApps.length, base) },
  ];

  const responseDurations = appliedApps
    .filter((app) => app.appliedAt && app.firstResponseAt)
    .map((app) => diffInDays(app.appliedAt as ISODate, app.firstResponseAt as ISODate))
    .filter((days) => days >= 0);
  const avgResponseDays = responseDurations.length
    ? Math.round(
        (responseDurations.reduce((sum, d) => sum + d, 0) / responseDurations.length) * 10,
      ) / 10
    : null;

  // Platform ranking by response rate.
  const ranking = new Map<string, PlatformRankingItem>();
  for (const option of PLATFORM_OPTIONS) {
    ranking.set(option.label, {
      label: option.label,
      applications: 0,
      responses: 0,
      interviews: 0,
      rate: 0,
    });
  }
  for (const app of appliedApps) {
    const label = platformLabel(app.platform, app.platformOther);
    const item = ranking.get(label) ?? {
      label,
      applications: 0,
      responses: 0,
      interviews: 0,
      rate: 0,
    };
    item.applications++;
    if (hasResponse(app, history.get(app.id), respondedApps)) item.responses++;
    if (reached(history.get(app.id), [...INTERVIEW_STATUSES, 'offer', 'hired'])) item.interviews++;
    ranking.set(label, item);
  }
  const platformRanking = [...ranking.values()]
    .filter((item) => item.applications > 0)
    .map((item) => ({ ...item, rate: percent(item.responses, item.applications) }))
    .sort((a, b) => b.rate - a.rate || b.responses - a.responses);

  const contactedIds = new Set([...outboundContacts, ...inboundByContact.keys()]);
  const respondedContacts = [...inboundByContact.keys()];
  const contactsById = new Map(data.contacts.map((contact) => [contact.id, contact]));
  const topResponsive = [...inboundByContact.entries()]
    .map(([id, responses]) => ({ contact: contactsById.get(id), responses }))
    .filter((item): item is { contact: RecruiterContact; responses: number } => !!item.contact)
    .sort((a, b) => b.responses - a.responses)
    .slice(0, 5);

  return {
    total: apps.length,
    active: activeApps.length,
    archived: apps.length - activeApps.length,
    saved: activeApps.filter((app) => app.status === 'saved').length,
    inProgress: activeApps.filter((app) => IN_PROGRESS_STATUSES.includes(app.status)).length,
    interviews: activeApps.filter((app) => INTERVIEW_STATUSES.includes(app.status)).length,
    finished: apps.filter((app) => CLOSED_STATUSES.includes(app.status)).length,
    offers: offered.length,
    rejected: apps.filter((app) => app.status === 'rejected').length,
    hired: apps.filter((app) => app.status === 'hired').length,
    followUpsPending,
    followUpsDueToday,
    followUpsOverdue,
    followUpsDone,
    byStatus,
    byPlatform,
    overTime,
    funnel,
    responseRate: base ? percent(responded.length, base) : null,
    avgResponseDays,
    platformRanking,
    recruiters: {
      contacted: contactedIds.size,
      responded: respondedContacts.length,
      rate: contactedIds.size ? percent(respondedContacts.length, contactedIds.size) : null,
      topResponsive,
    },
  };
}

export interface StaleApplication {
  application: Application;
  days: number;
}

/** Open applications without progress for at least `threshold` days. */
export function findStaleApplications(
  apps: Application[],
  today: ISODate,
  threshold: number,
): StaleApplication[] {
  return apps
    .filter((app) => !app.archived && !CLOSED_STATUSES.includes(app.status))
    .map((application) => ({ application, days: diffInDays(lastActivityDate(application), today) }))
    .filter((item) => item.days >= threshold)
    .sort((a, b) => b.days - a.days);
}

export interface ContactSuggestion {
  contact: RecruiterContact;
  daysSinceLastInteraction: number;
  suggestedDays: number;
  reason: string;
}

/**
 * Contacts awaiting an answer with no follow-up scheduled. The suggestion uses
 * the configured intervals (e.g. 3, 7, 14 days) after the last interaction.
 */
export function suggestContactFollowUps(
  data: AppData,
  today: ISODate,
  intervals: number[],
): ContactSuggestion[] {
  const sorted = [...intervals].filter((n) => n > 0).sort((a, b) => a - b);
  const first = sorted[0] ?? 3;
  const withOpenFollowUp = new Set(
    data.followUps
      .filter((f: FollowUp) => !f.completedAt && f.contactId)
      .map((f) => f.contactId as ID),
  );
  const waiting = new Set(['invite_sent', 'connected', 'contacted', 'no_response']);

  return data.contacts
    .filter((contact) => waiting.has(contact.relationshipStatus) && contact.lastInteractionAt)
    .filter((contact) => !withOpenFollowUp.has(contact.id))
    .map((contact) => {
      const days = diffInDays(contact.lastInteractionAt as ISODate, today);
      const suggestedDays = [...sorted].reverse().find((n) => days >= n) ?? first;
      const reason =
        contact.relationshipStatus === 'invite_sent'
          ? 'Convite ainda não aceito'
          : contact.relationshipStatus === 'connected'
            ? 'Conectado, sem mensagem recente'
            : 'Aguardando resposta';
      return { contact, daysSinceLastInteraction: days, suggestedDays, reason };
    })
    .filter((item) => item.daysSinceLastInteraction >= first)
    .sort((a, b) => b.daysSinceLastInteraction - a.daysSinceLastInteraction);
}
