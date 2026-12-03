import { computed, inject, Injectable } from '@angular/core';
import {
  completeFollowUp,
  CompleteFollowUpInput,
  deleteFollowUp,
  deleteInteraction,
  getFollowUpState,
  recordInteraction,
  reopenFollowUp,
  scheduleFollowUp,
  updateFollowUp,
  updateInteraction,
} from '../domain/follow-up.ops';
import {
  Application,
  FollowUp,
  FollowUpInput,
  FollowUpState,
  ID,
  Interaction,
  InteractionInput,
  RecruiterContact,
} from '../models';
import { ClockService } from './clock.service';
import { DataStore } from './data-store';

/** Follow-up enriched with its derived state and related entities, ready for display. */
export interface FollowUpView {
  followUp: FollowUp;
  state: FollowUpState;
  application: Application | null;
  contact: RecruiterContact | null;
  companyName: string;
}

const STATE_ORDER: Record<FollowUpState, number> = {
  overdue: 0,
  due_today: 1,
  pending: 2,
  done: 3,
};

@Injectable({ providedIn: 'root' })
export class FollowUpService {
  private readonly store = inject(DataStore);
  private readonly clock = inject(ClockService);

  readonly views = computed<FollowUpView[]>(() => {
    const today = this.clock.today();
    const apps = this.store.applicationsById();
    const contacts = this.store.contactsById();
    return this.store
      .followUps()
      .map((followUp) => {
        const application = followUp.applicationId
          ? (apps.get(followUp.applicationId) ?? null)
          : null;
        const contact = followUp.contactId ? (contacts.get(followUp.contactId) ?? null) : null;
        return {
          followUp,
          state: getFollowUpState(followUp, today),
          application,
          contact,
          companyName: this.store.companyName(application?.companyId ?? contact?.companyId),
        };
      })
      .sort((a, b) => {
        if (a.state !== b.state) return STATE_ORDER[a.state] - STATE_ORDER[b.state];
        if (a.state === 'done')
          return (b.followUp.completedAt ?? '').localeCompare(a.followUp.completedAt ?? '');
        return a.followUp.dueDate.localeCompare(b.followUp.dueDate);
      });
  });

  readonly open = computed(() => this.views().filter((view) => view.state !== 'done'));
  readonly urgent = computed(() =>
    this.views().filter((view) => view.state === 'overdue' || view.state === 'due_today'),
  );
  readonly counts = computed(() => {
    const counts: Record<FollowUpState, number> = { overdue: 0, due_today: 0, pending: 0, done: 0 };
    for (const view of this.views()) counts[view.state]++;
    return counts;
  });

  stateOf(followUp: FollowUp): FollowUpState {
    return getFollowUpState(followUp, this.clock.today());
  }

  schedule(input: FollowUpInput): FollowUp {
    return this.store.runWithResult((data, ctx) => scheduleFollowUp(data, input, ctx));
  }

  update(
    id: ID,
    patch: Partial<Pick<FollowUp, 'dueDate' | 'note' | 'contactId' | 'applicationId'>>,
  ): void {
    this.store.run((data, ctx) => updateFollowUp(data, id, patch, ctx));
  }

  remove(id: ID): void {
    this.store.run((data) => deleteFollowUp(data, id));
  }

  complete(id: ID, input: CompleteFollowUpInput): void {
    this.store.run((data, ctx) => completeFollowUp(data, id, input, ctx));
  }

  reopen(id: ID): void {
    this.store.run((data, ctx) => reopenFollowUp(data, id, ctx));
  }

  recordInteraction(input: InteractionInput): Interaction {
    return this.store.runWithResult((data, ctx) => recordInteraction(data, input, ctx));
  }

  updateInteraction(id: ID, patch: Partial<Pick<Interaction, 'type' | 'date' | 'notes'>>): void {
    this.store.run((data, ctx) => updateInteraction(data, id, patch, ctx));
  }

  removeInteraction(id: ID): void {
    this.store.run((data) => deleteInteraction(data, id));
  }
}
