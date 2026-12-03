import { AppData, Company, ID } from '../models';
import { normalizeText } from '../utils/text.utils';
import { newEntity, OpContext } from './op-context';

export function findCompanyByName(companies: Company[], name: string): Company | undefined {
  const key = normalizeText(name);
  if (!key) return undefined;
  return companies.find((company) => normalizeText(company.name) === key);
}

/**
 * Finds a company by name (case/accent insensitive) or creates it.
 * Returns `companyId: null` when the name is empty.
 */
export function resolveCompany(
  data: AppData,
  name: string,
  ctx: OpContext,
  defaults: Partial<Pick<Company, 'country'>> = {},
): { data: AppData; companyId: ID | null } {
  const trimmed = name.trim();
  if (!trimmed) return { data, companyId: null };

  const existing = findCompanyByName(data.companies, trimmed);
  if (existing) return { data, companyId: existing.id };

  const company: Company = {
    ...newEntity(ctx),
    name: trimmed,
    website: '',
    country: defaults.country ?? '',
    notes: '',
  };
  return { data: { ...data, companies: [...data.companies, company] }, companyId: company.id };
}

/** Removes companies that are no longer referenced by any application or contact. */
export function pruneCompanies(data: AppData): AppData {
  const used = new Set<ID>();
  for (const app of data.applications) used.add(app.companyId);
  for (const contact of data.contacts) if (contact.companyId) used.add(contact.companyId);
  const companies = data.companies.filter((company) => used.has(company.id));
  return companies.length === data.companies.length ? data : { ...data, companies };
}
