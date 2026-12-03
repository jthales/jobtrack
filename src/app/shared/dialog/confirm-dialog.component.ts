import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  /** When set, the user must type this text to enable the confirm button. */
  requireText?: string;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [FormsModule, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="dialog"
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
    >
      <div class="dialog-header">
        <div class="row" style="align-items: flex-start; gap: 12px">
          <span class="confirm-icon" [class.danger]="tone() === 'danger'">
            <svg
              [lucideIcon]="
                tone() === 'danger' ? 'triangle-exclamation-point' : 'circle-question-mark'
              "
              [size]="18"
            ></svg>
          </span>
          <div>
            <h2 id="confirm-title">{{ data.title }}</h2>
            <p id="confirm-message" class="pre-wrap">{{ data.message }}</p>
          </div>
        </div>
      </div>
      @if (data.requireText) {
        <div class="dialog-body">
          <div class="field">
            <label for="confirm-text"
              >Digite <strong>{{ data.requireText }}</strong> para confirmar</label
            >
            <input
              id="confirm-text"
              class="input"
              [ngModel]="typed()"
              (ngModelChange)="typed.set($event)"
              autocomplete="off"
            />
          </div>
        </div>
      }
      <div class="dialog-footer">
        <button type="button" class="btn" (click)="ref.close(false)">
          {{ data.cancelLabel ?? 'Cancelar' }}
        </button>
        <button
          type="button"
          class="btn"
          [class.btn-danger]="tone() === 'danger'"
          [class.btn-primary]="tone() !== 'danger'"
          [disabled]="!canConfirm()"
          (click)="ref.close(true)"
        >
          {{ data.confirmLabel ?? 'Confirmar' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .confirm-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      flex-shrink: 0;
      background: var(--primary-soft);
      color: var(--primary-text);
      &.danger {
        background: var(--danger-soft);
        color: var(--danger);
      }
    }
  `,
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(DIALOG_DATA);
  readonly ref = inject<DialogRef<boolean>>(DialogRef);
  readonly typed = signal('');
  readonly tone = computed(() => this.data.tone ?? 'primary');
  readonly canConfirm = computed(
    () =>
      !this.data.requireText ||
      this.typed().trim().toUpperCase() === this.data.requireText.toUpperCase(),
  );
}
