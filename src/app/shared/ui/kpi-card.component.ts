import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

@Component({
  selector: 'app-kpi-card',
  imports: [LucideDynamicIcon, RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (link()) {
      <a
        class="kpi card"
        [routerLink]="link()"
        [queryParams]="queryParams()"
        [style.--kpi-color]="color()"
        [attr.aria-label]="label() + ': ' + value()"
      >
        <ng-container *ngTemplateOutlet="content" />
      </a>
    } @else {
      <div class="kpi card" [style.--kpi-color]="color()">
        <ng-container *ngTemplateOutlet="content" />
      </div>
    }
    <ng-template #content>
      <div class="kpi-top">
        <span class="kpi-label">{{ label() }}</span>
        <span class="kpi-icon"><svg [lucideIcon]="icon()" [size]="15"></svg></span>
      </div>
      <div class="kpi-value">{{ value() }}</div>
      @if (hint()) {
        <div class="kpi-hint">{{ hint() }}</div>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .kpi {
      display: flex;
      flex-direction: column;
      gap: 6px;
      height: 100%;
      padding: 14px 16px;
      color: inherit;
      text-decoration: none;
      transition:
        border-color 0.12s,
        box-shadow 0.12s,
        transform 0.12s;
    }
    a.kpi:hover {
      border-color: color-mix(in srgb, var(--kpi-color) 45%, var(--border));
      box-shadow: var(--shadow-md);
      text-decoration: none;
    }
    .kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .kpi-label {
      color: var(--text-2);
      font-size: 12.5px;
      font-weight: 500;
    }
    .kpi-icon {
      display: inline-flex;
      padding: 6px;
      border-radius: 8px;
      color: var(--kpi-color);
      background: color-mix(in srgb, var(--kpi-color) 12%, transparent);
    }
    .kpi-value {
      font-size: 26px;
      font-weight: 650;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
    }
    .kpi-hint {
      color: var(--text-3);
      font-size: 12px;
    }
  `,
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input('circle-check');
  readonly color = input('var(--primary)');
  readonly hint = input('');
  readonly link = input<string | null>(null);
  readonly queryParams = input<Record<string, string> | null>(null);
}
