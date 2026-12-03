import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from '../../core/utils/text.utils';

const PALETTE = [
  '#5b5bd6',
  '#0ea5e9',
  '#14b8a6',
  '#a855f7',
  '#f59e0b',
  '#ef4444',
  '#22c55e',
  '#d946ef',
];

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="avatar"
    [class.avatar-square]="square()"
    [style.--avatar-size]="size() + 'px'"
    [style.color]="color()"
    [style.background]="background()"
    aria-hidden="true"
    >{{ letters() }}</span
  >`,
  host: { style: 'display: inline-flex' },
})
export class AvatarComponent {
  readonly name = input.required<string>();
  readonly size = input(32);
  readonly square = input(false);

  protected readonly letters = computed(() => initials(this.name()));
  protected readonly color = computed(() => {
    let hash = 0;
    for (const char of this.name()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return PALETTE[hash % PALETTE.length];
  });
  protected readonly background = computed(
    () => `color-mix(in srgb, ${this.color()} 14%, transparent)`,
  );
}
