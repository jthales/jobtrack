import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { provideLucideConfig, provideLucideIcons } from '@lucide/angular';
import { routes } from './app.routes';
import { AppErrorHandler } from './core/services/app-error-handler';
import { AppTitleStrategy } from './core/services/app-title-strategy';
import { APP_ICONS } from './core/icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    provideLucideIcons(...APP_ICONS),
    provideLucideConfig({ size: 16, strokeWidth: 2 }),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    { provide: TitleStrategy, useExisting: AppTitleStrategy },
  ],
};
