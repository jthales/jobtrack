import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { INTERACTION_META, INTERACTION_OPTIONS } from '../../core/domain/catalog';
import { ID, Interaction, InteractionType, ISODate } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';
import { addDays } from '../../core/utils/date.utils';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';
import { FollowUpPickerComponent } from '../../shared/ui/follow-up-picker.component';

export interface InteractionDialogData {
  contactId?: ID | null;
  applicationId?: ID | null;
  type?: InteractionType;
  /** Edit an existing interaction (type/date/notes only). */
  interaction?: Interaction;
}

@Component({
  selector: 'app-interaction-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FollowUpPickerComponent, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="dialog"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="interaction-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="interaction-title">{{ editing ? 'Editar interação' : 'Registrar interação' }}</h2>
          <p>Nada é enviado automaticamente — registre aqui o que você fez ou recebeu.</p>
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
        @if (!editing) {
          <div class="form-grid">
            <div class="field">
              <label for="i-contact">Contato</label>
              <select id="i-contact" class="select" formControlName="contactId">
                <option [ngValue]="null">— Nenhum —</option>
                @for (contact of contactOptions(); track contact.id) {
                  <option [ngValue]="contact.id">{{ contact.label }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="i-app">Candidatura</label>
              <select id="i-app" class="select" formControlName="applicationId">
                <option [ngValue]="null">— Nenhuma —</option>
                @for (app of applicationOptions(); track app.id) {
                  <option [ngValue]="app.id">{{ app.label }}</option>
                }
              </select>
            </div>
          </div>
          @if (missingTarget()) {
            <span class="text-danger text-sm">Selecione um contato ou uma candidatura.</span>
          }
        }

        <div class="field">
          <span class="field-label" id="i-type-label">Tipo de interação</span>
          <div class="types" role="radiogroup" aria-labelledby="i-type-label">
            @for (option of typeOptions; track option.value) {
              <label class="chip type" [class.active]="form.controls.type.value === option.value">
                <input type="radio" class="sr-only" formControlName="type" [value]="option.value" />
                <svg [lucideIcon]="option.icon"></svg>{{ option.label }}
              </label>
            }
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="i-date">Data</label>
            <input id="i-date" class="input" type="date" formControlName="date" />
            <app-field-error [control]="form.controls.date" />
          </div>
        </div>

        <div class="field">
          <label for="i-notes">Observações</label>
          <textarea
            id="i-notes"
            class="textarea"
            formControlName="notes"
            rows="3"
            placeholder="O que foi dito, próximos passos..."
          ></textarea>
        </div>

        @if (!editing) {
          <div class="field">
            <span class="field-label">Agendar próximo follow-up</span>
            <app-follow-up-picker formControlName="nextFollowUp" />
          </div>
        }
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-primary">
          <svg lucideIcon="check"></svg>{{ editing ? 'Salvar' : 'Registrar' }}
        </button>
      </footer>
    </form>
  `,
  styles: `
    .types {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
    .type {
      justify-content: flex-start;
      border-radius: var(--radius);
      height: 34px;
    }
    @media (max-width: 520px) {
      .types {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class InteractionDialogComponent {
  private readonly data = inject<InteractionDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Interaction>>(DialogRef);
  private readonly store = inject(DataStore);
  private readonly followUps = inject(FollowUpService);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly editing = !!this.data.interaction;
  protected readonly typeOptions = INTERACTION_OPTIONS;

  private readonly initialType: InteractionType =
    this.data.interaction?.type ?? this.data.type ?? 'message_sent';

  protected readonly form = this.fb.group({
    contactId: this.fb.control<ID | null>(
      this.data.interaction?.contactId ?? this.data.contactId ?? null,
    ),
    applicationId: this.fb.control<ID | null>(
      this.data.interaction?.applicationId ?? this.data.applicationId ?? null,
    ),
    type: [this.initialType],
    date: [
      this.data.interaction?.date ?? this.clock.today(),
      [Validators.required, AppValidators.isoDate()],
    ],
    notes: [this.data.interaction?.notes ?? ''],
    nextFollowUp: this.fb.control<ISODate | null>(this.suggestedFollowUp(this.initialType)),
  });

  protected readonly contactOptions = computed(() => {
    const linked = new Set(
      this.data.applicationId
        ? (this.store.contactsByApplication().get(this.data.applicationId) ?? []).map((c) => c.id)
        : [],
    );
    return [...this.store.contacts()]
      .sort(
        (a, b) =>
          Number(linked.has(b.id)) - Number(linked.has(a.id)) ||
          a.fullName.localeCompare(b.fullName),
      )
      .map((contact) => {
        const company = this.store.companyName(contact.companyId);
        return {
          id: contact.id,
          label: company ? `${contact.fullName} — ${company}` : contact.fullName,
        };
      });
  });

  protected readonly applicationOptions = computed(() => {
    const linked = new Set(
      this.data.contactId
        ? (this.store.applicationsByContact().get(this.data.contactId) ?? []).map((a) => a.id)
        : [],
    );
    return this.store
      .applications()
      .filter((app) => !app.archived || app.id === this.data.applicationId)
      .sort(
        (a, b) =>
          Number(linked.has(b.id)) - Number(linked.has(a.id)) ||
          b.updatedAt.localeCompare(a.updatedAt),
      )
      .map((app) => ({
        id: app.id,
        label: `${this.store.companyName(app.companyId)} — ${app.jobTitle}`,
      }));
  });

  protected missingTarget(): boolean {
    const { contactId, applicationId } = this.form.getRawValue();
    return this.form.touched && !contactId && !applicationId;
  }

  constructor() {
    this.form.controls.type.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((type) => {
        if (!this.form.controls.nextFollowUp.dirty && !this.form.controls.nextFollowUp.touched) {
          this.form.controls.nextFollowUp.setValue(this.suggestedFollowUp(type));
        }
      });
  }

  private suggestedFollowUp(type: InteractionType): ISODate | null {
    if (INTERACTION_META[type].direction !== 'outbound') return null;
    return addDays(this.clock.today(), this.store.settings().defaultFollowUpDays);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || (!this.editing && !value.contactId && !value.applicationId)) {
      this.toast.error('Revise os campos destacados.');
      return;
    }
    try {
      if (this.data.interaction) {
        this.followUps.updateInteraction(this.data.interaction.id, {
          type: value.type,
          date: value.date,
          notes: value.notes,
        });
        this.toast.success('Interação atualizada.');
        this.ref.close({
          ...this.data.interaction,
          type: value.type,
          date: value.date,
          notes: value.notes,
        });
        return;
      }
      const interaction = this.followUps.recordInteraction({
        contactId: value.contactId,
        applicationId: value.applicationId,
        type: value.type,
        date: value.date,
        notes: value.notes,
        nextFollowUp: value.nextFollowUp ? { dueDate: value.nextFollowUp, note: '' } : null,
      });
      this.toast.success(
        value.nextFollowUp ? 'Interação registrada e follow-up agendado.' : 'Interação registrada.',
      );
      this.ref.close(interaction);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
