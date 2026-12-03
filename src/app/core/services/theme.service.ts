import { computed, DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { ThemePreference } from '../models';
import { DataStore } from './data-store';

/** Applies light/dark theme to <html data-theme> based on the user setting. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly store = inject(DataStore);
  private readonly document = inject(DOCUMENT);
  private readonly systemDark = signal(false);

  readonly preference = computed<ThemePreference>(() => this.store.settings().theme);
  readonly resolved = computed<'light' | 'dark'>(() => {
    const preference = this.preference();
    if (preference === 'system') return this.systemDark() ? 'dark' : 'light';
    return preference;
  });

  constructor() {
    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    if (media) {
      this.systemDark.set(media.matches);
      media.addEventListener('change', (event) => this.systemDark.set(event.matches));
    }

    effect(() => {
      const theme = this.resolved();
      const root = this.document.documentElement;
      root.dataset['theme'] = theme;
      root.style.colorScheme = theme;
      try {
        localStorage.setItem('jobtrack:theme', theme);
      } catch {
        /* storage blocked: the theme still applies for this session */
      }
    });
  }

  toggle(): void {
    this.store.updateSettings({ theme: this.resolved() === 'dark' ? 'light' : 'dark' });
  }

  set(theme: ThemePreference): void {
    this.store.updateSettings({ theme });
  }
}
