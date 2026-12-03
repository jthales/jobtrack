import { inject, Injectable } from '@angular/core';
import { restoreDefaultTemplates, upsertTemplate } from '../domain/templates';
import { ID, MessageTemplate, TemplateInput } from '../models';
import { DataStore } from './data-store';

@Injectable({ providedIn: 'root' })
export class TemplateService {
  private readonly store = inject(DataStore);
  readonly templates = this.store.templates;

  save(input: TemplateInput, id?: ID): MessageTemplate {
    return this.store.runWithResult((data, ctx) => {
      const result = upsertTemplate(data.templates, input, ctx, id);
      return { data: { ...data, templates: result.templates }, value: result.template };
    });
  }

  remove(id: ID): void {
    this.store.run((data) => ({ ...data, templates: data.templates.filter((t) => t.id !== id) }));
  }

  restoreDefaults(): void {
    this.store.run((data, ctx) => ({
      ...data,
      templates: restoreDefaultTemplates(data.templates, ctx),
    }));
  }
}
