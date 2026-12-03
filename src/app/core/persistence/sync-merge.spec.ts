import { deleteApplication, upsertApplication } from '../domain/application.ops';
import { createEmptyData, OpContext } from '../domain/op-context';
import { AppData, ApplicationInput, ID } from '../models';
import { mergeThreeWay } from './sync-merge';

let seq = 0;
const ctxAt = (time: string): OpContext => ({
  now: `2026-12-01T${time}.000Z`,
  today: '2026-12-01',
  newId: () => `id-${++seq}`,
});

function input(overrides: Partial<ApplicationInput> = {}): ApplicationInput {
  return {
    companyName: 'Polvo',
    jobTitle: 'Engineer',
    jobUrl: '',
    description: '',
    location: '',
    country: 'Brasil',
    workModel: 'remote',
    contractType: 'pj',
    salaryMin: null,
    salaryMax: null,
    currency: 'BRL',
    techStack: [],
    seniority: 'senior',
    appliedAt: '2026-11-30',
    platform: 'linkedin',
    platformOther: '',
    trackingUrl: '',
    status: 'applied',
    resumeVersion: '',
    notes: '',
    priority: 'medium',
    lastInteractionAt: null,
    nextFollowUpAt: null,
    ...overrides,
  };
}

function add(data: AppData, overrides: Partial<ApplicationInput>, time: string) {
  return upsertApplication(data, input(overrides), ctxAt(time));
}

function edit(data: AppData, id: ID, overrides: Partial<ApplicationInput>, time: string): AppData {
  return upsertApplication(data, input(overrides), ctxAt(time), id).data;
}

const titles = (data: AppData) => data.applications.map((app) => app.jobTitle).sort();

describe('mergeThreeWay', () => {
  let base: AppData;
  let a: ID;
  let b: ID;

  beforeEach(() => {
    seq = 0;
    let data = createEmptyData('2026-12-01T10:00:00.000Z');
    const first = add(data, { companyName: 'Alpha', jobTitle: 'A' }, '10:00:00');
    data = first.data;
    const second = add(data, { companyName: 'Beta', jobTitle: 'B' }, '10:00:01');
    base = second.data;
    a = first.value.id;
    b = second.value.id;
  });

  it('returns the other side when only one side changed', () => {
    const remote = add(base, { companyName: 'Gamma', jobTitle: 'C' }, '11:00:00').data;
    expect(mergeThreeWay(base, base, remote)).toBe(remote);
    expect(mergeThreeWay(base, remote, base)).toBe(remote);
  });

  it('keeps records created in both browsers', () => {
    const local = add(base, { companyName: 'Local Co', jobTitle: 'Local' }, '11:00:00').data;
    const remote = add(base, { companyName: 'Remote Co', jobTitle: 'Remote' }, '11:00:01').data;
    const merged = mergeThreeWay(base, local, remote);
    expect(titles(merged)).toEqual(['A', 'B', 'Local', 'Remote']);
    expect(merged.companies.map((c) => c.name).sort()).toEqual([
      'Alpha',
      'Beta',
      'Local Co',
      'Remote Co',
    ]);
  });

  it('combines edits to different records and picks the latest edit of the same record', () => {
    const local = edit(base, a, { companyName: 'Alpha', jobTitle: 'A (local)' }, '11:00:00');
    let remote = edit(base, b, { companyName: 'Beta', jobTitle: 'B (remote)' }, '11:00:01');
    expect(titles(mergeThreeWay(base, local, remote))).toEqual(['A (local)', 'B (remote)']);

    remote = edit(base, a, { companyName: 'Alpha', jobTitle: 'A (remote, later)' }, '12:00:00');
    expect(titles(mergeThreeWay(base, local, remote))).toEqual(['A (remote, later)', 'B']);
  });

  it('keeps deletions unless the other side edited the record', () => {
    const local = deleteApplication(base, a);
    const remote = add(base, { companyName: 'Gamma', jobTitle: 'C' }, '11:00:00').data;
    const merged = mergeThreeWay(base, local, remote);
    expect(titles(merged)).toEqual(['B', 'C']);
    // Linked data of the deleted application goes away too.
    expect(merged.timelineEvents.some((event) => event.applicationId === a)).toBe(false);

    const editedRemotely = edit(
      base,
      a,
      { companyName: 'Alpha', jobTitle: 'A edited' },
      '11:00:00',
    );
    expect(titles(mergeThreeWay(base, local, editedRemotely))).toEqual(['A edited', 'B']);
  });

  it('merges settings key by key', () => {
    const local = { ...base, settings: { ...base.settings, candidateName: 'Ana' } };
    const remote = { ...base, settings: { ...base.settings, homeCountry: 'Portugal' } };
    const merged = mergeThreeWay(base, local, remote);
    expect(merged.settings.candidateName).toBe('Ana');
    expect(merged.settings.homeCountry).toBe('Portugal');
  });

  it('brings back a company still used by a record created on the other side', () => {
    // Remote deletes the only Beta application (Beta company is pruned)...
    const remote = deleteApplication(base, b);
    expect(remote.companies.some((c) => c.name === 'Beta')).toBe(false);
    // ...while this browser adds another Beta application (reusing the company).
    const local = add(base, { companyName: 'Beta', jobTitle: 'B2' }, '11:00:00').data;
    const merged = mergeThreeWay(base, local, remote);
    const b2 = merged.applications.find((app) => app.jobTitle === 'B2');
    expect(merged.companies.find((c) => c.id === b2?.companyId)?.name).toBe('Beta');
  });
});
