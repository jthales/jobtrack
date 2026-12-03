import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { CONTACT_TYPE_OPTIONS, labelOf } from '../../core/domain/catalog';
import { ID } from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { matchesQuery, normalizeText } from '../../core/utils/text.utils';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

export interface LinkContactData {
  applicationId: ID;
}

export type LinkContactResult = { action: 'linked'; count: number } | { action: 'create' };

/** Associates existing contacts to an application (contacts can be reused across applications). */
@Component({
  selector: 'app-link-contact-dialog',
  imports: [LucideDynamicIcon, AvatarComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog" aria-labelledby="lc-title" role="dialog">
      <header class="dialog-header">
        <div>
          <h2 id="lc-title">Vincular contatos</h2>
          <p>Selecione recrutadores já cadastrados ou crie um novo contato.</p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          (click)="ref.close()"
          aria-label="Fechar"
        >
          <svg lucideIcon="x"></svg>
        </button>
      </header>
      <div class="dialog-body stack">
        <div class="input-icon">
          <svg lucideIcon="search"></svg>
          <input
            class="input"
            type="search"
            placeholder="Buscar por nome ou empresa"
            aria-label="Buscar contatos"
            [value]="query()"
            (input)="onQuery($event)"
          />
        </div>
        @if (candidates().length) {
          <ul
            class="list card"
            role="listbox"
            aria-multiselectable="true"
            aria-label="Contatos disponíveis"
          >
            @for (c of candidates(); track c.id) {
              <li>
                <label class="list-item pick" [class.sel]="selected().has(c.id)">
                  <input type="checkbox" [checked]="selected().has(c.id)" (change)="toggle(c.id)" />
                  <app-avatar [name]="c.name" [size]="28" />
                  <span class="list-item-main">
                    <span class="title">{{ c.name }}</span>
                    <span class="meta">{{ c.subtitle }}</span>
                  </span>
                  @if (c.sameCompany) {
                    <span class="badge" style="--badge-color: var(--success)">Mesma empresa</span>
                  }
                </label>
              </li>
            }
          </ul>
        } @else {
          <app-empty-state
            icon="users"
            [compact]="true"
            title="Nenhum contato disponível"
            description="Todos os contatos já estão vinculados ou nenhum corresponde à busca."
          />
        }
      </div>
      <footer class="dialog-footer">
        <button type="button" class="btn" (click)="ref.close({ action: 'create' })">
          <svg lucideIcon="user-plus"></svg>Novo contato
        </button>
        <span class="spacer"></span>
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="!selected().size"
          (click)="confirm()"
        >
          <svg lucideIcon="link"></svg>Vincular {{ selected().size || '' }}
        </button>
      </footer>
    </div>
  `,
  styles: `
    .list {
      max-height: 360px;
      overflow-y: auto;
    }
    .pick {
      cursor: pointer;
      padding: 10px 14px;
      input {
        accent-color: var(--primary);
      }
    }
    .pick:hover,
    .pick.sel {
      background: var(--surface-hover);
    }
  `,
})
export class LinkContactDialogComponent {
  private readonly data = inject<LinkContactData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<LinkContactResult>>(DialogRef);
  private readonly store = inject(DataStore);
  private readonly applications = inject(ApplicationService);
  private readonly toast = inject(ToastService);

  protected readonly query = signal('');
  protected readonly selected = signal(new Set<ID>());

  protected readonly candidates = computed(() => {
    const app = this.store.applicationsById().get(this.data.applicationId);
    const linked = new Set(
      (this.store.contactsByApplication().get(this.data.applicationId) ?? []).map((c) => c.id),
    );
    const companyKey = normalizeText(this.store.companyName(app?.companyId));
    return this.store
      .contacts()
      .filter((c) => !linked.has(c.id))
      .map((c) => {
        const company = this.store.companyName(c.companyId);
        return {
          id: c.id,
          name: c.fullName,
          company,
          sameCompany: !!company && normalizeText(company) === companyKey,
          subtitle: [labelOf(CONTACT_TYPE_OPTIONS, c.contactType), company]
            .filter(Boolean)
            .join(' · '),
        };
      })
      .filter((c) => matchesQuery(this.query(), [c.name, c.company]))
      .sort(
        (a, b) => Number(b.sameCompany) - Number(a.sameCompany) || a.name.localeCompare(b.name),
      );
  });

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected toggle(id: ID): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected confirm(): void {
    const ids = [...this.selected()];
    for (const id of ids) this.applications.linkContact(this.data.applicationId, id);
    this.toast.success(
      ids.length === 1 ? 'Contato vinculado.' : `${ids.length} contatos vinculados.`,
    );
    this.ref.close({ action: 'linked', count: ids.length });
  }
}
