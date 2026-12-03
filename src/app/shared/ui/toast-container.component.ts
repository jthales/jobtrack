import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { Toast, ToastKind, ToastService } from '../../core/services/toast.service';

const ICONS: Record<ToastKind, string> = {
  success: 'circle-check',
  error: 'circle-x',
  info: 'info',
  warning: 'triangle-exclamation-point',
};

@Component({
  selector: 'app-toast-container',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts" aria-live="polite" aria-atomic="false">
      @for (toast of toasts.toasts(); track toast.id) {
        <div
          class="toast"
          [class]="'toast toast-' + toast.kind"
          [attr.role]="toast.kind === 'error' ? 'alert' : 'status'"
        >
          <svg [lucideIcon]="icon(toast)" [size]="18"></svg>
          <span class="msg">{{ toast.message }}</span>
          @if (toast.action; as action) {
            <button type="button" class="btn btn-sm btn-ghost action" (click)="runAction(toast)">
              {{ action.label }}
            </button>
          }
          <button
            type="button"
            class="close"
            (click)="toasts.dismiss(toast.id)"
            aria-label="Fechar notificação"
          >
            <svg lucideIcon="x" [size]="14"></svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2000;
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(380px, calc(100vw - 32px));
      pointer-events: none;
    }
    .toast {
      --t-color: var(--info);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 10px 10px 14px;
      border-radius: var(--radius);
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 3px solid var(--t-color);
      box-shadow: var(--shadow-lg);
      font-size: 13px;
      pointer-events: auto;
      animation: slide-up 0.18s ease-out;
      > svg {
        color: var(--t-color);
      }
    }
    .toast-success {
      --t-color: var(--success);
    }
    .toast-error {
      --t-color: var(--danger);
    }
    .toast-warning {
      --t-color: var(--warning);
    }
    .msg {
      flex: 1;
      color: var(--text);
    }
    .action {
      color: var(--primary-text);
      font-weight: 600;
    }
    .close {
      display: inline-flex;
      padding: 4px;
      border: 0;
      border-radius: var(--radius-xs);
      background: none;
      color: var(--text-3);
      &:hover {
        background: var(--surface-hover);
        color: var(--text);
      }
    }
    @media (max-width: 900px) {
      .toasts {
        right: 16px;
        left: 16px;
        width: auto;
        bottom: 80px;
      }
    }
  `,
})
export class ToastContainerComponent {
  protected readonly toasts = inject(ToastService);

  protected icon(toast: Toast): string {
    return ICONS[toast.kind];
  }

  protected runAction(toast: Toast): void {
    toast.action?.run();
    this.toasts.dismiss(toast.id);
  }
}
