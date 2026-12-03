import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

@Component({
  selector: 'app-empty-state',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty" [class.compact]="compact()">
      <div class="empty-icon"><svg [lucideIcon]="icon()" [size]="compact() ? 20 : 24"></svg></div>
      <h3>{{ title() }}</h3>
      @if (description()) {
        <p>{{ description() }}</p>
      }
      <div class="empty-actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 48px 24px;
      gap: 8px;
      &.compact {
        padding: 24px 16px;
      }
    }
    .empty-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 52px;
      height: 52px;
      margin-bottom: 6px;
      border-radius: 14px;
      color: var(--primary-text);
      background: var(--primary-soft);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary) 20%, transparent);
    }
    .compact .empty-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
    }
    h3 {
      font-size: 15px;
    }
    .compact h3 {
      font-size: 13.5px;
    }
    p {
      max-width: 420px;
      color: var(--text-3);
      font-size: 13px;
    }
    .empty-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 8px;
    }
    .empty-actions:empty {
      display: none;
    }
  `,
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly compact = input(false);
}
