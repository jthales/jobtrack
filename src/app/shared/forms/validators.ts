import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { isISODate } from '../../core/utils/date.utils';
import {
  isValidEmail,
  isValidHttpUrl,
  isValidPhone,
  normalizeUrl,
} from '../../core/utils/url.utils';

export const AppValidators = {
  /** Accepts empty values, bare domains ("linkedin.com/in/x") or http(s) URLs. */
  url(): ValidatorFn {
    return (control: AbstractControl<string | null>): ValidationErrors | null => {
      const value = control.value?.trim();
      if (!value) return null;
      return isValidHttpUrl(normalizeUrl(value)) ? null : { url: true };
    };
  },

  email(): ValidatorFn {
    return (control: AbstractControl<string | null>) =>
      isValidEmail(control.value) ? null : { email: true };
  },

  phone(): ValidatorFn {
    return (control: AbstractControl<string | null>) =>
      isValidPhone(control.value) ? null : { phone: true };
  },

  isoDate(): ValidatorFn {
    return (control: AbstractControl<string | null>) =>
      !control.value || isISODate(control.value) ? null : { date: true };
  },

  notBlank(): ValidatorFn {
    return (control: AbstractControl<string | null>) =>
      control.value !== null && control.value.trim().length === 0 && control.value.length > 0
        ? { required: true }
        : null;
  },

  /** Group validator: `max` must be ≥ `min` when both are set. */
  range(minKey: string, maxKey: string): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const min = group.get(minKey)?.value as number | null | undefined;
      const max = group.get(maxKey)?.value as number | null | undefined;
      if (min === null || min === undefined || max === null || max === undefined) return null;
      return max < min ? { range: true } : null;
    };
  },
};

const MESSAGES: Record<string, (error: unknown) => string> = {
  required: () => 'Campo obrigatório.',
  url: () => 'Informe um link válido (ex.: https://...).',
  email: () => 'E-mail inválido.',
  phone: () => 'Telefone inválido. Inclua DDI e DDD, ex.: +55 11 99999-9999.',
  date: () => 'Data inválida.',
  min: (error) => `Valor mínimo: ${(error as { min: number }).min}.`,
  max: (error) => `Valor máximo: ${(error as { max: number }).max}.`,
  maxlength: (error) =>
    `Máximo de ${(error as { requiredLength: number }).requiredLength} caracteres.`,
  range: () => 'O valor máximo deve ser maior ou igual ao mínimo.',
};

export function errorMessage(errors: ValidationErrors | null): string | null {
  if (!errors) return null;
  const [key, value] = Object.entries(errors)[0] ?? [];
  if (!key) return null;
  return MESSAGES[key]?.(value) ?? 'Valor inválido.';
}
