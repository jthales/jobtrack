import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { isManualKind } from '../../core/domain/timeline.ops';
import { ID, ManualEventKind, TimelineEvent } from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { ClockService } from '../../core/services/clock.service';
import { ToastService } from '../../core/services/toast.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';

export interface TimelineEventDialogData {
  applicationId: ID;
  event?: TimelineEvent;
  kind?: ManualEventKind;
}

/** Adds a manual event / interview notes, or edits notes of any timeline event. */
@Component({
  selector: 'app-timeline-event-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="dialog"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="te-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="te-title">{{ heading }}</h2>
          <p>
            {{
              manual
                ? 'Registre eventos e anotações de entrevistas na timeline.'
                : 'Eventos automáticos preservam o histórico; apenas as observações podem ser editadas.'
            }}
          </p>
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
        @if (manual) {
          @if (!data.event) {
            <div class="field">
              <span class="field-label" id="te-kind">Tipo</span>
              <div class="chip-row" role="radiogroup" aria-labelledby="te-kind">
                <label class="chip" [class.active]="form.controls.kind.value === 'interview'">
                  <input type="radio" class="sr-only" formControlName="kind" value="interview" />
                  <svg lucideIcon="notebook-pen"></svg>Anotação de entrevista
                </label>
                <label class="chip" [class.active]="form.controls.kind.value === 'manual'">
                  <input type="radio" class="sr-only" formControlName="kind" value="manual" />
                  <svg lucideIcon="sticky-note"></svg>Outro evento
                </label>
              </div>
            </div>
          }
          <div class="form-grid">
            <div class="field">
              <label for="te-title-input">Título</label>
              <input
                id="te-title-input"
                class="input"
                formControlName="title"
                [placeholder]="
                  form.controls.kind.value === 'interview'
                    ? 'Ex.: Entrevista técnica com o time'
                    : 'Ex.: Recebi o teste técnico'
                "
              />
              <app-field-error [control]="form.controls.title" />
            </div>
            <div class="field">
              <label for="te-date">Data</label>
              <input id="te-date" class="input" type="date" formControlName="date" />
              <app-field-error [control]="form.controls.date" />
            </div>
          </div>
        } @else {
          <div class="callout">
            <svg lucideIcon="info"></svg><span>{{ data.event?.title }}</span>
          </div>
        }
        <div class="field">
          <label for="te-notes">{{
            form.controls.kind.value === 'interview' ? 'Anotações da entrevista' : 'Observações'
          }}</label>
          <textarea
            id="te-notes"
            class="textarea"
            formControlName="notes"
            rows="7"
            placeholder="Perguntas feitas, pontos fortes, dúvidas para a próxima etapa..."
          ></textarea>
        </div>
      </div>
      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-primary"><svg lucideIcon="check"></svg>Salvar</button>
      </footer>
    </form>
  `,
})
export class TimelineEventDialogComponent {
  protected readonly data = inject<TimelineEventDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly applications = inject(ApplicationService);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly manual = !this.data.event || isManualKind(this.data.event.kind);
  protected readonly heading = this.data.event
    ? this.manual
      ? 'Editar evento'
      : 'Editar observações'
    : 'Adicionar à timeline';

  protected readonly form = this.fb.group({
    kind: [
      (this.data.event && isManualKind(this.data.event.kind)
        ? this.data.event.kind
        : (this.data.kind ?? 'interview')) as ManualEventKind,
    ],
    title: [this.data.event?.title ?? '', this.manual ? [Validators.maxLength(300)] : []],
    date: [
      this.data.event?.date ?? this.clock.today(),
      [Validators.required, AppValidators.isoDate()],
    ],
    notes: [this.data.event?.notes ?? ''],
  });

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    try {
      if (this.data.event) {
        this.applications.updateEvent(this.data.event.id, {
          title: value.title,
          date: value.date,
          notes: value.notes,
        });
        this.toast.success('Timeline atualizada.');
      } else {
        this.applications.addEvent(this.data.applicationId, value);
        this.toast.success('Evento adicionado à timeline.');
      }
      this.ref.close(true);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
