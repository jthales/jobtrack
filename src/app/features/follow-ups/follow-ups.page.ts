import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { FOLLOW_UP_STATE_META } from '../../core/domain/catalog';
import { primaryApplicationFor } from '../../core/domain/message-suggestion';
import { ContactSuggestion } from '../../core/domain/stats';
import { FollowUpState } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService, FollowUpView } from '../../core/services/follow-up.service';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../core/services/toast.service';
import { addDays, formatDate } from '../../core/utils/date.utils';
import { matchesQuery } from '../../core/utils/text.utils';
import { ActionsService } from '../actions.service';
import { AppDatePipe, RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';

type Tab = 'open' | FollowUpState;

@Component({
  selector: 'app-follow-ups-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    AvatarComponent,
    EmptyStateComponent,
    SkeletonComponent,
    AppDatePipe,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-ups.page.html',
  styleUrl: './follow-ups.page.scss',
})
export class FollowUpsPage {
  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly service = inject(FollowUpService);
  private readonly stats = inject(StatsService);
  private readonly actions = inject(ActionsService);
  private readonly toast = inject(ToastService);

  protected readonly stateMeta = FOLLOW_UP_STATE_META;
  protected readonly tab = signal<Tab>('open');
  protected readonly query = signal('');
  protected readonly counts = this.service.counts;
  protected readonly suggestions = this.stats.contactSuggestions;

  protected readonly tabs = computed(() => {
    const c = this.counts();
    return [
      {
        id: 'open' as Tab,
        label: 'Abertos',
        count: c.overdue + c.due_today + c.pending,
        color: 'var(--primary)',
      },
      {
        id: 'overdue' as Tab,
        label: 'Atrasados',
        count: c.overdue,
        color: FOLLOW_UP_STATE_META.overdue.color,
      },
      {
        id: 'due_today' as Tab,
        label: 'Vence hoje',
        count: c.due_today,
        color: FOLLOW_UP_STATE_META.due_today.color,
      },
      {
        id: 'pending' as Tab,
        label: 'Pendentes',
        count: c.pending,
        color: FOLLOW_UP_STATE_META.pending.color,
      },
      {
        id: 'done' as Tab,
        label: 'Concluídos',
        count: c.done,
        color: FOLLOW_UP_STATE_META.done.color,
      },
    ];
  });

  protected readonly items = computed(() => {
    const tab = this.tab();
    return this.service
      .views()
      .filter((v) => (tab === 'open' ? v.state !== 'done' : v.state === tab))
      .filter((v) =>
        matchesQuery(this.query(), [
          v.contact?.fullName,
          v.application?.jobTitle,
          v.companyName,
          v.followUp.note,
        ]),
      );
  });

  protected title(view: FollowUpView): string {
    return view.contact?.fullName ?? view.application?.jobTitle ?? 'Follow-up';
  }

  protected subtitle(view: FollowUpView): string {
    const parts = [];
    if (view.contact && view.application) parts.push(view.application.jobTitle);
    if (view.companyName) parts.push(view.companyName);
    return parts.join(' · ');
  }

  protected recordInteraction(): void {
    void this.actions.recordInteraction();
  }

  protected newFollowUp(): void {
    void this.actions.scheduleFollowUp();
  }

  protected complete(view: FollowUpView): void {
    void this.actions.completeFollowUp(view.followUp);
  }

  protected edit(view: FollowUpView): void {
    void this.actions.editFollowUp(view.followUp);
  }

  protected remove(view: FollowUpView): void {
    void this.actions.deleteFollowUp(view.followUp);
  }

  protected reopen(view: FollowUpView): void {
    this.actions.reopenFollowUp(view.followUp);
  }

  protected snooze(view: FollowUpView, days: number): void {
    const base =
      view.followUp.dueDate < this.clock.today() ? this.clock.today() : view.followUp.dueDate;
    const dueDate = addDays(base, days);
    this.service.update(view.followUp.id, { dueDate });
    this.toast.success(`Follow-up adiado para ${formatDate(dueDate)}.`);
  }

  protected scheduleFor(s: ContactSuggestion): void {
    void this.actions.scheduleFollowUp({
      contactId: s.contact.id,
      applicationId: this.store.applicationsByContact().get(s.contact.id)?.[0]?.id ?? null,
    });
  }

  /** Opens the composer with the template that fits where this conversation stands. */
  protected messageFor(s: ContactSuggestion): void {
    void this.actions.composeMessage({
      contactId: s.contact.id,
      applicationId: primaryApplicationFor(
        this.store.applicationsByContact().get(s.contact.id) ?? [],
      ),
    });
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
