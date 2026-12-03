import { Pipe, PipeTransform } from '@angular/core';
import {
  diffInDays,
  formatDate,
  formatRelative,
  toLocalISODate,
} from '../../core/utils/date.utils';

/** `{{ value | appDate }}` → 01/12/2026, `{{ value | appDate: 'short' }}` → 01/12 */
@Pipe({ name: 'appDate' })
export class AppDatePipe implements PipeTransform {
  transform(value: string | null | undefined, style: 'short' | 'long' = 'long'): string {
    return formatDate(value, style);
  }
}

/** `{{ date | relativeDate: today }}` → "há 3 dias", "amanhã" */
@Pipe({ name: 'relativeDate' })
export class RelativeDatePipe implements PipeTransform {
  transform(value: string | null | undefined, today: string): string {
    return formatRelative(value, today);
  }
}

/** `{{ date | daysSince: today }}` → number of days (0 when missing). */
@Pipe({ name: 'daysSince' })
export class DaysSincePipe implements PipeTransform {
  transform(value: string | null | undefined, today: string): number {
    const local = toLocalISODate(value);
    return local ? diffInDays(local, today) : 0;
  }
}
