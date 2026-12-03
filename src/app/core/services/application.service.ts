import { inject, Injectable } from '@angular/core';
import {
  changeApplicationStatus,
  findRewind,
  deleteApplication,
  duplicateApplication,
  setApplicationArchived,
  setApplicationPriority,
  toApplicationInput,
  upsertApplication,
} from '../domain/application.ops';
import { linkContact, unlinkContact } from '../domain/link.ops';
import { saveApplicationContacts, setOutreachStatus } from '../domain/outreach.ops';
import { setRejection } from '../domain/rejection.ops';
import {
  addManualEvent,
  buildApplicationTimeline,
  deleteTimelineEvent,
  updateTimelineEvent,
} from '../domain/timeline.ops';
import {
  Application,
  ApplicationContactDraft,
  ApplicationInput,
  ApplicationStatus,
  ID,
  ManualEventInput,
  OutreachStatus,
  RejectionInput,
  Priority,
  TimelineEvent,
} from '../models';
import { DataStore } from './data-store';

@Injectable({ providedIn: 'root' })
export class ApplicationService {
  private readonly store = inject(DataStore);

  get(id: ID): Application | undefined {
    return this.store.applicationsById().get(id);
  }

  toInput(app: Application): ApplicationInput {
    return toApplicationInput(this.store.state(), app);
  }

  /**
   * Creates/updates an application. When `contacts` is given, the contact list
   * is applied in the same step (new people, outreach status, removed rows).
   */
  save(
    input: ApplicationInput,
    id?: ID,
    contacts?: readonly ApplicationContactDraft[],
  ): Application {
    return this.store.runWithResult((data, ctx) => {
      const result = upsertApplication(data, input, ctx, id);
      if (!contacts) return result;
      const next = saveApplicationContacts(result.data, result.value.id, contacts, ctx);
      // Recorded interactions may have touched the application (last interaction date).
      const value = next.applications.find((app) => app.id === result.value.id) ?? result.value;
      return { data: next, value };
    });
  }

  setOutreach(applicationId: ID, contactId: ID, status: OutreachStatus): void {
    this.store.run((data, ctx) => setOutreachStatus(data, applicationId, contactId, status, ctx));
  }

  /**
   * Moves the application to another stage. Returns `'rewound'` when it went back
   * to a stage already visited (the undone moves are removed from the history).
   */
  changeStatus(id: ID, status: ApplicationStatus, notes = ''): 'recorded' | 'rewound' {
    const rewound = !!findRewind(this.store.state(), id, status);
    this.store.run((data, ctx) => changeApplicationStatus(data, id, status, ctx, notes));
    return rewound ? 'rewound' : 'recorded';
  }

  setRejection(id: ID, input: RejectionInput): void {
    this.store.run((data, ctx) => setRejection(data, id, input, ctx));
  }

  setPriority(id: ID, priority: Priority): void {
    this.store.run((data, ctx) => setApplicationPriority(data, id, priority, ctx));
  }

  duplicate(id: ID): Application {
    return this.store.runWithResult((data, ctx) => duplicateApplication(data, id, ctx));
  }

  remove(id: ID): void {
    this.store.run((data) => deleteApplication(data, id));
  }

  setArchived(id: ID, archived: boolean): void {
    this.store.run((data, ctx) => setApplicationArchived(data, id, archived, ctx));
  }

  linkContact(applicationId: ID, contactId: ID): void {
    this.store.run((data, ctx) => linkContact(data, applicationId, contactId, ctx));
  }

  unlinkContact(applicationId: ID, contactId: ID): void {
    this.store.run((data, ctx) => unlinkContact(data, applicationId, contactId, ctx));
  }

  timeline(applicationId: ID) {
    return buildApplicationTimeline(
      this.store.timelineEvents(),
      this.store.interactions(),
      applicationId,
    );
  }

  addEvent(applicationId: ID, input: ManualEventInput): TimelineEvent {
    return this.store.runWithResult((data, ctx) => addManualEvent(data, applicationId, input, ctx));
  }

  updateEvent(id: ID, patch: Partial<Pick<TimelineEvent, 'title' | 'notes' | 'date'>>): void {
    this.store.run((data, ctx) => updateTimelineEvent(data, id, patch, ctx));
  }

  deleteEvent(id: ID): void {
    this.store.run((data) => deleteTimelineEvent(data, id));
  }
}
