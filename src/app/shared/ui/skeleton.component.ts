import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Placeholder blocks shown while data is loading. */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (variant()) {
      @case ('cards') {
        <div class="cards">
          @for (i of items(); track i) {
            <div class="card sk-card">
              <span class="skeleton" style="width: 40%; height: 12px"></span>
              <span class="skeleton" style="width: 60%; height: 26px"></span>
            </div>
          }
        </div>
      }
      @default {
        <div class="card">
          @for (i of items(); track i) {
            <div class="sk-row">
              <span class="skeleton" style="width: 32px; height: 32px; border-radius: 50%"></span>
              <div class="grow" style="display: grid; gap: 6px">
                <span
                  class="skeleton"
                  [style.width.%]="55 + (i % 3) * 12"
                  style="height: 12px"
                ></span>
                <span class="skeleton" style="width: 35%; height: 10px"></span>
              </div>
            </div>
          }
        </div>
      }
    }
  `,
  styles: `
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 12px;
    }
    .sk-card {
      display: grid;
      gap: 12px;
      padding: 16px;
    }
    .sk-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
    }
    .sk-row + .sk-row {
      border-top: 1px solid var(--border);
    }
  `,
  host: { 'aria-busy': 'true', 'aria-label': 'Carregando' },
})
export class SkeletonComponent {
  readonly variant = input<'list' | 'cards'>('list');
  readonly count = input(4);
  protected readonly items = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}
