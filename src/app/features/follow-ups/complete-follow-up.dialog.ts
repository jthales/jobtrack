import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { INTERACTION_OPTIONS } from '../../core/domain/catalog';
import { ID, InteractionType, ISODate } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { FollowUpService } from '../../core/services/follow-up.service';
import { ToastService } from '../../core/services/toast.service';
import { addDays } from '../../core/utils/date.utils';
import { AppDatePipe } from '../../shared/pipes/date.pipes';
import { AppValidators } from '../../shared/forms/validators';
import { FollowUpPickerComponent } from '../../shared/ui/follow-up-picker.component';

export interface CompleteFollowUpData {
  followUpId: ID;
}

/** "Marcar como realizado": logs the interaction and optionally schedules the next follow-up. */
@Component({
  selector: 'app-complete-follow-up-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FollowUpPickerComponent, AppDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="dialog"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="complete-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="complete-title">Marcar follow-up como realizado</h2>
          @if (view(); as v) {
            <p>
              {{ v.contact?.fullName ?? 'Candidatura' }}
              @if (v.companyName) {
                · {{ v.companyName }}
              }
              @if (v.application) {
                · {{ v.application.jobTitle }}
              }
              · previsto para {{ v.followUp.dueDate | appDate }}
            </p>
          }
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
        @if (view()?.followUp?.note; as note) {
          <div class="callout">
            <svg lucideIcon="sticky-note"></svg><span class="pre-wrap">{{ note }}</span>
          </div>
        }
        <div class="form-grid">
          <div class="field">
            <label for="cf-type">O que foi feito?</label>
            <select id="cf-type" class="select" formControlName="type">
              @for (option of typeOptions; track option.value) {
                <option [value]="option.value">{{ option.label }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="cf-date">Data</label>
            <input id="cf-date" class="input" type="date" formControlName="date" />
          </div>
          <div class="field span-2">
            <label for="cf-notes">Observações</label>
            <textarea id="cf-notes" class="textarea" formControlName="notes" rows="3"></textarea>
          </div>
          <div class="field span-2">
            <span class="field-label">Agendar próximo acompanhamento</span>
            <app-follow-up-picker formControlName="nextFollowUp" />
          </div>
        </div>
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-primary">
          <svg lucideIcon="check-check"></svg>Marcar como realizado
        </button>
      </footer>
    </form>
  `,
})
export class CompleteFollowUpDialogComponent {
  private readonly data = inject<CompleteFollowUpData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly followUps = inject(FollowUpService);
  private readonly store = inject(DataStore);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly typeOptions = INTERACTION_OPTIONS;
  protected readonly view = computed(() =>
    this.followUps.views().find((v) => v.followUp.id === this.data.followUpId),
  );

  protected readonly form = this.fb.group({
    type: ['follow_up_done' as InteractionType],
    date: [this.clock.today(), [Validators.required, AppValidators.isoDate()]],
    notes: [''],
    nextFollowUp: this.fb.control<ISODate | null>(
      addDays(this.clock.today(), this.store.settings().defaultFollowUpDays),
    ),
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    try {
      this.followUps.complete(this.data.followUpId, {
        type: value.type,
        date: value.date,
        notes: value.notes,
        nextFollowUp: value.nextFollowUp ? { dueDate: value.nextFollowUp, note: '' } : null,
      });
      this.toast.success(
        value.nextFollowUp ? 'Follow-up concluído e próximo agendado.' : 'Follow-up concluído.',
      );
      this.ref.close(true);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
