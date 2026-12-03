import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ChartData, ChartOptions } from 'chart.js';
import { FOLLOW_UP_STATE_META, RELATIONSHIP_META } from '../../core/domain/catalog';
import { primaryApplicationFor } from '../../core/domain/message-suggestion';
import { MissingContactItem } from '../../core/domain/missing-contacts';
import { ContactSuggestion } from '../../core/domain/stats';
import { BackupService } from '../../core/services/backup.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService, FollowUpView } from '../../core/services/follow-up.service';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../core/services/toast.service';
import { formatDate } from '../../core/utils/date.utils';
import { ActionsService } from '../actions.service';
import { ApplicationFiltersService } from '../applications/application-filters.service';
import { RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { ChartComponent } from '../../shared/ui/chart.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { KpiCardComponent } from '../../shared/ui/kpi-card.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge.component';

const PLATFORM_COLORS = [
  '#5b5bd6',
  '#0ea5e9',
  '#14b8a6',
  '#f59e0b',
  '#a855f7',
  '#ef4444',
  '#64748b',
  '#22c55e',
];

@Component({
  selector: 'app-dashboard-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    KpiCardComponent,
    ChartComponent,
    EmptyStateComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    AvatarComponent,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly statsService = inject(StatsService);
  private readonly followUps = inject(FollowUpService);
  private readonly actions = inject(ActionsService);
  private readonly backup = inject(BackupService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly filters = inject(ApplicationFiltersService);

  protected readonly stats = this.statsService.dashboard;
  protected readonly stale = computed(() => this.statsService.staleApplications().slice(0, 5));
  protected readonly suggestions = computed(() =>
    this.statsService.contactSuggestions().slice(0, 5),
  );
  protected readonly withoutContact = computed(() =>
    this.statsService.applicationsWithoutContact().slice(0, 5),
  );
  protected readonly withoutContactTotal = computed(
    () => this.statsService.applicationsWithoutContact().length,
  );
  protected readonly urgent = computed(() => this.followUps.urgent().slice(0, 6));
  protected readonly urgentTotal = computed(() => this.followUps.urgent().length);
  protected readonly stateMeta = FOLLOW_UP_STATE_META;
  protected readonly relationshipMeta = RELATIONSHIP_META;
  protected readonly todayLabel = computed(() => {
    const label = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(`${this.clock.today()}T12:00:00`));
    return label.charAt(0).toUpperCase() + label.slice(1);
  });
  protected readonly greeting = computed(() => {
    const name = this.store.settings().candidateName.trim().split(/\s+/)[0];
    return name ? `Olá, ${name}` : 'Dashboard';
  });
  protected readonly hasPriorities = computed(
    () =>
      this.urgent().length +
        this.suggestions().length +
        this.withoutContact().length +
        this.stale().length >
      0,
  );

  // ---- Charts --------------------------------------------------------------
  protected readonly statusChart = computed<ChartData<'bar'>>(() => {
    const items = this.stats().byStatus.filter((item) => item.count > 0);
    return {
      labels: items.map((item) => item.label),
      datasets: [
        {
          label: 'Candidaturas',
          data: items.map((item) => item.count),
          backgroundColor: items.map((item) => item.color ?? '#5b5bd6'),
          borderRadius: 6,
          maxBarThickness: 22,
        },
      ],
    };
  });

  protected readonly statusOptions: ChartOptions<'bar'> = {
    indexAxis: 'y',
    plugins: { legend: { display: false } },
    scales: {
      x: { beginAtZero: true, ticks: { precision: 0 }, grid: { display: true } },
      y: { grid: { display: false } },
    },
  };

  protected readonly platformChart = computed<ChartData<'doughnut'>>(() => {
    const items = this.stats().byPlatform;
    return {
      labels: items.map((item) => item.label),
      datasets: [
        {
          data: items.map((item) => item.count),
          backgroundColor: items.map((_, index) => PLATFORM_COLORS[index % PLATFORM_COLORS.length]),
          borderWidth: 0,
          hoverOffset: 6,
        },
      ],
    };
  });

  protected readonly platformOptions: ChartOptions<'doughnut'> = {
    cutout: '68%',
    plugins: { legend: { position: 'right' } },
  };

  protected readonly timeChart = computed<ChartData<'line'>>(() => {
    const series = this.stats().overTime;
    return {
      labels: series.map((point) => formatDate(point.weekStart, 'short')),
      datasets: [
        {
          label: 'Candidaturas por semana',
          data: series.map((point) => point.count),
          borderColor: '#5b5bd6',
          backgroundColor: 'rgba(91, 91, 214, 0.15)',
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
      ],
    };
  });

  protected readonly timeOptions: ChartOptions<'line'> = {
    plugins: { legend: { display: false } },
    scales: {
      y: { beginAtZero: true, ticks: { precision: 0 } },
      x: { grid: { display: false } },
    },
  };

  protected readonly funnelChart = computed<ChartData<'bar'>>(() => {
    const steps = this.stats().funnel;
    return {
      labels: steps.map((step) => `${step.label} · ${step.rate}%`),
      datasets: [
        {
          label: 'Candidaturas',
          data: steps.map((step) => step.count),
          backgroundColor: ['#5b5bd6', '#0ea5e9', '#a855f7', '#f59e0b', '#22c55e'],
          borderRadius: 6,
          maxBarThickness: 26,
        },
      ],
    };
  });

  protected readonly funnelOptions: ChartOptions<'bar'> = {
    indexAxis: 'y',
    plugins: { legend: { display: false } },
    scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } },
  };

  // ---- Actions -------------------------------------------------------------
  protected newApplication(): void {
    void this.actions.newApplication().then((app) => {
      if (app) void this.router.navigate(['/applications', app.id]);
    });
  }

  protected recordInteraction(): void {
    void this.actions.recordInteraction();
  }

  protected complete(view: FollowUpView): void {
    void this.actions.completeFollowUp(view.followUp);
  }

  protected scheduleFor(suggestion: ContactSuggestion): void {
    void this.actions.scheduleFollowUp({ contactId: suggestion.contact.id });
  }

  /** Opens the composer with the template that fits where this conversation stands. */
  protected messageFor(suggestion: ContactSuggestion): void {
    const apps = this.store.applicationsByContact().get(suggestion.contact.id) ?? [];
    void this.actions.composeMessage({
      contactId: suggestion.contact.id,
      applicationId: primaryApplicationFor(apps),
    });
  }

  protected addContact(item: MissingContactItem): void {
    void this.actions.linkContacts(item.application);
  }

  protected showAllWithoutContact(): void {
    this.filters.showWithoutContact();
    void this.router.navigate(['/applications']);
  }

  protected loadSample(): void {
    this.backup.loadSampleData();
    this.toast.success(
      'Dados de exemplo carregados. Explore à vontade e limpe quando quiser em Configurações.',
    );
  }
}
