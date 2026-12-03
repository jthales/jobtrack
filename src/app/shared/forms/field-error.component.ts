import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { errorMessage } from './validators';

/** Shows the first validation error of a control once it has been touched. */
@Component({
  selector: 'app-field-error',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message(); as text) {
      <span class="error" role="alert" [id]="errorId()"
        ><svg lucideIcon="circle-x" [size]="13"></svg>{{ text }}</span
      >
    }
  `,
  host: { style: 'display: contents' },
})
export class FieldErrorComponent {
  readonly control = input.required<AbstractControl>();
  /** Also show group-level errors with these keys (e.g. salary range). */
  readonly groupErrors = input<string[]>([]);
  readonly errorId = input<string | null>(null);

  private readonly version = signal(0);

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      const bump = () => this.version.update((v) => v + 1);
      const own = control.events.subscribe(bump);
      // Group validators run after the child emits, so listen to the parent too.
      const parent = control.parent?.events.subscribe(bump);
      onCleanup(() => {
        own.unsubscribe();
        parent?.unsubscribe();
      });
    });
  }

  protected readonly message = computed(() => {
    this.version();
    const control = this.control();
    if (!control.touched && !control.dirty) return null;
    const own = errorMessage(control.errors);
    if (own) return own;
    const parentErrors = control.parent?.errors;
    for (const key of this.groupErrors()) {
      if (parentErrors?.[key]) return errorMessage({ [key]: parentErrors[key] });
    }
    return null;
  });
}
