import {
  AppData,
  Application,
  ApplicationInput,
  ApplicationStatus,
  FollowUp,
  ID,
  ISODate,
  TimelineEvent,
} from '../models';
import { maxDate, toLocalISODate } from '../utils/date.utils';
import { parseTags } from '../utils/text.utils';
import { normalizeUrl } from '../utils/url.utils';
import { CLOSED_STATUSES, RESPONSE_STATUSES, STATUS_META, STATUS_ORDER } from './catalog';
import { pruneCompanies, resolveCompany } from './company.ops';
import {
  deleteFollowUp,
  RESPONSE_INTERACTIONS,
  scheduleFollowUp,
  updateFollowUp,
} from './follow-up.ops';
import { newEntity, OpContext, OpResult, replaceById } from './op-context';
import { appendEvent, createTimelineEvent } from './timeline.ops';

/** Earliest open follow-up attached only to the application (not to a specific contact). */
export function findApplicationFollowUp(data: AppData, applicationId: ID): FollowUp | undefined {
  return data.followUps
    .filter((f) => f.applicationId === applicationId && !f.contactId && !f.completedAt)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
}

/** Earliest open follow-up related to the application (including contact follow-ups). */
export function nextFollowUpFor(followUps: FollowUp[], applicationId: ID): FollowUp | undefined {
  let best: FollowUp | undefined;
  for (const followUp of followUps) {
    if (followUp.applicationId !== applicationId || followUp.completedAt) continue;
    if (!best || followUp.dueDate < best.dueDate) best = followUp;
  }
  return best;
}

/**
 * An open process (already applied, not closed nor archived) with nobody linked
 * to it: there is no one to ask for a follow-up yet, so the user should find who
 * is recruiting for the role (Talent Acquisition or similar) on LinkedIn.
 */
export function needsRecruiterContact(app: Application, contactCount: number): boolean {
  return (
    contactCount === 0 &&
    !app.archived &&
    app.status !== 'saved' &&
    !CLOSED_STATUSES.includes(app.status)
  );
}

/** Last date with real progress (status change, interaction, application, creation). */
export function lastActivityDate(app: Application): ISODate {
  return (
    maxDate(app.statusChangedAt, app.lastInteractionAt, app.appliedAt, app.createdAt) ??
    toLocalISODate(app.createdAt) ??
    app.createdAt.slice(0, 10)
  );
}

function sanitizeInput(input: ApplicationInput): ApplicationInput {
  const salaryMin = input.salaryMin ?? null;
  const salaryMax = input.salaryMax ?? null;
  return {
    ...input,
    companyName: input.companyName.trim(),
    jobTitle: input.jobTitle.trim(),
    jobUrl: normalizeUrl(input.jobUrl),
    trackingUrl: normalizeUrl(input.trackingUrl),
    description: input.description.trim(),
    location: input.location.trim(),
    country: input.country.trim(),
    currency: (input.currency.trim() || 'BRL').toUpperCase(),
    techStack: parseTags(input.techStack),
    platformOther: input.platform === 'other' ? input.platformOther.trim() : '',
    resumeVersion: input.resumeVersion.trim(),
    notes: input.notes.trim(),
    salaryMin,
    salaryMax,
  };
}

function syncApplicationFollowUp(
  data: AppData,
  applicationId: ID,
  dueDate: ISODate | null,
  ctx: OpContext,
): AppData {
  const current = findApplicationFollowUp(data, applicationId);
  if (dueDate) {
    if (!current) {
      return scheduleFollowUp(data, { applicationId, contactId: null, dueDate, note: '' }, ctx)
        .data;
    }
    return current.dueDate === dueDate ? data : updateFollowUp(data, current.id, { dueDate }, ctx);
  }
  return current ? deleteFollowUp(data, current.id) : data;
}

function applyStatusSideEffects(
  app: Application,
  status: ApplicationStatus,
  ctx: OpContext,
): Application {
  const advanced = STATUS_ORDER[status] > STATUS_ORDER.applied;
  return {
    ...app,
    status,
    statusChangedAt: ctx.now,
    appliedAt: status !== 'saved' && !app.appliedAt ? ctx.today : app.appliedAt,
    firstResponseAt:
      !app.firstResponseAt && advanced && RESPONSE_STATUSES.includes(status)
        ? ctx.today
        : app.firstResponseAt,
    updatedAt: ctx.now,
  };
}

/** Creates or updates an application. Status changes are always written to the timeline. */
export function upsertApplication(
  data: AppData,
  rawInput: ApplicationInput,
  ctx: OpContext,
  id?: ID,
): OpResult<Application> {
  const input = sanitizeInput(rawInput);
  if (!input.companyName) throw new Error('Informe o nome da empresa.');
  if (!input.jobTitle) throw new Error('Informe o cargo.');

  const resolved = resolveCompany(data, input.companyName, ctx, { country: input.country });
  let next = resolved.data;
  const companyId = resolved.companyId as ID;
  const { companyName: _ignored, nextFollowUpAt, ...fields } = input;
  void _ignored;

  const existing = id ? next.applications.find((app) => app.id === id) : undefined;

  if (!existing) {
    const application: Application = {
      ...newEntity(ctx),
      ...fields,
      companyId,
      statusChangedAt: ctx.now,
      firstResponseAt: null,
      archived: false,
      archivedAt: null,
      rejection: null,
    };
    if (application.status !== 'saved' && !application.appliedAt) application.appliedAt = ctx.today;

    next = { ...next, applications: [...next.applications, application] };
    next = appendEvent(
      next,
      createTimelineEvent(ctx, {
        applicationId: application.id,
        kind: 'created',
        date: application.status === 'saved' ? ctx.today : (application.appliedAt ?? ctx.today),
        title:
          application.status === 'saved' || application.status === 'applied'
            ? STATUS_META[application.status].label
            : `Candidatura cadastrada em "${STATUS_META[application.status].label}"`,
        toStatus: application.status,
      }),
    );
    next = syncApplicationFollowUp(next, application.id, nextFollowUpAt, ctx);
    return { data: pruneCompanies(next), value: application };
  }

  const updated: Application = {
    ...existing,
    ...fields,
    status: existing.status,
    companyId,
    updatedAt: ctx.now,
  };
  next = { ...next, applications: replaceById(next.applications, existing.id, () => updated) };
  if (existing.status !== fields.status) {
    next = transitionStatus(next, existing.id, fields.status, ctx);
    // The date typed in the form wins over the automatic one.
    if (fields.appliedAt) {
      next = {
        ...next,
        applications: replaceById(next.applications, existing.id, (app) => ({
          ...app,
          appliedAt: fields.appliedAt,
        })),
      };
    }
  }
  next = syncApplicationFollowUp(next, existing.id, nextFollowUpAt, ctx);
  const value = next.applications.find((app) => app.id === existing.id) ?? updated;
  return { data: pruneCompanies(next), value };
}

function statusChangeEvent(
  applicationId: ID,
  from: ApplicationStatus,
  to: ApplicationStatus,
  ctx: OpContext,
  notes = '',
) {
  return createTimelineEvent(ctx, {
    applicationId,
    kind: 'status_change',
    date: ctx.today,
    title: `${STATUS_META[from].label} → ${STATUS_META[to].label}`,
    notes,
    fromStatus: from,
    toStatus: to,
  });
}

const REOPENABLE: readonly ApplicationStatus[] = ['rejected', 'withdrawn'];

/** Status changes of one application, oldest first. */
function statusEvents(data: AppData, applicationId: ID): TimelineEvent[] {
  return data.timelineEvents
    .filter((event) => event.applicationId === applicationId && event.kind === 'status_change')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Moving back to a stage the application already went through is a correction,
 * not progress. Returns the status changes made after leaving that stage (they
 * will be removed), or `null` when the move must be recorded as a new event:
 * forward moves, closing or reopening a process and stages never visited.
 */
export function findRewind(
  data: AppData,
  applicationId: ID,
  to: ApplicationStatus,
): TimelineEvent[] | null {
  const app = data.applications.find((item) => item.id === applicationId);
  if (!app || app.status === to) return null;
  if (REOPENABLE.includes(app.status) || REOPENABLE.includes(to)) return null;
  if (STATUS_ORDER[to] >= STATUS_ORDER[app.status]) return null;

  const events = statusEvents(data, applicationId);
  let start = -1;
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].fromStatus === to) {
      start = i;
      break;
    }
  }
  if (start === -1) return null;
  const undone = events.slice(start);
  // A rejection/withdrawal in between is real history: never erase it silently.
  const touchesClosed = undone.some(
    (event) =>
      (event.toStatus && REOPENABLE.includes(event.toStatus)) ||
      (event.fromStatus && REOPENABLE.includes(event.fromStatus)),
  );
  return touchesClosed ? null : undone;
}

/** Earliest answer from the company, from the remaining history and logged interactions. */
function recomputeFirstResponse(data: AppData, applicationId: ID): ISODate | null {
  const dates = [
    ...statusEvents(data, applicationId)
      .filter((event) => event.toStatus && RESPONSE_STATUSES.includes(event.toStatus))
      .map((event) => event.date),
    ...data.interactions
      .filter((i) => i.applicationId === applicationId && RESPONSE_INTERACTIONS.includes(i.type))
      .map((i) => i.date),
  ].sort();
  return dates[0] ?? null;
}

/**
 * Applies a stage change keeping the history meaningful: progress is recorded
 * as "A → B"; going back to a stage already visited undoes the later moves
 * (they are removed from the history, so the funnel stays accurate).
 */
function transitionStatus(
  data: AppData,
  id: ID,
  to: ApplicationStatus,
  ctx: OpContext,
  notes = '',
): AppData {
  const app = data.applications.find((item) => item.id === id);
  if (!app || app.status === to) return data;

  const undone = findRewind(data, id, to);
  if (!undone) {
    const next: AppData = {
      ...data,
      applications: replaceById(data.applications, id, (item) =>
        applyStatusSideEffects(item, to, ctx),
      ),
    };
    return appendEvent(next, statusChangeEvent(id, app.status, to, ctx, notes));
  }

  const removed = new Set(undone.map((event) => event.id));
  let next: AppData = {
    ...data,
    timelineEvents: data.timelineEvents.filter((event) => !removed.has(event.id)),
  };
  const enteredAt = next.timelineEvents
    .filter(
      (event) =>
        event.applicationId === id &&
        event.toStatus === to &&
        (event.kind === 'status_change' || event.kind === 'created'),
    )
    .map((event) => event.createdAt)
    .sort()
    .at(-1);
  const lostResponse = undone.some(
    (event) =>
      event.toStatus &&
      RESPONSE_STATUSES.includes(event.toStatus) &&
      event.date === app.firstResponseAt,
  );
  const firstResponseAt = lostResponse ? recomputeFirstResponse(next, id) : app.firstResponseAt;
  next = {
    ...next,
    applications: replaceById(next.applications, id, (item) => ({
      ...item,
      status: to,
      statusChangedAt: enteredAt ?? item.createdAt,
      firstResponseAt,
      updatedAt: ctx.now,
    })),
  };
  return next;
}

/** Moves an application to another pipeline stage (Kanban, detail page, quick actions). */
export function changeApplicationStatus(
  data: AppData,
  id: ID,
  status: ApplicationStatus,
  ctx: OpContext,
  notes = '',
): AppData {
  return transitionStatus(data, id, status, ctx, notes);
}

/** Copies an application (and its contact links) as a new saved opportunity. */
export function duplicateApplication(data: AppData, id: ID, ctx: OpContext): OpResult<Application> {
  const source = data.applications.find((app) => app.id === id);
  if (!source) throw new Error('Candidatura não encontrada.');

  const copy: Application = {
    ...source,
    ...newEntity(ctx),
    jobTitle: `${source.jobTitle} (cópia)`,
    status: 'saved',
    statusChangedAt: ctx.now,
    appliedAt: null,
    lastInteractionAt: null,
    firstResponseAt: null,
    archived: false,
    archivedAt: null,
    rejection: null,
    techStack: [...source.techStack],
  };
  // Same people, but the outreach for the new opening starts from scratch.
  const links = data.applicationContacts
    .filter((link) => link.applicationId === id)
    .map((link) => ({
      ...link,
      ...newEntity(ctx),
      applicationId: copy.id,
      outreachStatus: 'to_contact' as const,
      outreachUpdatedAt: null,
    }));

  let next: AppData = {
    ...data,
    applications: [...data.applications, copy],
    applicationContacts: [...data.applicationContacts, ...links],
  };
  next = appendEvent(
    next,
    createTimelineEvent(ctx, {
      applicationId: copy.id,
      kind: 'created',
      date: ctx.today,
      title: `Duplicada de "${source.jobTitle}"`,
      toStatus: 'saved',
    }),
  );
  return { data: next, value: copy };
}

/**
 * Deletes an application. Contact history is preserved: interactions and
 * follow-ups that also belong to a contact are kept (detached from the application).
 */
export function deleteApplication(data: AppData, id: ID): AppData {
  const next: AppData = {
    ...data,
    applications: data.applications.filter((app) => app.id !== id),
    applicationContacts: data.applicationContacts.filter((link) => link.applicationId !== id),
    timelineEvents: data.timelineEvents.filter((event) => event.applicationId !== id),
    followUps: data.followUps
      .filter((f) => f.applicationId !== id || f.contactId)
      .map((f) => (f.applicationId === id ? { ...f, applicationId: null } : f)),
    interactions: data.interactions
      .filter((i) => i.applicationId !== id || i.contactId)
      .map((i) => (i.applicationId === id ? { ...i, applicationId: null } : i)),
  };
  return pruneCompanies(next);
}

export function setApplicationArchived(
  data: AppData,
  id: ID,
  archived: boolean,
  ctx: OpContext,
): AppData {
  const app = data.applications.find((item) => item.id === id);
  if (!app || app.archived === archived) return data;
  const next: AppData = {
    ...data,
    applications: replaceById(data.applications, id, (item) => ({
      ...item,
      archived,
      archivedAt: archived ? ctx.now : null,
      updatedAt: ctx.now,
    })),
  };
  return appendEvent(
    next,
    createTimelineEvent(ctx, {
      applicationId: id,
      kind: archived ? 'archived' : 'unarchived',
      date: ctx.today,
      title: archived ? 'Candidatura arquivada' : 'Candidatura restaurada do arquivo',
    }),
  );
}

export function setApplicationPriority(
  data: AppData,
  id: ID,
  priority: Application['priority'],
  ctx: OpContext,
): AppData {
  return {
    ...data,
    applications: replaceById(data.applications, id, (app) => ({
      ...app,
      priority,
      updatedAt: ctx.now,
    })),
  };
}

/** Builds the form model for editing an existing application. */
export function toApplicationInput(data: AppData, app: Application): ApplicationInput {
  const company = data.companies.find((c) => c.id === app.companyId);
  return {
    companyName: company?.name ?? '',
    jobTitle: app.jobTitle,
    jobUrl: app.jobUrl,
    description: app.description,
    location: app.location,
    country: app.country,
    workModel: app.workModel,
    contractType: app.contractType,
    salaryMin: app.salaryMin,
    salaryMax: app.salaryMax,
    currency: app.currency,
    techStack: [...app.techStack],
    seniority: app.seniority,
    appliedAt: app.appliedAt,
    platform: app.platform,
    platformOther: app.platformOther,
    trackingUrl: app.trackingUrl,
    status: app.status,
    resumeVersion: app.resumeVersion,
    notes: app.notes,
    priority: app.priority,
    lastInteractionAt: app.lastInteractionAt,
    nextFollowUpAt: findApplicationFollowUp(data, app.id)?.dueDate ?? null,
  };
}
