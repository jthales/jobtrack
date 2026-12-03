import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  FEEDBACK_STATUS_OPTIONS,
  REJECTION_REASON_OPTIONS,
  stageLabel,
} from '../../core/domain/catalog';
import { stageBeforeClosing } from '../../core/domain/rejection.ops';
import { FeedbackStatus, ID, ISODate, RejectionReason } from '../../core/models';
import { ApplicationService } from '../../core/services/application.service';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';

export interface RejectionDialogData {
  applicationId: ID;
}

/** "Por que não seguiu?" — collects the reasons and feedback of a rejection. */
@Component({
  selector: 'app-rejection-dialog',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="dialog"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      aria-labelledby="rj-title"
    >
      <header class="dialog-header">
        <div>
          <h2 id="rj-title">Por que não seguiu?</h2>
          <p>{{ subtitle }}</p>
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
        <div class="callout">
          <svg lucideIcon="lightbulb"></svg>
          <span>
            Mesmo sem retorno da empresa, registre a sua percepção. Com o tempo aparecem os padrões
            — e você pode gerar um relatório em <strong>Recusas e aprendizados</strong> para
            analisar com uma IA.
          </span>
        </div>

        <div class="field">
          <span class="field-label" id="rj-reasons">Motivos (marque quantos quiser)</span>
          <div class="chip-row" role="group" aria-labelledby="rj-reasons">
            @for (option of reasonOptions; track option.value) {
              <label class="chip" [class.active]="hasReason(option.value)">
                <input
                  type="checkbox"
                  class="sr-only"
                  [checked]="hasReason(option.value)"
                  (change)="toggleReason(option.value)"
                />
                {{ option.label }}
              </label>
            }
          </div>
        </div>

        <div class="field">
          <span class="field-label" id="rj-status">Feedback da empresa</span>
          <div class="chip-row" role="radiogroup" aria-labelledby="rj-status">
            @for (option of statusOptions; track option.value) {
              <label class="chip" [class.active]="feedbackStatus() === option.value">
                <input
                  type="radio"
                  class="sr-only"
                  formControlName="feedbackStatus"
                  [value]="option.value"
                />
                <span class="dot" [style.background]="option.color"></span>
                {{ option.label }}
              </label>
            }
          </div>
        </div>

        @if (feedbackStatus() === 'received') {
          <div class="form-grid">
            <div class="field span-2">
              <label for="rj-feedback">O que a empresa disse</label>
              <textarea
                id="rj-feedback"
                class="textarea"
                formControlName="feedback"
                rows="4"
                placeholder="Cole aqui o feedback recebido do recrutador ou do gestor."
              ></textarea>
              <app-field-error [control]="form.controls.feedback" />
            </div>
            <div class="field">
              <label for="rj-date">Data do feedback</label>
              <input id="rj-date" class="input" type="date" formControlName="feedbackAt" />
              <app-field-error [control]="form.controls.feedbackAt" />
            </div>
          </div>
        }

        <div class="field">
          <label for="rj-lessons">Minha análise: o que posso melhorar?</label>
          <textarea
            id="rj-lessons"
            class="textarea"
            formControlName="lessons"
            rows="4"
            placeholder="Ex.: travei no live coding; treinar algoritmos com tempo; preparar respostas em inglês sobre meus projetos."
          ></textarea>
          <app-field-error [control]="form.controls.lessons" />
        </div>
      </div>

      <footer class="dialog-footer">
        <span class="spacer"></span>
        <button type="button" class="btn" (click)="ref.close()">Agora não</button>
        <button type="submit" class="btn btn-primary"><svg lucideIcon="check"></svg>Salvar</button>
      </footer>
    </form>
  `,
  styles: `
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }
  `,
})
export class RejectionDialogComponent {
  private readonly data = inject<RejectionDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly store = inject(DataStore);
  private readonly applications = inject(ApplicationService);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly reasonOptions = REJECTION_REASON_OPTIONS;
  protected readonly statusOptions = FEEDBACK_STATUS_OPTIONS;

  private readonly app = this.store.applicationsById().get(this.data.applicationId);
  private readonly current = this.app?.rejection ?? null;

  protected readonly subtitle = (() => {
    const app = this.app;
    if (!app) return '';
    const stage = stageBeforeClosing(this.store.timelineEvents(), app);
    const where = stage ? ` · parou em ${stageLabel(stage)}` : '';
    return `${this.store.companyName(app.companyId)} — ${app.jobTitle}${where}`;
  })();

  protected readonly form = this.fb.group({
    reasons: this.fb.control<RejectionReason[]>(this.current?.reasons ?? []),
    feedbackStatus: [(this.current?.feedbackStatus ?? 'pending') as FeedbackStatus],
    feedback: [this.current?.feedback ?? '', [Validators.maxLength(5000)]],
    feedbackAt: this.fb.control<ISODate | null>(this.current?.feedbackAt ?? null, [
      AppValidators.isoDate(),
    ]),
    lessons: [this.current?.lessons ?? '', [Validators.maxLength(5000)]],
  });

  private readonly reasons = toSignal(this.form.controls.reasons.valueChanges, {
    initialValue: this.form.controls.reasons.value,
  });
  protected readonly feedbackStatus = toSignal(this.form.controls.feedbackStatus.valueChanges, {
    initialValue: this.form.controls.feedbackStatus.value,
  });
  private readonly selected = computed(() => new Set(this.reasons()));

  protected hasReason(reason: RejectionReason): boolean {
    return this.selected().has(reason);
  }

  protected toggleReason(reason: RejectionReason): void {
    const control = this.form.controls.reasons;
    const next = control.value.includes(reason)
      ? control.value.filter((r) => r !== reason)
      : [...control.value, reason];
    control.setValue(next);
    control.markAsDirty();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.app) return;
    const value = this.form.getRawValue();
    try {
      this.applications.setRejection(this.app.id, {
        reasons: value.reasons,
        feedbackStatus: value.feedbackStatus,
        feedback: value.feedbackStatus === 'received' ? value.feedback : '',
        feedbackAt:
          value.feedbackStatus === 'received' ? value.feedbackAt || this.clock.today() : null,
        lessons: value.lessons,
      });
      this.toast.success('Motivo da recusa registrado.');
      this.ref.close(true);
    } catch (error) {
      this.toast.fromError(error);
    }
  }
}
