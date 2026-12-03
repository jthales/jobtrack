import { AppData, ContactInput, ID, RecruiterContact } from '../models';
import { normalizeUrl } from '../utils/url.utils';
import { pruneCompanies, resolveCompany } from './company.ops';
import { linkContact } from './link.ops';
import { newEntity, OpContext, OpResult, replaceById } from './op-context';

function sanitize(input: ContactInput): ContactInput {
  return {
    ...input,
    fullName: input.fullName.trim(),
    companyName: input.companyName.trim(),
    jobTitle: input.jobTitle.trim(),
    linkedinUrl: normalizeUrl(input.linkedinUrl),
    email: input.email.trim(),
    whatsapp: input.whatsapp.trim(),
    country: input.country.trim(),
    notes: input.notes.trim(),
  };
}

export function upsertContact(
  data: AppData,
  rawInput: ContactInput,
  ctx: OpContext,
  id?: ID,
  linkToApplicationId?: ID,
): OpResult<RecruiterContact> {
  const input = sanitize(rawInput);
  if (!input.fullName) throw new Error('Informe o nome do contato.');

  const resolved = resolveCompany(data, input.companyName, ctx, { country: input.country });
  let next = resolved.data;
  const { companyName: _ignored, ...fields } = input;
  void _ignored;

  const existing = id ? next.contacts.find((contact) => contact.id === id) : undefined;
  let contact: RecruiterContact;
  if (existing) {
    contact = { ...existing, ...fields, companyId: resolved.companyId, updatedAt: ctx.now };
    next = { ...next, contacts: replaceById(next.contacts, existing.id, () => contact) };
  } else {
    contact = { ...newEntity(ctx), ...fields, companyId: resolved.companyId };
    next = { ...next, contacts: [...next.contacts, contact] };
  }

  if (linkToApplicationId) next = linkContact(next, linkToApplicationId, contact.id, ctx);
  return { data: pruneCompanies(next), value: contact };
}

/**
 * Deletes a contact. Interactions that belong to an application are kept on
 * the application timeline (detached from the contact) to preserve history.
 */
export function deleteContact(data: AppData, id: ID): AppData {
  const next: AppData = {
    ...data,
    contacts: data.contacts.filter((contact) => contact.id !== id),
    applicationContacts: data.applicationContacts.filter((link) => link.contactId !== id),
    followUps: data.followUps
      .filter((f) => f.contactId !== id || f.applicationId)
      .map((f) => (f.contactId === id ? { ...f, contactId: null } : f)),
    interactions: data.interactions
      .filter((i) => i.contactId !== id || i.applicationId)
      .map((i) => (i.contactId === id ? { ...i, contactId: null } : i)),
  };
  return pruneCompanies(next);
}

export function toContactInput(data: AppData, contact: RecruiterContact): ContactInput {
  const company = contact.companyId
    ? data.companies.find((c) => c.id === contact.companyId)
    : undefined;
  return {
    fullName: contact.fullName,
    companyName: company?.name ?? '',
    jobTitle: contact.jobTitle,
    contactType: contact.contactType,
    linkedinUrl: contact.linkedinUrl,
    email: contact.email,
    whatsapp: contact.whatsapp,
    country: contact.country,
    notes: contact.notes,
    firstContactAt: contact.firstContactAt,
    lastInteractionAt: contact.lastInteractionAt,
    relationshipStatus: contact.relationshipStatus,
  };
}
