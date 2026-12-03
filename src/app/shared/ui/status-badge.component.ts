import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STATUS_META } from '../../core/domain/catalog';
import { ApplicationStatus } from '../../core/models';

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [style.--badge-color]="meta().color" [title]="meta().label"
    ><span class="dot"></span>{{ short() ? meta().shortLabel : meta().label }}</span
  >`,
  host: { style: 'display: inline-flex; min-width: 0; max-width: 100%' },
})
export class StatusBadgeComponent {
  readonly status = input.required<ApplicationStatus>();
  readonly short = input(false);
  protected readonly meta = computed(() => STATUS_META[this.status()]);
}
