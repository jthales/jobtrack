import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { FollowUp, ID, ISODate } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';
import { addDays } from '../../core/utils/date.utils';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { FollowUpPickerComponent } from '../../shared/ui/follow-up-picker.component';

export interface FollowUpFormData {
  followUp?: FollowUp;
  applicationId?: ID | null;
  contactId?: ID | null;
}

@Component({
  selector: 'app-follow-up-form-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FollowUpPickerComponent, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="dialog"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="fu-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="fu-title">{{ editing ? 'Editar follow-up' : 'Agendar follow-up' }}</h2>
          <p>Você será lembrado no dashboard e nas notificações do app.</p>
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
        <div class="form-grid">
          <div class="field">
            <label for="fu-contact">Contato</label>
            <select id="fu-contact" class="select" formControlName="contactId">
              <option [ngValue]="null">— Nenhum —</option>
              @for (c of contactOptions(); track c.id) {
                <option [ngValue]="c.id">{{ c.label }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="fu-app">Candidatura</label>
            <select id="fu-app" class="select" formControlName="applicationId">
              <option [ngValue]="null">— Nenhuma —</option>
              @for (a of applicationOptions(); track a.id) {
                <option [ngValue]="a.id">{{ a.label }}</option>
              }
            </select>
          </div>
        </div>
        @if (form.touched && !form.controls.contactId.value && !form.controls.applicationId.value) {
          <span class="text-danger text-sm">Selecione um contato ou uma candidatura.</span>
        }
        <div class="field">
          <span class="field-label">Quando?<span class="required">*</span></span>
          <app-follow-up-picker formControlName="dueDate" [allowNone]="false" />
          <app-field-error [control]="form.controls.dueDate" />
        </div>
        <div class="field">
          <label for="fu-note">Lembrete</label>
          <textarea
            id="fu-note"
            class="textarea"
            formControlName="note"
            rows="3"
            placeholder="Ex.: Perguntar sobre o feedback da entrevista técnica"
          ></textarea>
        </div>
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-primary">
          <svg lucideIcon="calendar-plus"></svg>{{ editing ? 'Salvar' : 'Agendar' }}
        </button>
      </footer>
    </form>
  `,
})
export class FollowUpFormDialogComponent {
  private readonly data = inject<FollowUpFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<FollowUp>>(DialogRef);
  private readonly store = inject(DataStore);
  private readonly followUps = inject(FollowUpService);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly editing = !!this.data.followUp;

  protected readonly form = this.fb.group({
    contactId: this.fb.control<ID | null>(
      this.data.followUp?.contactId ?? this.data.contactId ?? null,
    ),
    applicationId: this.fb.control<ID | null>(
      this.data.followUp?.applicationId ?? this.data.applicationId ?? null,
    ),
    dueDate: this.fb.control<ISODate | null>(
      this.data.followUp?.dueDate ??
        addDays(this.clock.today(), this.store.settings().defaultFollowUpDays),
      [Validators.required],
    ),
    note: [this.data.followUp?.note ?? ''],
  });

  protected readonly contactOptions = computed(() =>
    [...this.store.contacts()]
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((c) => {
        const company = this.store.companyName(c.companyId);
        return { id: c.id, label: company ? `${c.fullName} — ${company}` : c.fullName };
      }),
  );

  protected readonly applicationOptions = computed(() =>
    this.store
      .applications()
      .filter((a) => !a.archived || a.id === this.form.controls.applicationId.value)
      .map((a) => ({ id: a.id, label: `${this.store.companyName(a.companyId)} — ${a.jobTitle}` })),
  );

  protected save(): void {
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.dueDate || (!value.contactId && !value.applicationId)) {
      this.toast.error('Revise os campos destacados.');
      return;
    }
    try {
      if (this.data.followUp) {
        this.followUps.update(this.data.followUp.id, {
          contactId: value.contactId,
          applicationId: value.applicationId,
          dueDate: value.dueDate,
          note: value.note,
        });
        this.toast.success('Follow-up atualizado.');
        this.ref.close({ ...this.data.followUp, ...value, dueDate: value.dueDate });
      } else {
        const created = this.followUps.schedule({
          contactId: value.contactId,
          applicationId: value.applicationId,
          dueDate: value.dueDate,
          note: value.note,
        });
        this.toast.success('Follow-up agendado.');
        this.ref.close(created);
      }
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
