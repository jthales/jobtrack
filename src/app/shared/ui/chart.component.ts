import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartData,
  ChartOptions,
  ChartType,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { ThemeService } from '../../core/services/theme.service';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Theme-aware Chart.js wrapper. Re-creates the chart when the theme or type changes. */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="chart-box" [style.height.px]="height()">
    <canvas #canvas role="img" [attr.aria-label]="ariaLabel()"></canvas>
  </div>`,
  styles: `
    :host {
      display: block;
    }
    .chart-box {
      position: relative;
      width: 100%;
    }
  `,
})
export class ChartComponent {
  readonly type = input.required<ChartType>();
  readonly data = input.required<ChartData>();
  readonly options = input<ChartOptions>({});
  readonly height = input(260);
  readonly ariaLabel = input('Gráfico');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly theme = inject(ThemeService);
  private chart: Chart | null = null;
  private renderedKey = '';

  constructor() {
    afterRenderEffect(() => {
      const type = this.type();
      const data = this.data();
      const options = this.options();
      const theme = this.theme.resolved();
      const canvas = this.canvas().nativeElement;
      untracked(() => this.render(canvas, type, data, options, theme));
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  private render(
    canvas: HTMLCanvasElement,
    type: ChartType,
    data: ChartData,
    options: ChartOptions,
    theme: string,
  ): void {
    const key = `${type}|${theme}`;
    if (this.chart && key === this.renderedKey) {
      this.chart.data = data;
      this.chart.options = this.withTheme(options);
      this.chart.update();
      return;
    }
    this.chart?.destroy();
    this.renderedKey = key;
    this.chart = new Chart(canvas, { type, data, options: this.withTheme(options) });
  }

  private withTheme(options: ChartOptions): ChartOptions {
    const text = cssVar('--text-2', '#555');
    const grid = cssVar('--border', '#e5e5e5');
    const surface = cssVar('--surface', '#fff');
    const font = cssVar('--font-sans', 'system-ui');
    Chart.defaults.color = text;
    Chart.defaults.borderColor = grid;
    Chart.defaults.font.family = font;
    Chart.defaults.font.size = 12;
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      ...options,
      plugins: {
        ...options.plugins,
        legend: {
          labels: { color: text, boxWidth: 10, boxHeight: 10, usePointStyle: true },
          ...options.plugins?.legend,
        },
        tooltip: {
          backgroundColor: cssVar('--text', '#111'),
          titleColor: surface,
          bodyColor: surface,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          ...options.plugins?.tooltip,
        },
      },
    } as ChartOptions;
  }
}
