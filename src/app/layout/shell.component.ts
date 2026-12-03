import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { filter } from 'rxjs';
import { FOLLOW_UP_STATE_META } from '../core/domain/catalog';
import { ClockService } from '../core/services/clock.service';
import { DataStore } from '../core/services/data-store';
import { FollowUpService, FollowUpView } from '../core/services/follow-up.service';
import { StatsService } from '../core/services/stats.service';
import { ThemeService } from '../core/services/theme.service';
import { ToastService } from '../core/services/toast.service';
import { ActionsService } from '../features/actions.service';
import { ApplicationFiltersService } from '../features/applications/application-filters.service';
import { RelativeDatePipe } from '../shared/pipes/date.pipes';
import { GlobalSearchComponent } from './global-search.component';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
  badge?: () => number;
}

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideDynamicIcon,
    GlobalSearchComponent,
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class ShellComponent {
  protected readonly store = inject(DataStore);
  protected readonly theme = inject(ThemeService);
  protected readonly followUps = inject(FollowUpService);
  protected readonly clock = inject(ClockService);
  private readonly stats = inject(StatsService);
  private readonly applicationFilters = inject(ApplicationFiltersService);
  private readonly actions = inject(ActionsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly search = viewChild.required(GlobalSearchComponent);

  protected readonly navOpen = signal(false);
  protected readonly stateMeta = FOLLOW_UP_STATE_META;
  protected readonly urgent = this.followUps.urgent;
  protected readonly urgentCount = computed(() => this.urgent().length);
  protected readonly overdueCount = computed(() => this.followUps.counts().overdue);
  /** Open applications with no contact: find a Talent Acquisition / recruiter on LinkedIn. */
  protected readonly withoutContact = this.stats.applicationsWithoutContact;
  protected readonly withoutContactCount = computed(() => this.withoutContact().length);
  protected readonly bellCount = computed(() => this.urgentCount() + this.withoutContactCount());
  protected readonly bellLabel = computed(() => {
    const parts: string[] = [];
    if (this.urgentCount()) parts.push(`${this.urgentCount()} follow-up(s) precisam de atenção`);
    if (this.withoutContactCount())
      parts.push(`${this.withoutContactCount()} candidatura(s) sem contato`);
    return parts.length ? `Notificações: ${parts.join(', ')}` : 'Notificações';
  });

  protected readonly nav: NavItem[] = [
    { path: '/', label: 'Dashboard', icon: 'layout-dashboard', exact: true },
    { path: '/applications', label: 'Candidaturas', icon: 'briefcase-business' },
    { path: '/pipeline', label: 'Pipeline', icon: 'square-kanban' },
    { path: '/contacts', label: 'Contatos', icon: 'users' },
    {
      path: '/follow-ups',
      label: 'Follow-ups',
      icon: 'bell-ring',
      badge: () => this.urgentCount(),
    },
    { path: '/rejections', label: 'Recusas e aprendizados', icon: 'lightbulb' },
    { path: '/profile', label: 'Meu perfil', icon: 'id-card' },
    { path: '/templates', label: 'Modelos de mensagem', icon: 'message-square-text' },
    { path: '/settings', label: 'Dados e configurações', icon: 'settings' },
  ];

  private notified = false;

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.navOpen.set(false));

    // In-app notification once per session/day when the app opens.
    effect(() => {
      if (this.notified || this.store.status() !== 'ready') return;
      this.notified = true;
      if (!this.store.settings().inAppNotifications) return;
      const counts = this.followUps.counts();
      const key = `jobtrack:notified:${this.clock.today()}`;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch {
        /* ignore */
      }
      if (counts.overdue + counts.due_today > 0) {
        const parts = [];
        if (counts.due_today) parts.push(`${counts.due_today} para hoje`);
        if (counts.overdue) parts.push(`${counts.overdue} atrasado(s)`);
        this.toast.warning(`Follow-ups: ${parts.join(' e ')}.`, {
          label: 'Ver',
          run: () => void this.router.navigate(['/follow-ups']),
        });
      }
      const missing = this.withoutContactCount();
      if (missing > 0) {
        this.toast.info(
          missing === 1
            ? '1 candidatura em andamento sem contato. Busque um Talent Acquisition da empresa no LinkedIn.'
            : `${missing} candidaturas em andamento sem contato. Busque um Talent Acquisition de cada empresa no LinkedIn.`,
          { label: 'Ver', run: () => this.openWithoutContact() },
        );
      }
    });
  }

  protected newApplication(): void {
    void this.actions.newApplication().then((app) => {
      if (app) void this.router.navigate(['/applications', app.id]);
    });
  }

  protected openFollowUp(view: FollowUpView): void {
    if (view.application) void this.router.navigate(['/applications', view.application.id]);
    else if (view.contact) void this.router.navigate(['/contacts', view.contact.id]);
    else void this.router.navigate(['/follow-ups']);
  }

  /** The JSON database server is off: keep working with this browser's own data. */
  protected useBrowserStorage(): void {
    void this.store
      .switchBackend('browser', false)
      .then(() =>
        this.toast.info(
          'Usando os dados salvos neste navegador. Volte ao banco de dados JSON em Configurações.',
        ),
      );
  }

  protected openApplication(id: string): void {
    void this.router.navigate(['/applications', id]);
  }

  protected openWithoutContact(): void {
    this.applicationFilters.showWithoutContact();
    void this.router.navigate(['/applications']);
  }

  protected completeFollowUp(view: FollowUpView): void {
    void this.actions.completeFollowUp(view.followUp);
  }

  protected onGlobalKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const typing =
      !!target &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    const dialogOpen = !!this.document.querySelector(
      '.cdk-overlay-container .cdk-dialog-container',
    );

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.search().focus();
      return;
    }
    if (typing || dialogOpen || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '/') {
      event.preventDefault();
      this.search().focus();
    } else if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      this.newApplication();
    } else if (event.key === 'Escape' && this.navOpen()) {
      this.navOpen.set(false);
    }
  }
}
