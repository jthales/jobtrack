import { computed, inject, Injectable } from '@angular/core';
import {
  computeDashboardStats,
  findStaleApplications,
  suggestContactFollowUps,
} from '../domain/stats';
import { findApplicationsWithoutContact } from '../domain/missing-contacts';
import { ClockService } from './clock.service';
import { DataStore } from './data-store';

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly store = inject(DataStore);
  private readonly clock = inject(ClockService);

  readonly dashboard = computed(() =>
    computeDashboardStats(this.store.state(), this.clock.today()),
  );

  readonly staleApplications = computed(() =>
    findStaleApplications(
      this.store.applications(),
      this.clock.today(),
      this.store.settings().staleThresholdDays,
    ),
  );

  /** Open applications with no contact linked (find a recruiter on LinkedIn). */
  readonly applicationsWithoutContact = computed(() =>
    findApplicationsWithoutContact(this.store.state(), this.clock.today()),
  );

  readonly contactSuggestions = computed(() =>
    suggestContactFollowUps(
      this.store.state(),
      this.clock.today(),
      this.store.settings().followUpIntervals,
    ),
  );
}
