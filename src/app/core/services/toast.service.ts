import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  action: ToastAction | null;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();

  success(message: string, action?: ToastAction): void {
    this.show('success', message, action);
  }

  error(message: string): void {
    this.show('error', message, undefined, 7000);
  }

  info(message: string, action?: ToastAction): void {
    this.show('info', message, action);
  }

  warning(message: string, action?: ToastAction): void {
    this.show('warning', message, action, 6000);
  }

  /** Shows the message of an unknown error (thrown by domain validations). */
  fromError(error: unknown, fallback = 'Algo deu errado. Tente novamente.'): void {
    this.error(error instanceof Error && error.message ? error.message : fallback);
  }

  show(kind: ToastKind, message: string, action?: ToastAction, duration = 4000): void {
    const id = this.nextId++;
    this._toasts.update((list) => [
      ...list.slice(-3),
      { id, kind, message, action: action ?? null },
    ]);
    this.timers.set(
      id,
      setTimeout(() => this.dismiss(id), action ? duration + 2000 : duration),
    );
  }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this._toasts.update((list) => list.filter((toast) => toast.id !== id));
  }
}
