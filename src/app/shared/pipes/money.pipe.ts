import { Pipe, PipeTransform } from '@angular/core';

function format(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value)}`;
  }
}

/** Formats a salary range: "R$ 10.000 – R$ 12.000", "até US$ 90.000", "—". */
@Pipe({ name: 'salaryRange' })
export class SalaryRangePipe implements PipeTransform {
  transform(min: number | null, max: number | null, currency: string): string {
    if (min === null && max === null) return '—';
    if (min !== null && max !== null)
      return min === max
        ? format(min, currency)
        : `${format(min, currency)} – ${format(max, currency)}`;
    if (min !== null) return `a partir de ${format(min, currency)}`;
    return `até ${format(max as number, currency)}`;
  }
}
