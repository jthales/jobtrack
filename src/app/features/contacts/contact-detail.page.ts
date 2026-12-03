import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  CONTACT_TYPE_OPTIONS,
  FOLLOW_UP_STATE_META,
  INTERACTION_META,
  OUTREACH_META,
  labelOf,
  RELATIONSHIP_META,
} from '../../core/domain/catalog';
import { primaryApplicationFor } from '../../core/domain/message-suggestion';
import { Application, ID, Interaction } from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService, FollowUpView } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';
import { safeUrl, whatsappLink } from '../../core/utils/url.utils';
import { ActionsService } from '../actions.service';
import { AppDatePipe, RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { StatusBadgeComponent } from '../../shared/ui/status-badge.component';

@Component({
  selector: 'app-contact-detail-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    AvatarComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    AppDatePipe,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './contact-detail.page.html',
  styleUrl: './contact-detail.page.scss',
})
export class ContactDetailPage {
  readonly id = input.required<string>();

  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly followUpService = inject(FollowUpService);
  private readonly applications = inject(ApplicationService);
  private readonly actions = inject(ActionsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly interactionMeta = INTERACTION_META;
  protected readonly relationshipMeta = RELATIONSHIP_META;
  protected readonly outreachMeta = OUTREACH_META;
  protected readonly stateMeta = FOLLOW_UP_STATE_META;
  protected readonly linkTarget = signal<ID | ''>('');

  protected readonly contact = computed(() => this.store.contactsById().get(this.id()) ?? null);
  protected readonly companyName = computed(() =>
    this.store.companyName(this.contact()?.companyId),
  );
  protected readonly typeLabel = computed(() =>
    labelOf(CONTACT_TYPE_OPTIONS, this.contact()?.contactType),
  );
  protected readonly linkedin = computed(() => safeUrl(this.contact()?.linkedinUrl));
  protected readonly whatsapp = computed(() => whatsappLink(this.contact()?.whatsapp));

  protected outreachLabel(applicationId: ID): { label: string; color: string } {
    const status = this.store.outreachOf(applicationId, this.id())?.outreachStatus ?? 'to_contact';
    return OUTREACH_META[status];
  }

  protected readonly linkedApps = computed(
    () => this.store.applicationsByContact().get(this.id()) ?? [],
  );
  protected readonly availableApps = computed(() => {
    const linked = new Set(this.linkedApps().map((a) => a.id));
    return this.store.applications().filter((a) => !linked.has(a.id) && !a.archived);
  });

  protected readonly interactions = computed(() =>
    [...(this.store.interactionsByContact().get(this.id()) ?? [])].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    ),
  );
  protected readonly followUps = computed(() =>
    this.followUpService
      .views()
      .filter((v) => v.followUp.contactId === this.id() && v.state !== 'done'),
  );

  protected readonly stats = computed(() => {
    const list = this.interactions();
    return {
      total: list.length,
      outbound: list.filter((i) => INTERACTION_META[i.type].direction === 'outbound').length,
      inbound: list.filter((i) => INTERACTION_META[i.type].direction === 'inbound').length,
    };
  });

  protected appLabel(id: ID | null): string {
    if (!id) return '';
    const app = this.store.applicationsById().get(id);
    return app ? `${app.jobTitle} · ${this.store.companyName(app.companyId)}` : '';
  }

  protected text(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected edit(): void {
    const contact = this.contact();
    if (contact) void this.actions.editContact(contact);
  }

  protected async remove(): Promise<void> {
    const contact = this.contact();
    if (contact && (await this.actions.deleteContact(contact)))
      void this.router.navigate(['/contacts']);
  }

  protected record(type?: Interaction['type']): void {
    void this.actions.recordInteraction({
      contactId: this.id(),
      applicationId: this.linkedApps()[0]?.id ?? null,
      type,
    });
  }

  protected compose(): void {
    void this.actions.composeMessage({
      contactId: this.id(),
      applicationId: primaryApplicationFor(this.linkedApps()),
    });
  }

  protected schedule(): void {
    void this.actions.scheduleFollowUp({
      contactId: this.id(),
      applicationId: this.linkedApps()[0]?.id ?? null,
    });
  }

  protected link(): void {
    const target = this.linkTarget();
    if (!target) return;
    this.applications.linkContact(target, this.id());
    this.linkTarget.set('');
    this.toast.success('Contato vinculado à candidatura.');
  }

  protected unlink(app: Application): void {
    const contact = this.contact();
    if (contact) void this.actions.unlinkContact(app, contact);
  }

  protected editInteraction(interaction: Interaction): void {
    void this.actions.editInteraction(interaction);
  }

  protected deleteInteraction(interaction: Interaction): void {
    void this.actions.deleteInteraction(interaction);
  }

  protected complete(view: FollowUpView): void {
    void this.actions.completeFollowUp(view.followUp);
  }

  protected editFollowUp(view: FollowUpView): void {
    void this.actions.editFollowUp(view.followUp);
  }
}
