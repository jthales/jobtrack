import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { lastActivityDate, needsRecruiterContact } from '../../core/domain/application.ops';
import {
  CONTRACT_TYPE_OPTIONS,
  isClosedStatus,
  PLATFORM_OPTIONS,
  platformLabel,
  PRIORITY_OPTIONS,
  STATUS_LIST,
  WORK_MODEL_OPTIONS,
} from '../../core/domain/catalog';
import { ArchiveFilter, SortField } from '../../core/domain/filters';
import { getFollowUpState } from '../../core/domain/follow-up.ops';
import {
  Application,
  ApplicationStatus,
  COMMON_CURRENCIES,
  ContractType,
  Platform,
  Priority,
  WorkModel,
} from '../../core/models';
import { BackupService } from '../../core/services/backup.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { diffInDays } from '../../core/utils/date.utils';
import { linkedinRecruiterSearchUrl } from '../../core/utils/url.utils';
import { ActionsService } from '../actions.service';
import { KanbanBoardComponent } from '../pipeline/kanban-board.component';
import { AppDatePipe, RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { SalaryRangePipe } from '../../shared/pipes/money.pipe';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PriorityIndicatorComponent } from '../../shared/ui/priority-indicator.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge.component';
import { ApplicationActionsMenuComponent } from './application-actions-menu.component';
import { ApplicationFiltersService } from './application-filters.service';

@Component({
  selector: 'app-applications-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    StatusBadgeComponent,
    PriorityIndicatorComponent,
    EmptyStateComponent,
    SkeletonComponent,
    KanbanBoardComponent,
    ApplicationActionsMenuComponent,
    AppDatePipe,
    RelativeDatePipe,
    SalaryRangePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './applications.page.html',
  styleUrl: './applications.page.scss',
})
export class ApplicationsPage {
  /** Bound from route data (`/applications` → table, `/pipeline` → kanban). */
  readonly view = input<'table' | 'kanban'>('table');
  /** Bound from the `?q=` query param (global search "Enter"). */
  readonly q = input<string | undefined>();

  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  protected readonly filtersService = inject(ApplicationFiltersService);
  private readonly actions = inject(ActionsService);
  private readonly backup = inject(BackupService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly filters = this.filtersService.filters;
  protected readonly results = this.filtersService.results;
  protected readonly sort = this.filtersService.sort;
  protected readonly showFilters = signal(false);

  protected readonly statusOptions = STATUS_LIST;
  protected readonly platformOptions = PLATFORM_OPTIONS;
  protected readonly contractOptions = CONTRACT_TYPE_OPTIONS;
  protected readonly workModelOptions = WORK_MODEL_OPTIONS;
  protected readonly priorityOptions = PRIORITY_OPTIONS;
  protected readonly currencies = COMMON_CURRENCIES;

  protected readonly isKanban = computed(() => this.view() === 'kanban');
  protected readonly totalActive = computed(
    () => this.store.applications().filter((a) => !a.archived).length,
  );
  protected readonly countries = computed(() => {
    const set = new Set(
      this.store
        .applications()
        .map((a) => a.country.trim())
        .filter(Boolean),
    );
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  });

  constructor() {
    effect(() => {
      const q = this.q();
      if (q !== undefined) this.filtersService.patch({ query: q });
    });
    if (this.filtersService.activeCount() > 0) this.showFilters.set(true);
  }

  // ---- Filter helpers -------------------------------------------------------
  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected numberOrNull(event: Event): number | null {
    const value = this.text(event);
    if (value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  protected setQuery(event: Event): void {
    this.filtersService.patch({ query: this.text(event) });
  }

  protected toggleStatus(status: ApplicationStatus): void {
    const current = this.filters().statuses;
    this.filtersService.patch({
      statuses: current.includes(status)
        ? current.filter((s) => s !== status)
        : [...current, status],
    });
  }

  protected setPlatform(event: Event): void {
    this.filtersService.patch({ platform: (this.text(event) || null) as Platform | null });
  }

  protected setContract(event: Event): void {
    this.filtersService.patch({ contractType: (this.text(event) || null) as ContractType | null });
  }

  protected setWorkModel(event: Event): void {
    this.filtersService.patch({ workModel: (this.text(event) || null) as WorkModel | null });
  }

  protected setPriority(event: Event): void {
    this.filtersService.patch({ priority: (this.text(event) || null) as Priority | null });
  }

  protected setArchive(event: Event): void {
    this.filtersService.patch({ archive: this.text(event) as ArchiveFilter });
  }

  protected quickToggle(
    kind: 'international' | 'pendingFollowUp' | 'withoutContact' | 'remote' | 'high',
  ): void {
    const f = this.filters();
    if (kind === 'remote')
      this.filtersService.patch({ workModel: f.workModel === 'remote' ? null : 'remote' });
    else if (kind === 'high')
      this.filtersService.patch({ priority: f.priority === 'high' ? null : 'high' });
    else this.filtersService.toggle(kind);
  }

  protected clearFilters(): void {
    this.filtersService.reset();
  }

  protected sortBy(field: SortField): void {
    this.filtersService.sortBy(field);
  }

  protected sortIcon(field: SortField): string {
    const sort = this.sort();
    if (sort.field !== field) return 'arrow-up-down';
    return sort.direction === 'asc' ? 'arrow-up' : 'arrow-down';
  }

  protected ariaSort(field: SortField): 'ascending' | 'descending' | 'none' {
    const sort = this.sort();
    if (sort.field !== field) return 'none';
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  }

  // ---- Row helpers ----------------------------------------------------------
  protected contactNames(app: Application): string {
    return (this.store.contactsByApplication().get(app.id) ?? []).map((c) => c.fullName).join(', ');
  }

  protected contactsCount(app: Application): number {
    return this.store.contactsByApplication().get(app.id)?.length ?? 0;
  }

  /** Open process with nobody linked: flag it so the user looks for a recruiter. */
  protected needsContact(app: Application): boolean {
    return needsRecruiterContact(app, this.contactsCount(app));
  }

  protected recruiterSearchUrl(app: Application): string {
    return linkedinRecruiterSearchUrl(this.store.companyName(app.companyId));
  }

  protected nextFollowUp(app: Application): string | null {
    return this.store.nextFollowUpByApplication().get(app.id) ?? null;
  }

  protected followUpClass(date: string): string {
    return 'fu fu-' + getFollowUpState({ dueDate: date, completedAt: null }, this.clock.today());
  }

  protected staleDays(app: Application): number | null {
    if (isClosedStatus(app.status)) return null;
    return diffInDays(lastActivityDate(app), this.clock.today());
  }

  protected platform(app: Application): string {
    return platformLabel(app.platform, app.platformOther);
  }

  // ---- Actions --------------------------------------------------------------
  protected newApplication(): void {
    void this.actions.newApplication().then((app) => {
      if (app && !this.isKanban()) void this.router.navigate(['/applications', app.id]);
    });
  }

  protected exportCsv(): void {
    this.backup.exportCsv();
    this.toast.success('CSV exportado.');
  }

  protected loadSample(): void {
    this.backup.loadSampleData();
    this.toast.success('Dados de exemplo carregados.');
  }
}
