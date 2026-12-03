import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { lastActivityDate, needsRecruiterContact } from '../../core/domain/application.ops';
import {
  CONTACT_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  cycleIndex,
  CycleStep,
  FOLLOW_UP_STATE_META,
  isClosedStatus,
  labelOf,
  nextCycleStatus,
  OUTREACH_META,
  OUTREACH_OPTIONS,
  platformLabel,
  PRIORITY_OPTIONS,
  PROCESS_CYCLE,
  SENIORITY_OPTIONS,
  STATUS_LIST,
  REJECTION_REASON_OPTIONS,
  stageLabel,
  STATUS_META,
  WORK_MODEL_OPTIONS,
  FEEDBACK_STATUS_META,
} from '../../core/domain/catalog';
import { stageBeforeClosing } from '../../core/domain/rejection.ops';
import { TimelineItem } from '../../core/domain/timeline.ops';
import {
  ApplicationStatus,
  ID,
  OutreachStatus,
  Priority,
  RecruiterContact,
  RejectionReason,
} from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';
import { diffInDays } from '../../core/utils/date.utils';
import { linkedinRecruiterSearchUrl, safeUrl } from '../../core/utils/url.utils';
import { ActionsService } from '../actions.service';
import { AppDatePipe, RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { SalaryRangePipe } from '../../shared/pipes/money.pipe';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { ContactLinksComponent } from '../../shared/ui/contact-links.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PriorityIndicatorComponent } from '../../shared/ui/priority-indicator.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge.component';
import { ApplicationActionsMenuComponent } from './application-actions-menu.component';

@Component({
  selector: 'app-application-detail-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    StatusBadgeComponent,
    PriorityIndicatorComponent,
    AvatarComponent,
    ContactLinksComponent,
    EmptyStateComponent,
    ApplicationActionsMenuComponent,
    AppDatePipe,
    RelativeDatePipe,
    SalaryRangePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './application-detail.page.html',
  styleUrl: './application-detail.page.scss',
})
export class ApplicationDetailPage {
  /** Route param bound through `withComponentInputBinding`. */
  readonly id = input.required<string>();

  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly applications = inject(ApplicationService);
  private readonly followUpService = inject(FollowUpService);
  private readonly actions = inject(ActionsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly statusOptions = STATUS_LIST;
  protected readonly priorityOptions = PRIORITY_OPTIONS;
  protected readonly stateMeta = FOLLOW_UP_STATE_META;
  protected readonly outreachMeta = OUTREACH_META;
  protected readonly feedbackMeta = FEEDBACK_STATUS_META;
  protected readonly outreachOptions = OUTREACH_OPTIONS;

  protected readonly app = computed(() => this.store.applicationsById().get(this.id()) ?? null);
  protected readonly companyName = computed(() => this.store.companyName(this.app()?.companyId));
  protected readonly contacts = computed(
    () => this.store.contactsByApplication().get(this.id()) ?? [],
  );
  /** Open process with nobody linked: suggest finding a recruiter on LinkedIn. */
  protected readonly needsContact = computed(() => {
    const app = this.app();
    return !!app && needsRecruiterContact(app, this.contacts().length);
  });
  protected readonly recruiterSearchUrl = computed(() =>
    linkedinRecruiterSearchUrl(this.companyName()),
  );
  protected readonly timeline = computed(() => {
    this.store.timelineEvents();
    this.store.interactions();
    return this.applications.timeline(this.id());
  });
  protected readonly followUps = computed(() =>
    this.followUpService.views().filter((view) => view.followUp.applicationId === this.id()),
  );
  protected readonly openFollowUps = computed(() =>
    this.followUps().filter((v) => v.state !== 'done'),
  );
  protected readonly doneFollowUps = computed(() =>
    this.followUps().filter((v) => v.state === 'done'),
  );

  protected readonly staleDays = computed(() => {
    const app = this.app();
    if (!app || isClosedStatus(app.status)) return null;
    return diffInDays(lastActivityDate(app), this.clock.today());
  });
  protected readonly isStale = computed(
    () => (this.staleDays() ?? 0) >= this.store.settings().staleThresholdDays,
  );

  /** Next stage following the standard cycle (aplicação → seleção → RH → técnica → gestor). */
  protected readonly nextStatus = computed<ApplicationStatus | null>(() => {
    const app = this.app();
    return app ? nextCycleStatus(app.status) : null;
  });

  /**
   * Position in the standard cycle. For closed processes (rejected/withdrawn)
   * it shows the stage where the process stopped, based on the status history.
   */
  protected readonly cycle = computed(() => {
    const app = this.app();
    if (!app) return null;
    const closed = app.status === 'rejected' || app.status === 'withdrawn';
    const stopped = closed ? stageBeforeClosing(this.store.timelineEvents(), app) : null;
    const reference: ApplicationStatus = closed ? (stopped ?? 'applied') : app.status;
    const position = cycleIndex(reference) ?? -1;
    const steps = PROCESS_CYCLE.map((step: CycleStep, index) => ({
      ...step,
      state:
        index < position ? 'done' : index === position ? (closed ? 'stopped' : 'current') : 'todo',
    }));
    return { closed, steps, stoppedAt: stopped ? stageLabel(stopped) : null };
  });

  protected readonly details = computed(() => {
    const app = this.app();
    if (!app) return [];
    return [
      { label: 'Nível', value: labelOf(SENIORITY_OPTIONS, app.seniority) },
      { label: 'Modalidade', value: labelOf(WORK_MODEL_OPTIONS, app.workModel) },
      { label: 'Contratação', value: labelOf(CONTRACT_TYPE_OPTIONS, app.contractType) },
      { label: 'Localização', value: app.location || '—' },
      { label: 'País', value: app.country || '—' },
      { label: 'Plataforma', value: platformLabel(app.platform, app.platformOther) },
      { label: 'Currículo enviado', value: app.resumeVersion || '—' },
    ];
  });

  protected readonly jobUrl = computed(() => safeUrl(this.app()?.jobUrl));
  protected readonly trackingUrl = computed(() => safeUrl(this.app()?.trackingUrl));

  protected statusLabel(status: ApplicationStatus): string {
    return STATUS_META[status].label;
  }

  protected contactType(contact: RecruiterContact): string {
    return labelOf(CONTACT_TYPE_OPTIONS, contact.contactType);
  }

  protected reasonLabel(reason: RejectionReason): string {
    return labelOf(REJECTION_REASON_OPTIONS, reason);
  }

  protected outreach(contactId: ID): OutreachStatus {
    return this.store.outreachOf(this.id(), contactId)?.outreachStatus ?? 'to_contact';
  }

  protected setOutreach(contact: RecruiterContact, status: string): void {
    const current = this.outreach(contact.id);
    if (current === status) return;
    const next = status as OutreachStatus;
    const snapshot = this.store.state();
    this.applications.setOutreach(this.id(), contact.id, next);
    const logged = OUTREACH_META[next].interaction ? ' e registrado no histórico' : '';
    this.toast.success(`${contact.fullName}: "${OUTREACH_META[next].label}"${logged}.`, {
      label: 'Desfazer',
      run: () => this.store.replaceAll(snapshot),
    });
  }

  /** Opens the feedback request template for the contact (copy & register, never sent automatically). */
  protected askFeedback(contactId: ID | null = null): void {
    void this.actions.composeMessage({
      applicationId: this.id(),
      contactId: contactId ?? this.contacts()[0]?.id ?? null,
      category: 'status_inquiry',
    });
  }

  protected contactName(id: string | null): string {
    return (id && this.store.contactsById().get(id)?.fullName) || '';
  }

  protected value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  // ---- Actions -------------------------------------------------------------
  protected changeStatus(status: string): void {
    const app = this.app();
    if (app) this.actions.moveStatus(app, status as ApplicationStatus);
  }

  protected recordRejection(): void {
    void this.actions.recordRejection(this.id());
  }

  protected setPriority(priority: string): void {
    const app = this.app();
    if (app) this.applications.setPriority(app.id, priority as Priority);
  }

  protected edit(): void {
    const app = this.app();
    if (app) void this.actions.editApplication(app);
  }

  protected recordInteraction(contactId: string | null = null): void {
    void this.actions.recordInteraction({ applicationId: this.id(), contactId });
  }

  protected compose(contactId: string | null = null): void {
    void this.actions.composeMessage({
      applicationId: this.id(),
      contactId: contactId ?? this.contacts()[0]?.id ?? null,
    });
  }

  protected linkContacts(): void {
    const app = this.app();
    if (app) void this.actions.linkContacts(app);
  }

  protected unlink(contact: RecruiterContact): void {
    const app = this.app();
    if (app) void this.actions.unlinkContact(app, contact);
  }

  protected scheduleFollowUp(contactId: string | null = null): void {
    void this.actions.scheduleFollowUp({ applicationId: this.id(), contactId });
  }

  protected addEvent(kind: 'manual' | 'interview'): void {
    void this.actions.addTimelineEvent(this.id(), kind);
  }

  protected editItem(item: TimelineItem): void {
    if (item.event) void this.actions.editTimelineEvent(item.event);
    else if (item.interaction) void this.actions.editInteraction(item.interaction);
  }

  protected deleteItem(item: TimelineItem): void {
    if (item.event) void this.actions.deleteTimelineEvent(item.event);
    else if (item.interaction) void this.actions.deleteInteraction(item.interaction);
  }

  protected readonly followUpActions = {
    complete: (id: string) => {
      const view = this.followUps().find((v) => v.followUp.id === id);
      if (view) void this.actions.completeFollowUp(view.followUp);
    },
    edit: (id: string) => {
      const view = this.followUps().find((v) => v.followUp.id === id);
      if (view) void this.actions.editFollowUp(view.followUp);
    },
    remove: (id: string) => {
      const view = this.followUps().find((v) => v.followUp.id === id);
      if (view) void this.actions.deleteFollowUp(view.followUp);
    },
    reopen: (id: string) => {
      const view = this.followUps().find((v) => v.followUp.id === id);
      if (view) this.actions.reopenFollowUp(view.followUp);
    },
  };

  protected back(): void {
    void this.router.navigate(['/applications']);
  }
}
