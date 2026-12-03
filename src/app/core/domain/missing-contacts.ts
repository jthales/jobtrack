import { AppData, Application, ID, ISODate } from '../models';
import { diffInDays } from '../utils/date.utils';
import { linkedinRecruiterSearchUrl } from '../utils/url.utils';
import { needsRecruiterContact } from './application.ops';
import { PRIORITY_META } from './catalog';
import { applicationDate } from './filters';

export interface MissingContactItem {
  application: Application;
  companyName: string;
  /** Days since the application was sent (or created, when there is no date). */
  days: number;
  /** LinkedIn people search for Talent Acquisition / recruiters at the company. */
  searchUrl: string;
}

/**
 * Open applications without any contact (see {@link needsRecruiterContact}),
 * highest priority first, then the oldest ones.
 */
export function findApplicationsWithoutContact(
  data: AppData,
  today: ISODate,
): MissingContactItem[] {
  const contactIds = new Set(data.contacts.map((contact) => contact.id));
  const linked = new Map<ID, number>();
  for (const link of data.applicationContacts) {
    if (!contactIds.has(link.contactId)) continue;
    linked.set(link.applicationId, (linked.get(link.applicationId) ?? 0) + 1);
  }
  const companies = new Map(data.companies.map((company) => [company.id, company.name]));

  return data.applications
    .filter((app) => needsRecruiterContact(app, linked.get(app.id) ?? 0))
    .map((application) => {
      const companyName = companies.get(application.companyId) ?? '';
      return {
        application,
        companyName,
        days: Math.max(0, diffInDays(applicationDate(application), today)),
        searchUrl: linkedinRecruiterSearchUrl(companyName),
      };
    })
    .sort(
      (a, b) =>
        PRIORITY_META[b.application.priority].weight -
          PRIORITY_META[a.application.priority].weight || b.days - a.days,
    );
}
