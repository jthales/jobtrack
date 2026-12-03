import { computed, inject, Injectable, signal } from '@angular/core';
import {
  ApplicationFilters,
  countActiveFilters,
  EMPTY_FILTERS,
  matchesFilters,
  sortApplications,
  SortField,
  SortState,
} from '../../core/domain/filters';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';

/** Filter/sort state shared by the table and Kanban views (kept while navigating). */
@Injectable({ providedIn: 'root' })
export class ApplicationFiltersService {
  private readonly store = inject(DataStore);
  private readonly clock = inject(ClockService);

  readonly filters = signal<ApplicationFilters>({ ...EMPTY_FILTERS });
  readonly sort = signal<SortState>({ field: 'appliedAt', direction: 'desc' });
  readonly activeCount = computed(() => countActiveFilters(this.filters()));

  private readonly withOpenFollowUp = computed(
    () => new Set(this.store.nextFollowUpByApplication().keys()),
  );

  readonly results = computed(() => {
    const filters = this.filters();
    const ctx = {
      companiesById: this.store.companiesById(),
      contactsByApplication: this.store.contactsByApplication(),
      withOpenFollowUp: this.withOpenFollowUp(),
      homeCountry: this.store.settings().homeCountry,
    };
    const filtered = this.store.applications().filter((app) => matchesFilters(app, filters, ctx));
    return sortApplications(filtered, this.sort(), {
      companiesById: this.store.companiesById(),
      nextFollowUpByApplication: this.store.nextFollowUpByApplication(),
      today: this.clock.today(),
    });
  });

  patch(patch: Partial<ApplicationFilters>): void {
    this.filters.update((current) => ({ ...current, ...patch }));
  }

  toggle(key: 'pendingFollowUp' | 'international' | 'withoutContact'): void {
    this.filters.update((current) => ({ ...current, [key]: !current[key] }));
  }

  /** Shows only open applications without a contact (used by the notifications). */
  showWithoutContact(): void {
    this.filters.set({ ...EMPTY_FILTERS, withoutContact: true });
  }

  reset(): void {
    this.filters.update((current) => ({
      ...EMPTY_FILTERS,
      query: current.query,
      archive: current.archive,
    }));
  }

  sortBy(field: SortField): void {
    this.sort.update((current) =>
      current.field === field
        ? { field, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: field === 'company' || field === 'jobTitle' ? 'asc' : 'desc' },
    );
  }
}
