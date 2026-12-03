import { AppData, ApplicationInput, ContactInput, ID } from '../models';
import {
  changeApplicationStatus,
  setApplicationArchived,
  upsertApplication,
} from './application.ops';
import { deleteContact, upsertContact } from './contact.ops';
import { linkContact } from './link.ops';
import { findApplicationsWithoutContact } from './missing-contacts';
import { createEmptyData, OpContext } from './op-context';

let seq = 0;
const ctxAt = (today: string): OpContext => ({
  now: `${today}T12:00:00.000Z`,
  today,
  newId: () => `id-${++seq}`,
});

const TODAY = '2026-12-01';

function appInput(overrides: Partial<ApplicationInput>): ApplicationInput {
  return {
    companyName: 'Polvo',
    jobTitle: 'Senior Engineer',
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
    appliedAt: null,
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

function contactInput(fullName: string): ContactInput {
  return {
    fullName,
    companyName: '',
    jobTitle: '',
    contactType: 'talent_acquisition',
    linkedinUrl: '',
    email: '',
    whatsapp: '',
    country: '',
    notes: '',
    firstContactAt: null,
    lastInteractionAt: null,
    relationshipStatus: 'new',
  };
}

describe('findApplicationsWithoutContact', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('lists open applications with nobody linked, high priority and oldest first', () => {
    let data: AppData = createEmptyData();
    const add = (input: Partial<ApplicationInput>): ID => {
      const result = upsertApplication(data, appInput(input), ctxAt('2026-11-01'));
      data = result.data;
      return result.value.id;
    };

    const recent = add({ companyName: 'Recent', appliedAt: '2026-11-28' });
    const old = add({ companyName: 'Old', appliedAt: '2026-11-10', status: 'hr_interview' });
    const urgent = add({ companyName: 'Urgent', appliedAt: '2026-11-30', priority: 'high' });
    const withContact = add({ companyName: 'Linked', appliedAt: '2026-11-01' });
    add({ companyName: 'Saved', status: 'saved' });
    const rejected = add({ companyName: 'Rejected', appliedAt: '2026-11-01' });
    data = changeApplicationStatus(data, rejected, 'rejected', ctxAt('2026-11-20'));
    const archived = add({ companyName: 'Archived', appliedAt: '2026-11-01' });
    data = setApplicationArchived(data, archived, true, ctxAt('2026-11-20'));

    const contact = upsertContact(data, contactInput('Ana'), ctxAt('2026-11-02'));
    data = linkContact(contact.data, withContact, contact.value.id, ctxAt('2026-11-02'));

    const items = findApplicationsWithoutContact(data, TODAY);
    expect(items.map((item) => [item.application.id, item.companyName, item.days])).toEqual([
      [urgent, 'Urgent', 1],
      [old, 'Old', 21],
      [recent, 'Recent', 3],
    ]);
    const keywords = new URL(items[0].searchUrl).searchParams.get('keywords');
    expect(keywords).toContain('"Urgent"');
    expect(keywords).toContain('"talent acquisition"');
  });

  it('flags the application again when its only contact is removed', () => {
    let data: AppData = createEmptyData();
    const created = upsertApplication(
      data,
      appInput({ appliedAt: '2026-11-20' }),
      ctxAt('2026-11-20'),
    );
    data = created.data;
    const contact = upsertContact(data, contactInput('Bia'), ctxAt('2026-11-21'));
    data = linkContact(contact.data, created.value.id, contact.value.id, ctxAt('2026-11-21'));
    expect(findApplicationsWithoutContact(data, TODAY)).toEqual([]);

    data = deleteContact(data, contact.value.id);
    expect(findApplicationsWithoutContact(data, TODAY).map((i) => i.application.id)).toEqual([
      created.value.id,
    ]);
  });
});
