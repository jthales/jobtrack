import { AppData, ApplicationContactDraft, ID, OutreachStatus } from '../models';
import { normalizeText } from '../utils/text.utils';
import { normalizeUrl } from '../utils/url.utils';
import { OUTREACH_META } from './catalog';
import { upsertContact } from './contact.ops';
import { recordInteraction } from './follow-up.ops';
import { applyOutreach, findLink, linkContact, unlinkContact } from './link.ops';
import { OpContext } from './op-context';

/**
 * Sets where the outreach to a contact stands for an application (linking them
 * if needed). Statuses that represent an action — invite, message, CV, feedback
 * request, answer — are also written to the history as an interaction dated today.
 */
export function setOutreachStatus(
  data: AppData,
  applicationId: ID,
  contactId: ID,
  status: OutreachStatus,
  ctx: OpContext,
): AppData {
  let next = findLink(data, applicationId, contactId)
    ? data
    : linkContact(data, applicationId, contactId, ctx);
  const link = findLink(next, applicationId, contactId);
  if (!link || link.outreachStatus === status) return next;

  const type = OUTREACH_META[status].interaction;
  if (type) {
    next = recordInteraction(
      next,
      { contactId, applicationId, type, date: ctx.today, notes: '', nextFollowUp: null },
      ctx,
    ).data;
  }
  return applyOutreach(next, applicationId, contactId, status, ctx.today, ctx, true);
}

/**
 * Finds the contact a form row refers to, reusing an existing person when the
 * LinkedIn profile (or the name inside the same company) matches, so the same
 * recruiter is never duplicated across applications.
 */
function resolveDraftContact(
  data: AppData,
  draft: ApplicationContactDraft,
  companyId: ID,
  companyName: string,
  ctx: OpContext,
): { data: AppData; contactId: ID | null } {
  if (draft.contactId && data.contacts.some((c) => c.id === draft.contactId)) {
    return { data, contactId: draft.contactId };
  }
  const name = draft.fullName.trim();
  if (!name) return { data, contactId: null };

  const linkedin = normalizeUrl(draft.linkedinUrl).toLowerCase();
  const sameName = normalizeText(name);
  const existing =
    (linkedin && data.contacts.find((c) => c.linkedinUrl.toLowerCase() === linkedin)) ||
    data.contacts.find((c) => c.companyId === companyId && normalizeText(c.fullName) === sameName);
  if (existing) return { data, contactId: existing.id };

  const created = upsertContact(
    data,
    {
      fullName: name,
      companyName,
      jobTitle: '',
      contactType: draft.contactType,
      linkedinUrl: draft.linkedinUrl,
      email: '',
      whatsapp: '',
      country: '',
      notes: '',
      firstContactAt: null,
      lastInteractionAt: null,
      relationshipStatus: 'new',
    },
    ctx,
  );
  return { data: created.data, contactId: created.value.id };
}

/**
 * Applies the contact list edited in the application form: creates new people,
 * links them, updates each outreach status and unlinks the rows that were removed.
 */
export function saveApplicationContacts(
  data: AppData,
  applicationId: ID,
  drafts: readonly ApplicationContactDraft[],
  ctx: OpContext,
): AppData {
  const app = data.applications.find((item) => item.id === applicationId);
  if (!app) return data;
  const companyName = data.companies.find((c) => c.id === app.companyId)?.name ?? '';

  let next = data;
  const keep = new Set<ID>();
  for (const draft of drafts) {
    const resolved = resolveDraftContact(next, draft, app.companyId, companyName, ctx);
    next = resolved.data;
    if (!resolved.contactId || keep.has(resolved.contactId)) continue;
    keep.add(resolved.contactId);
    next = setOutreachStatus(next, applicationId, resolved.contactId, draft.outreachStatus, ctx);
  }

  const removed = next.applicationContacts.filter(
    (link) => link.applicationId === applicationId && !keep.has(link.contactId),
  );
  for (const link of removed) next = unlinkContact(next, applicationId, link.contactId, ctx);
  return next;
}
