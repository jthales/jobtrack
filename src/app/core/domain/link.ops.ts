import { AppData, ApplicationContact, ID, ISODate, OutreachStatus } from '../models';
import { newEntity, OpContext } from './op-context';
import { appendEvent, createTimelineEvent } from './timeline.ops';

export function isLinked(data: AppData, applicationId: ID, contactId: ID): boolean {
  return data.applicationContacts.some(
    (link) => link.applicationId === applicationId && link.contactId === contactId,
  );
}

/** Associates a contact to an application (idempotent) and records it on the timeline. */
export function linkContact(
  data: AppData,
  applicationId: ID,
  contactId: ID,
  ctx: OpContext,
  outreachStatus: OutreachStatus = 'to_contact',
): AppData {
  const application = data.applications.find((app) => app.id === applicationId);
  const contact = data.contacts.find((item) => item.id === contactId);
  if (!application || !contact || isLinked(data, applicationId, contactId)) return data;

  const link: ApplicationContact = {
    ...newEntity(ctx),
    applicationId,
    contactId,
    outreachStatus,
    outreachUpdatedAt: outreachStatus === 'to_contact' ? null : ctx.today,
  };
  const next: AppData = { ...data, applicationContacts: [...data.applicationContacts, link] };
  return appendEvent(
    next,
    createTimelineEvent(ctx, {
      applicationId,
      kind: 'contact_linked',
      date: ctx.today,
      title: `Contato vinculado: ${contact.fullName}`,
      contactId,
    }),
  );
}

export function unlinkContact(
  data: AppData,
  applicationId: ID,
  contactId: ID,
  ctx: OpContext,
): AppData {
  if (!isLinked(data, applicationId, contactId)) return data;
  const contact = data.contacts.find((item) => item.id === contactId);
  const next: AppData = {
    ...data,
    applicationContacts: data.applicationContacts.filter(
      (link) => !(link.applicationId === applicationId && link.contactId === contactId),
    ),
  };
  return appendEvent(
    next,
    createTimelineEvent(ctx, {
      applicationId,
      kind: 'contact_unlinked',
      date: ctx.today,
      title: `Contato desvinculado: ${contact?.fullName ?? 'contato removido'}`,
      contactId,
    }),
  );
}

export function findLink(
  data: AppData,
  applicationId: ID,
  contactId: ID,
): ApplicationContact | undefined {
  return data.applicationContacts.find(
    (link) => link.applicationId === applicationId && link.contactId === contactId,
  );
}

/**
 * Updates the outreach status of an existing link without touching the history.
 * Unless `force` is set, actions dated before the last update do not overwrite
 * a newer status (registering an old interaction keeps the current state).
 */
export function applyOutreach(
  data: AppData,
  applicationId: ID,
  contactId: ID,
  status: OutreachStatus,
  date: ISODate,
  ctx: OpContext,
  force = false,
): AppData {
  const link = findLink(data, applicationId, contactId);
  if (!link) return data;
  if (!force && link.outreachUpdatedAt && date < link.outreachUpdatedAt) return data;
  if (link.outreachStatus === status && link.outreachUpdatedAt === date) return data;
  return {
    ...data,
    applicationContacts: data.applicationContacts.map((item) =>
      item.id === link.id
        ? { ...item, outreachStatus: status, outreachUpdatedAt: date, updatedAt: ctx.now }
        : item,
    ),
  };
}
