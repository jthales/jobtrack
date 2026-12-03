import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ThemeService } from './core/services/theme.service';
import { ShellComponent } from './layout/shell.component';
import { ToastContainerComponent } from './shared/ui/toast-container.component';

@Component({
  selector: 'app-root',
  imports: [ShellComponent, ToastContainerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-shell /><app-toast-container />`,
})
export class App {
  // Instantiated eagerly so the theme is applied before the first render.
  protected readonly theme = inject(ThemeService);
}
