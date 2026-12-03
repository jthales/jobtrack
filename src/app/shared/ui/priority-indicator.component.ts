import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PRIORITY_META } from '../../core/domain/catalog';
import { Priority } from '../../core/models';

/** Linear-style signal bars: 1, 2 or 3 bars filled. */
@Component({
  selector: 'app-priority',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="bars"
      [style.--p-color]="meta().color"
      role="img"
      [attr.aria-label]="'Prioridade ' + meta().label"
      [title]="'Prioridade ' + meta().label"
    >
      <span [class.on]="meta().weight >= 1"></span>
      <span [class.on]="meta().weight >= 2"></span>
      <span [class.on]="meta().weight >= 3"></span>
    </span>
    @if (showLabel()) {
      <span class="label">{{ meta().label }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      color: var(--text-2);
    }
    .bars {
      display: inline-flex;
      align-items: flex-end;
      gap: 2px;
      height: 12px;
      span {
        width: 3px;
        border-radius: 1px;
        background: var(--border-strong);
        &:nth-child(1) {
          height: 5px;
        }
        &:nth-child(2) {
          height: 8px;
        }
        &:nth-child(3) {
          height: 12px;
        }
        &.on {
          background: var(--p-color);
        }
      }
    }
  `,
})
export class PriorityIndicatorComponent {
  readonly priority = input.required<Priority>();
  readonly showLabel = input(false);
  protected readonly meta = computed(() => PRIORITY_META[this.priority()]);
}
