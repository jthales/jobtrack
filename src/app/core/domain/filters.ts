import {
  Application,
  ApplicationStatus,
  Company,
  ContractType,
  ID,
  ISODate,
  Platform,
  Priority,
  RecruiterContact,
  WorkModel,
} from '../models';
import { diffInDays, toLocalISODate } from '../utils/date.utils';
import { matchesQuery, normalizeText } from '../utils/text.utils';
import { PRIORITY_META, STATUS_ORDER } from './catalog';
import { lastActivityDate, needsRecruiterContact } from './application.ops';

export type ArchiveFilter = 'active' | 'archived' | 'all';

export interface ApplicationFilters {
  query: string;
  statuses: ApplicationStatus[];
  platform: Platform | null;
  country: string | null;
  contractType: ContractType | null;
  workModel: WorkModel | null;
  priority: Priority | null;
  dateFrom: ISODate | null;
  dateTo: ISODate | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  pendingFollowUp: boolean;
  international: boolean;
  /** Open processes with no contact linked yet (someone to find on LinkedIn). */
  withoutContact: boolean;
  archive: ArchiveFilter;
}

export const EMPTY_FILTERS: ApplicationFilters = {
  query: '',
  statuses: [],
  platform: null,
  country: null,
  contractType: null,
  workModel: null,
  priority: null,
  dateFrom: null,
  dateTo: null,
  salaryMin: null,
  salaryMax: null,
  currency: null,
  pendingFollowUp: false,
  international: false,
  withoutContact: false,
  archive: 'active',
};

/** Number of active filters, excluding the search query and the archive toggle. */
export function countActiveFilters(filters: ApplicationFilters): number {
  let count = 0;
  if (filters.statuses.length) count++;
  if (filters.platform) count++;
  if (filters.country) count++;
  if (filters.contractType) count++;
  if (filters.workModel) count++;
  if (filters.priority) count++;
  if (filters.dateFrom || filters.dateTo) count++;
  if (filters.salaryMin !== null || filters.salaryMax !== null) count++;
  if (filters.pendingFollowUp) count++;
  if (filters.international) count++;
  if (filters.withoutContact) count++;
  return count;
}

export interface FilterContext {
  companiesById: Map<ID, Company>;
  /** Contacts linked to each application (used by the search). */
  contactsByApplication: Map<ID, RecruiterContact[]>;
  /** Application ids that have at least one open follow-up. */
  withOpenFollowUp: Set<ID>;
  homeCountry: string;
}

export function isInternational(app: Application, homeCountry: string): boolean {
  const country = normalizeText(app.country);
  const home = normalizeText(homeCountry);
  if (!country || !home) return false;
  const aliases: Record<string, string[]> = {
    brasil: ['brasil', 'brazil', 'br'],
    brazil: ['brasil', 'brazil', 'br'],
  };
  const homeAliases = aliases[home] ?? [home];
  return !homeAliases.includes(country);
}

export function applicationDate(app: Application): ISODate {
  return app.appliedAt ?? toLocalISODate(app.createdAt) ?? app.createdAt.slice(0, 10);
}

export function matchesFilters(
  app: Application,
  filters: ApplicationFilters,
  ctx: FilterContext,
): boolean {
  if (filters.archive === 'active' && app.archived) return false;
  if (filters.archive === 'archived' && !app.archived) return false;
  if (filters.statuses.length && !filters.statuses.includes(app.status)) return false;
  if (filters.platform && app.platform !== filters.platform) return false;
  if (filters.contractType && app.contractType !== filters.contractType) return false;
  if (filters.workModel && app.workModel !== filters.workModel) return false;
  if (filters.priority && app.priority !== filters.priority) return false;
  if (filters.country && normalizeText(app.country) !== normalizeText(filters.country))
    return false;
  if (filters.international && !isInternational(app, ctx.homeCountry)) return false;
  if (filters.pendingFollowUp && !ctx.withOpenFollowUp.has(app.id)) return false;
  if (
    filters.withoutContact &&
    !needsRecruiterContact(app, ctx.contactsByApplication.get(app.id)?.length ?? 0)
  )
    return false;

  if (filters.dateFrom || filters.dateTo) {
    const date = applicationDate(app);
    if (filters.dateFrom && date < filters.dateFrom) return false;
    if (filters.dateTo && date > filters.dateTo) return false;
  }

  if (filters.salaryMin !== null || filters.salaryMax !== null) {
    if (app.salaryMin === null && app.salaryMax === null) return false;
    if (filters.currency && app.currency !== filters.currency) return false;
    const low = app.salaryMin ?? app.salaryMax ?? 0;
    const high = app.salaryMax ?? app.salaryMin ?? 0;
    if (filters.salaryMin !== null && high < filters.salaryMin) return false;
    if (filters.salaryMax !== null && low > filters.salaryMax) return false;
  }

  if (filters.query.trim()) {
    const company = ctx.companiesById.get(app.companyId);
    const contacts = ctx.contactsByApplication.get(app.id) ?? [];
    const haystacks = [
      company?.name,
      app.jobTitle,
      app.country,
      app.location,
      app.techStack.join(' '),
      ...contacts.map((contact) => contact.fullName),
    ];
    if (!matchesQuery(filters.query, haystacks)) return false;
  }
  return true;
}

export type SortField =
  | 'company'
  | 'jobTitle'
  | 'status'
  | 'appliedAt'
  | 'nextFollowUp'
  | 'priority'
  | 'staleDays'
  | 'updatedAt';

export interface SortState {
  field: SortField;
  direction: 'asc' | 'desc';
}

export interface SortContext {
  companiesById: Map<ID, Company>;
  nextFollowUpByApplication: Map<ID, ISODate>;
  today: ISODate;
}

export function sortApplications(
  apps: Application[],
  sort: SortState,
  ctx: SortContext,
): Application[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const value = (app: Application): string | number => {
    switch (sort.field) {
      case 'company':
        return normalizeText(ctx.companiesById.get(app.companyId)?.name);
      case 'jobTitle':
        return normalizeText(app.jobTitle);
      case 'status':
        return STATUS_ORDER[app.status];
      case 'appliedAt':
        return applicationDate(app);
      case 'nextFollowUp':
        return ctx.nextFollowUpByApplication.get(app.id) ?? '9999-12-31';
      case 'priority':
        return PRIORITY_META[app.priority].weight;
      case 'staleDays':
        return diffInDays(lastActivityDate(app), ctx.today);
      case 'updatedAt':
        return app.updatedAt;
    }
  };
  return [...apps].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
