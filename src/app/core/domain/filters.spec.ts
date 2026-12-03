import { Application, Company, RecruiterContact } from '../models';
import {
  ApplicationFilters,
  applicationDate,
  countActiveFilters,
  EMPTY_FILTERS,
  FilterContext,
  isInternational,
  matchesFilters,
  SortContext,
  sortApplications,
} from './filters';

const T = '2026-11-01T12:00:00.000Z';

function makeApp(overrides: Partial<Application> = {}): Application {
  return {
    id: 'a1',
    createdAt: T,
    updatedAt: T,
    companyId: 'c1',
    jobTitle: 'Senior Angular Developer',
    jobUrl: '',
    description: '',
    location: 'São Paulo',
    country: 'Brasil',
    workModel: 'remote',
    contractType: 'pj',
    salaryMin: null,
    salaryMax: null,
    currency: 'BRL',
    techStack: ['Angular', 'TypeScript'],
    seniority: 'senior',
    appliedAt: '2026-11-10',
    platform: 'linkedin',
    platformOther: '',
    trackingUrl: '',
    status: 'applied',
    statusChangedAt: T,
    resumeVersion: '',
    notes: '',
    priority: 'medium',
    lastInteractionAt: null,
    firstResponseAt: null,
    archived: false,
    archivedAt: null,
    rejection: null,
    ...overrides,
  };
}

const company = (id: string, name: string): Company => ({
  id,
  name,
  createdAt: T,
  updatedAt: T,
  website: '',
  country: '',
  notes: '',
});

const contact = (id: string, fullName: string): RecruiterContact => ({
  id,
  fullName,
  createdAt: T,
  updatedAt: T,
  companyId: null,
  jobTitle: '',
  contactType: 'recruiter',
  linkedinUrl: '',
  email: '',
  whatsapp: '',
  country: '',
  notes: '',
  firstContactAt: null,
  lastInteractionAt: null,
  relationshipStatus: 'new',
});

const ctx: FilterContext = {
  companiesById: new Map([
    ['c1', company('c1', 'Polvo')],
    ['c2', company('c2', 'Quasar Pay')],
    ['c3', company('c3', 'acme')],
  ]),
  contactsByApplication: new Map([['a1', [contact('k1', 'Rafael Moura')]]]),
  withOpenFollowUp: new Set(['a1']),
  homeCountry: 'Brasil',
};

const f = (overrides: Partial<ApplicationFilters> = {}): ApplicationFilters => ({
  ...EMPTY_FILTERS,
  ...overrides,
});

describe('filters', () => {
  it('matches everything active with empty filters', () => {
    expect(matchesFilters(makeApp(), f(), ctx)).toBe(true);
  });

  it('handles archive modes', () => {
    const archived = makeApp({ archived: true });
    expect(matchesFilters(archived, f(), ctx)).toBe(false);
    expect(matchesFilters(archived, f({ archive: 'archived' }), ctx)).toBe(true);
    expect(matchesFilters(makeApp(), f({ archive: 'archived' }), ctx)).toBe(false);
    expect(matchesFilters(archived, f({ archive: 'all' }), ctx)).toBe(true);
    expect(matchesFilters(makeApp(), f({ archive: 'all' }), ctx)).toBe(true);
  });

  it('searches company, title, technology, country, location and recruiter names', () => {
    const app = makeApp();
    for (const query of [
      'polvo',
      'angular dev',
      'typescript',
      'brasil',
      'sao paulo',
      'rafael',
      'POLVO senior',
    ]) {
      expect(matchesFilters(app, f({ query }), ctx)).toBe(true);
    }
    expect(matchesFilters(app, f({ query: 'react' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ query: 'polvo react' }), ctx)).toBe(false);
    expect(matchesFilters(makeApp({ id: 'other' }), f({ query: 'rafael' }), ctx)).toBe(false);
  });

  it('filters by status and single-value fields', () => {
    const app = makeApp();
    expect(matchesFilters(app, f({ statuses: ['applied', 'offer'] }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ statuses: ['offer'] }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ platform: 'linkedin' }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ platform: 'indeed' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ contractType: 'clt' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ workModel: 'remote' }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ workModel: 'onsite' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ priority: 'high' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ country: 'brasil' }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ country: 'Portugal' }), ctx)).toBe(false);
  });

  it('detects international opportunities with country aliases', () => {
    expect(isInternational(makeApp({ country: 'Brazil' }), 'Brasil')).toBe(false);
    expect(isInternational(makeApp({ country: 'BR' }), 'Brasil')).toBe(false);
    expect(isInternational(makeApp({ country: 'brasil' }), 'Brazil')).toBe(false);
    expect(isInternational(makeApp({ country: 'Portugal' }), 'Brasil')).toBe(true);
    expect(isInternational(makeApp({ country: '' }), 'Brasil')).toBe(false);
    expect(isInternational(makeApp({ country: 'Portugal' }), '')).toBe(false);
    expect(isInternational(makeApp({ country: 'Brasil' }), 'Portugal')).toBe(true);

    expect(matchesFilters(makeApp({ country: 'Portugal' }), f({ international: true }), ctx)).toBe(
      true,
    );
    expect(matchesFilters(makeApp({ country: 'Brazil' }), f({ international: true }), ctx)).toBe(
      false,
    );
  });

  it('matches overlapping salary ranges', () => {
    const app = makeApp({ salaryMin: 10000, salaryMax: 15000 });
    expect(matchesFilters(app, f({ salaryMin: 12000 }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ salaryMin: 16000 }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ salaryMax: 9000 }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ salaryMin: 5000, salaryMax: 11000 }), ctx)).toBe(true);
    expect(matchesFilters(app, f({ salaryMin: 12000, currency: 'USD' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ salaryMin: 12000, currency: 'BRL' }), ctx)).toBe(true);
    expect(matchesFilters(makeApp(), f({ salaryMin: 1 }), ctx)).toBe(false);

    const onlyMin = makeApp({ salaryMin: 10000, salaryMax: null });
    expect(matchesFilters(onlyMin, f({ salaryMin: 9000, salaryMax: 11000 }), ctx)).toBe(true);
    expect(matchesFilters(onlyMin, f({ salaryMin: 10001 }), ctx)).toBe(false);
  });

  it('filters by application date range (falls back to creation date)', () => {
    const app = makeApp({ appliedAt: '2026-11-10' });
    expect(matchesFilters(app, f({ dateFrom: '2026-11-01', dateTo: '2026-11-30' }), ctx)).toBe(
      true,
    );
    expect(matchesFilters(app, f({ dateFrom: '2026-11-10', dateTo: '2026-11-10' }), ctx)).toBe(
      true,
    );
    expect(matchesFilters(app, f({ dateFrom: '2026-11-11' }), ctx)).toBe(false);
    expect(matchesFilters(app, f({ dateTo: '2026-11-09' }), ctx)).toBe(false);

    const noDate = makeApp({ appliedAt: null });
    expect(applicationDate(noDate)).toBe('2026-11-01');
    expect(matchesFilters(noDate, f({ dateFrom: '2026-11-01', dateTo: '2026-11-01' }), ctx)).toBe(
      true,
    );
  });

  it('filters applications with pending follow-ups', () => {
    expect(matchesFilters(makeApp(), f({ pendingFollowUp: true }), ctx)).toBe(true);
    expect(matchesFilters(makeApp({ id: 'a2' }), f({ pendingFollowUp: true }), ctx)).toBe(false);
  });

  it('filters open applications without any contact', () => {
    const noContact = f({ withoutContact: true });
    // a1 has a linked contact.
    expect(matchesFilters(makeApp(), noContact, ctx)).toBe(false);
    expect(matchesFilters(makeApp({ id: 'a2' }), noContact, ctx)).toBe(true);
    expect(matchesFilters(makeApp({ id: 'a2', status: 'hr_interview' }), noContact, ctx)).toBe(
      true,
    );
    // Not applied yet, closed or archived: nothing to follow up.
    expect(matchesFilters(makeApp({ id: 'a2', status: 'saved' }), noContact, ctx)).toBe(false);
    expect(matchesFilters(makeApp({ id: 'a2', status: 'rejected' }), noContact, ctx)).toBe(false);
    expect(matchesFilters(makeApp({ id: 'a2', status: 'hired' }), noContact, ctx)).toBe(false);
    expect(
      matchesFilters(
        makeApp({ id: 'a2', archived: true }),
        f({ withoutContact: true, archive: 'all' }),
        ctx,
      ),
    ).toBe(false);
  });

  it('counts active filters', () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters(f({ query: 'x', archive: 'all' }))).toBe(0);
    expect(
      countActiveFilters(
        f({ statuses: ['applied'], dateFrom: '2026-01-01', dateTo: '2026-02-01', salaryMax: 10 }),
      ),
    ).toBe(3);
    expect(
      countActiveFilters(
        f({
          statuses: ['applied'],
          platform: 'linkedin',
          country: 'Brasil',
          contractType: 'pj',
          workModel: 'remote',
          priority: 'high',
          dateFrom: '2026-01-01',
          salaryMin: 1,
          pendingFollowUp: true,
          international: true,
          withoutContact: true,
        }),
      ),
    ).toBe(11);
  });

  describe('sortApplications', () => {
    const a = makeApp({
      id: 'a',
      companyId: 'c1',
      priority: 'low',
      status: 'applied',
      appliedAt: '2026-11-03',
    });
    const b = makeApp({
      id: 'b',
      companyId: 'c2',
      priority: 'high',
      status: 'offer',
      appliedAt: '2026-11-01',
    });
    const c = makeApp({
      id: 'c',
      companyId: 'c3',
      priority: 'medium',
      status: 'screening',
      appliedAt: '2026-11-02',
    });
    const sortCtx: SortContext = {
      companiesById: ctx.companiesById,
      nextFollowUpByApplication: new Map([
        ['a', '2026-12-05'],
        ['c', '2026-12-02'],
      ]),
      today: '2026-12-01',
    };
    const ids = (list: Application[]) => list.map((app) => app.id);

    it('sorts by company name case-insensitively in both directions', () => {
      expect(
        ids(sortApplications([a, b, c], { field: 'company', direction: 'asc' }, sortCtx)),
      ).toEqual(['c', 'a', 'b']);
      expect(
        ids(sortApplications([a, b, c], { field: 'company', direction: 'desc' }, sortCtx)),
      ).toEqual(['b', 'a', 'c']);
    });

    it('sorts by priority, status, date and next follow-up', () => {
      expect(
        ids(sortApplications([a, b, c], { field: 'priority', direction: 'desc' }, sortCtx)),
      ).toEqual(['b', 'c', 'a']);
      expect(
        ids(sortApplications([b, c, a], { field: 'status', direction: 'asc' }, sortCtx)),
      ).toEqual(['a', 'c', 'b']);
      expect(
        ids(sortApplications([a, b, c], { field: 'appliedAt', direction: 'asc' }, sortCtx)),
      ).toEqual(['b', 'c', 'a']);
      expect(
        ids(sortApplications([a, b, c], { field: 'nextFollowUp', direction: 'asc' }, sortCtx)),
      ).toEqual(['c', 'a', 'b']);
    });

    it('does not mutate the input', () => {
      const input = [a, b, c];
      sortApplications(input, { field: 'company', direction: 'asc' }, sortCtx);
      expect(ids(input)).toEqual(['a', 'b', 'c']);
    });
  });
});
