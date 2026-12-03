import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  CONTACT_TYPE_OPTIONS,
  labelOf,
  RELATIONSHIP_META,
  RELATIONSHIP_OPTIONS,
} from '../../core/domain/catalog';
import { ContactType, RecruiterContact, RelationshipStatus } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { matchesQuery } from '../../core/utils/text.utils';
import { ActionsService } from '../actions.service';
import { RelativeDatePipe } from '../../shared/pipes/date.pipes';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { ContactLinksComponent } from '../../shared/ui/contact-links.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';

@Component({
  selector: 'app-contacts-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    AvatarComponent,
    ContactLinksComponent,
    EmptyStateComponent,
    SkeletonComponent,
    RelativeDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './contacts.page.html',
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .filters .select {
      width: auto;
      min-width: 150px;
    }
    .name-cell {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 220px;
    }
    .name-cell .sub {
      display: block;
      font-size: 12px;
      color: var(--text-3);
    }
    .m-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px 14px;
    }
    .mobile-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class ContactsPage {
  protected readonly store = inject(DataStore);
  protected readonly clock = inject(ClockService);
  private readonly actions = inject(ActionsService);
  private readonly router = inject(Router);

  protected readonly typeOptions = CONTACT_TYPE_OPTIONS;
  protected readonly relationshipOptions = RELATIONSHIP_OPTIONS;
  protected readonly relationshipMeta = RELATIONSHIP_META;

  protected readonly query = signal('');
  protected readonly type = signal<ContactType | ''>('');
  protected readonly relationship = signal<RelationshipStatus | ''>('');
  protected readonly company = signal('');

  protected readonly companies = computed(() => {
    const names = new Set(
      this.store
        .contacts()
        .map((c) => this.store.companyName(c.companyId))
        .filter(Boolean),
    );
    return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  });

  protected readonly nextFollowUpByContact = computed(() => {
    const map = new Map<string, string>();
    for (const f of this.store.openFollowUps()) {
      if (!f.contactId) continue;
      const current = map.get(f.contactId);
      if (!current || f.dueDate < current) map.set(f.contactId, f.dueDate);
    }
    return map;
  });

  protected readonly results = computed(() =>
    this.store
      .contacts()
      .filter((c) => !this.type() || c.contactType === this.type())
      .filter((c) => !this.relationship() || c.relationshipStatus === this.relationship())
      .filter((c) => !this.company() || this.store.companyName(c.companyId) === this.company())
      .filter((c) =>
        matchesQuery(this.query(), [
          c.fullName,
          this.store.companyName(c.companyId),
          c.jobTitle,
          c.email,
          c.country,
        ]),
      )
      .sort(
        (a, b) =>
          (b.lastInteractionAt ?? '').localeCompare(a.lastInteractionAt ?? '') ||
          a.fullName.localeCompare(b.fullName),
      ),
  );

  protected typeLabel(contact: RecruiterContact): string {
    return labelOf(CONTACT_TYPE_OPTIONS, contact.contactType);
  }

  protected appsCount(contact: RecruiterContact): number {
    return this.store.applicationsByContact().get(contact.id)?.length ?? 0;
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected setType(event: Event): void {
    this.type.set(this.text(event) as ContactType | '');
  }

  protected setRelationship(event: Event): void {
    this.relationship.set(this.text(event) as RelationshipStatus | '');
  }

  protected newContact(): void {
    void this.actions.newContact().then((contact) => {
      if (contact) void this.router.navigate(['/contacts', contact.id]);
    });
  }

  protected interact(contact: RecruiterContact): void {
    void this.actions.recordInteraction({ contactId: contact.id });
  }
}
