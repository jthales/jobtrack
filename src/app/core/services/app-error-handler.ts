import { ErrorHandler, inject, Injectable } from '@angular/core';
import { ToastService } from './toast.service';

/** Logs unexpected errors and informs the user without flooding the screen. */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private readonly toast = inject(ToastService);
  private lastToastAt = 0;

  handleError(error: unknown): void {
    console.error(error);
    const now = Date.now();
    if (now - this.lastToastAt < 5000) return;
    this.lastToastAt = now;
    this.toast.error('Ocorreu um erro inesperado. Seus dados salvos não foram afetados.');
  }
}
