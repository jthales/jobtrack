import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ISODate } from '../models';
import { todayISO } from '../utils/date.utils';

/** Exposes "today" as a signal so follow-up states refresh after midnight. */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly _today = signal<ISODate>(todayISO());
  readonly today = this._today.asReadonly();

  constructor() {
    const timer = setInterval(() => this.refresh(), 60_000);
    const onFocus = () => this.refresh();
    if (typeof window !== 'undefined') window.addEventListener('focus', onFocus);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus);
    });
  }

  refresh(): void {
    const today = todayISO();
    if (today !== this._today()) this._today.set(today);
  }
}
