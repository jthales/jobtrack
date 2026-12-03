import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ISODate } from '../../core/models';
import { ClockService } from '../../core/services/clock.service';
import { DataStore } from '../../core/services/data-store';
import { addDays, diffInDays, isISODate } from '../../core/utils/date.utils';
import { AppDatePipe, RelativeDatePipe } from '../pipes/date.pipes';

let nextId = 0;

/**
 * Picks the next follow-up date with suggestions (3/7/14 days by default,
 * configurable in settings), a custom interval in days, or an exact date.
 */
@Component({
  selector: 'app-follow-up-picker',
  imports: [AppDatePipe, RelativeDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => FollowUpPickerComponent),
      multi: true,
    },
  ],
  template: `
    <div class="picker">
      <div class="chip-row" role="group" [attr.aria-label]="label()">
        @if (allowNone()) {
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="value() === null"
            [disabled]="disabled()"
            (click)="select(null)"
          >
            Sem follow-up
          </button>
        }
        @for (days of intervals(); track days) {
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="value() === dateIn(days)"
            [disabled]="disabled()"
            (click)="select(dateIn(days))"
          >
            Em {{ days }} {{ days === 1 ? 'dia' : 'dias' }}
          </button>
        }
      </div>
      <div class="custom">
        <label class="custom-days" [attr.for]="id + '-days'">
          <span>ou em</span>
          <input
            [id]="id + '-days'"
            class="input input-sm"
            type="number"
            min="1"
            max="365"
            inputmode="numeric"
            [value]="customDays()"
            [disabled]="disabled()"
            (input)="onDays($event)"
          />
          <span>dias</span>
        </label>
        <label class="sr-only" [attr.for]="id + '-date'">Data exata do follow-up</label>
        <input
          [id]="id + '-date'"
          class="input input-sm"
          type="date"
          [min]="today()"
          [value]="value() ?? ''"
          [disabled]="disabled()"
          (change)="onDate($event)"
        />
      </div>
      @if (value(); as date) {
        <span class="hint"
          >Próximo follow-up: <strong>{{ date | appDate }}</strong> ({{
            date | relativeDate: today()
          }})</span
        >
      }
    </div>
  `,
  styles: `
    .picker {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .custom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .custom-days {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      color: var(--text-3);
    }
    .custom-days .input {
      width: 72px;
    }
    .custom input[type='date'] {
      width: auto;
    }
    .hint {
      font-size: 12.5px;
      color: var(--text-3);
      strong {
        color: var(--text);
        font-weight: 500;
      }
    }
  `,
})
export class FollowUpPickerComponent implements ControlValueAccessor {
  private readonly clock = inject(ClockService);
  private readonly store = inject(DataStore);

  readonly allowNone = input(true);
  readonly label = input('Sugestões de follow-up');

  protected readonly id = `fup-${nextId++}`;
  protected readonly value = signal<ISODate | null>(null);
  protected readonly disabled = signal(false);
  protected readonly today = this.clock.today;
  protected readonly intervals = computed(() => this.store.settings().followUpIntervals);
  protected readonly customDays = computed(() => {
    const value = this.value();
    if (!value) return '';
    const days = diffInDays(this.today(), value);
    return days > 0 && !this.intervals().includes(days) ? String(days) : '';
  });

  private onChange: (value: ISODate | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected dateIn(days: number): ISODate {
    return addDays(this.today(), days);
  }

  protected select(value: ISODate | null): void {
    this.value.set(value);
    this.onChange(value);
    this.onTouched();
  }

  protected onDays(event: Event): void {
    const days = Number((event.target as HTMLInputElement).value);
    if (Number.isInteger(days) && days > 0 && days <= 365) this.select(this.dateIn(days));
  }

  protected onDate(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.select(isISODate(value) ? value : null);
  }

  writeValue(value: ISODate | null): void {
    this.value.set(value && isISODate(value) ? value : null);
  }

  registerOnChange(fn: (value: ISODate | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }
}
