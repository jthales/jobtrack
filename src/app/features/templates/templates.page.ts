import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  TEMPLATE_CATEGORY_META,
  TEMPLATE_CATEGORY_OPTIONS,
  TEMPLATE_LANGUAGE_OPTIONS,
} from '../../core/domain/catalog';
import { isProfileReady, profileVariables, relevantSkills } from '../../core/domain/profile';
import { extractVariables, renderTemplate, VARIABLE_LABELS } from '../../core/domain/templates';
import {
  ID,
  LINKEDIN_CONNECTION_LIMIT,
  MessageTemplate,
  PROFILE_VARIABLES,
  TEMPLATE_VARIABLES,
  TemplateCategory,
  TemplateLanguage,
  TemplateVariable,
  TemplateVariables,
} from '../../core/models';
import { DataStore } from '../../core/services/data-store';
import { TemplateService } from '../../core/services/template.service';
import { ToastService } from '../../core/services/toast.service';
import { DialogService } from '../../shared/dialog/dialog.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ActionsService } from '../actions.service';

const PROFILE_KEYS = new Set<string>(PROFILE_VARIABLES);
/** Stack of the sample job used in the preview. */
const SAMPLE_JOB_STACK = ['Angular', 'React', 'TypeScript', '.NET', 'Node.js', 'AWS'];

@Component({
  selector: 'app-templates-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LucideDynamicIcon,
    EmptyStateComponent,
    FieldErrorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './templates.page.html',
  styleUrl: './templates.page.scss',
})
export class TemplatesPage {
  private readonly store = inject(DataStore);
  private readonly service = inject(TemplateService);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  private readonly actions = inject(ActionsService);
  private readonly clipboard = inject(Clipboard);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly bodyRef = viewChild<ElementRef<HTMLTextAreaElement>>('body');

  protected readonly categoryOptions = TEMPLATE_CATEGORY_OPTIONS;
  protected readonly languageOptions = TEMPLATE_LANGUAGE_OPTIONS;
  protected readonly contextVariables = TEMPLATE_VARIABLES.filter((key) => !PROFILE_KEYS.has(key));
  protected readonly profileVariableKeys = PROFILE_VARIABLES;
  protected readonly skillsToken = '{{relevantSkills}}';
  protected readonly variableLabels = VARIABLE_LABELS;
  protected readonly limit = LINKEDIN_CONNECTION_LIMIT;

  protected readonly language = signal<TemplateLanguage | 'all'>('all');
  protected readonly selectedId = signal<ID | 'new' | null>(null);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    category: ['custom' as TemplateCategory],
    language: [this.store.settings().templateLanguage as TemplateLanguage],
    body: ['', [Validators.required, Validators.maxLength(5000)]],
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly groups = computed(() => {
    const lang = this.language();
    const templates = this.store.templates().filter((t) => lang === 'all' || t.language === lang);
    return TEMPLATE_CATEGORY_OPTIONS.map((category) => ({
      ...category,
      templates: templates
        .filter((t) => t.category === category.value)
        .sort((a, b) => a.language.localeCompare(b.language) || a.name.localeCompare(b.name)),
    })).filter((group) => group.templates.length);
  });

  protected readonly selected = computed(() => {
    const id = this.selectedId();
    return id && id !== 'new' ? (this.store.templates().find((t) => t.id === id) ?? null) : null;
  });

  private readonly previewLanguage = computed<TemplateLanguage>(
    () => this.formValue().language ?? 'pt',
  );

  /** Sample job and recruiter + the user's real profile. */
  protected readonly sampleVariables = computed<TemplateVariables>(() => {
    const language = this.previewLanguage();
    const settings = this.store.settings();
    return {
      ...profileVariables(settings.profile, language),
      recruiterName: language === 'en' ? 'Sarah' : 'Mariana',
      companyName: 'Polvo',
      jobTitle: 'Senior Software Engineer',
      candidateName: settings.candidateName || 'Alex Rocha',
      applicationDate: language === 'en' ? 'Dec 1, 2026' : '01/12/2026',
      relevantSkills: relevantSkills(SAMPLE_JOB_STACK, settings.profile.skills, language),
    };
  });

  protected readonly usesProfile = computed(() =>
    extractVariables(this.formValue().body ?? '').some((name) => PROFILE_KEYS.has(name)),
  );
  protected readonly profileReady = computed(() =>
    isProfileReady(this.store.settings().profile, this.previewLanguage()),
  );
  protected readonly previewLanguageLabel = computed(
    () => TEMPLATE_LANGUAGE_OPTIONS.find((o) => o.value === this.previewLanguage())?.label ?? '',
  );

  protected readonly preview = computed(() =>
    renderTemplate(this.formValue().body ?? '', this.sampleVariables()),
  );
  protected readonly isLinkedIn = computed(
    () => this.formValue().category === 'linkedin_connection',
  );
  protected readonly length = computed(() => this.preview().length);

  constructor() {
    const first = this.store.templates()[0];
    if (first) this.select(first);
  }

  protected categoryIcon(category: TemplateCategory): string {
    return TEMPLATE_CATEGORY_META[category].icon;
  }

  protected placeholder(key: TemplateVariable): string {
    return `{{${key}}}`;
  }

  protected async trySelect(template: MessageTemplate | null): Promise<void> {
    if (this.form.dirty) {
      const discard = await this.dialogs.confirm({
        title: 'Descartar alterações?',
        message: 'O modelo atual tem alterações não salvas.',
        confirmLabel: 'Descartar',
        tone: 'danger',
      });
      if (!discard) return;
    }
    if (template) this.select(template);
    else this.startNew();
  }

  private select(template: MessageTemplate): void {
    this.selectedId.set(template.id);
    this.form.reset({
      name: template.name,
      category: template.category,
      language: template.language,
      body: template.body,
    });
  }

  private startNew(): void {
    this.selectedId.set('new');
    this.form.reset({
      name: '',
      category: 'custom',
      language:
        this.language() === 'all'
          ? this.store.settings().templateLanguage
          : (this.language() as TemplateLanguage),
      body: '',
    });
  }

  protected insertVariable(key: TemplateVariable): void {
    const textarea = this.bodyRef()?.nativeElement;
    const token = `{{${key}}}`;
    const body = this.form.controls.body.value;
    const start = textarea?.selectionStart ?? body.length;
    const end = textarea?.selectionEnd ?? body.length;
    this.form.controls.body.setValue(body.slice(0, start) + token + body.slice(end));
    this.form.controls.body.markAsDirty();
    queueMicrotask(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    try {
      const id = this.selectedId();
      const saved = this.service.save(this.form.getRawValue(), id && id !== 'new' ? id : undefined);
      this.select(saved);
      this.toast.success('Modelo salvo.');
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  protected async remove(): Promise<void> {
    const template = this.selected();
    if (!template) return;
    const confirmed = await this.dialogs.confirm({
      title: 'Excluir modelo?',
      message: template.isDefault
        ? `"${template.name}" é um modelo padrão. Você pode restaurá-lo depois em "Restaurar padrões".`
        : `"${template.name}" será excluído.`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!confirmed) return;
    this.service.remove(template.id);
    this.form.markAsPristine();
    const next = this.store.templates()[0];
    if (next) this.select(next);
    else this.startNew();
    this.toast.success('Modelo excluído.');
  }

  protected async restoreDefaults(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: 'Restaurar modelos padrão?',
      message:
        'Os 16 modelos padrão (português e inglês) voltarão ao texto original. Seus modelos personalizados são mantidos.',
      confirmLabel: 'Restaurar',
    });
    if (!confirmed) return;
    this.service.restoreDefaults();
    const current = this.selected();
    if (current) this.select(this.store.templates().find((t) => t.id === current.id) ?? current);
    this.toast.success('Modelos padrão restaurados.');
  }

  protected copyPreview(): void {
    if (this.clipboard.copy(this.preview())) this.toast.success('Prévia copiada.');
    else this.toast.error('Não foi possível copiar.');
  }

  protected use(): void {
    const template = this.selected();
    if (template) void this.actions.composeMessage({ templateId: template.id });
  }

  protected setLanguageFilter(event: Event): void {
    this.language.set((event.target as HTMLSelectElement).value as TemplateLanguage | 'all');
  }
}
