import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TEMPLATE_CATEGORY_META, TEMPLATE_LANGUAGE_OPTIONS } from '../../core/domain/catalog';
import {
  isProfileEmpty,
  isProfileReady,
  profileVariables,
  relevantSkills,
} from '../../core/domain/profile';
import { formatApplicationDate, renderTemplate } from '../../core/domain/templates';
import {
  CandidateProfile,
  LINKEDIN_CONNECTION_LIMIT,
  PITCH_RECOMMENDED_LENGTH,
  TemplateCategory,
  TemplateLanguage,
  UserSettings,
} from '../../core/models';
import { normalizeProfile, PROFILE_LIMITS } from '../../core/persistence/data-schema';
import {
  buildProfileFile,
  parseProfileFile,
  ProfileFileError,
} from '../../core/persistence/profile-file';
import { DataStore } from '../../core/services/data-store';
import { ToastService } from '../../core/services/toast.service';
import { downloadFile, readFileAsText } from '../../core/utils/download.utils';
import { DialogService } from '../../shared/dialog/dialog.service';
import { FieldErrorComponent } from '../../shared/forms/field-error.component';
import { AppValidators } from '../../shared/forms/validators';

const PREVIEW_CATEGORIES: TemplateCategory[] = [
  'linkedin_connection',
  'first_message',
  'resume_submission',
  'thanks_connection',
];

/** Used in the preview when there is no application yet. */
const SAMPLE_JOB = {
  companyName: 'Polvo',
  jobTitle: 'Senior Software Engineer',
  techStack: ['Angular', 'React', 'TypeScript', '.NET', 'AWS'],
  appliedAt: null as string | null,
};

@Component({
  selector: 'app-profile-page',
  imports: [ReactiveFormsModule, RouterLink, LucideDynamicIcon, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage {
  protected readonly store = inject(DataStore);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly languages = TEMPLATE_LANGUAGE_OPTIONS;
  protected readonly limits = PROFILE_LIMITS;
  protected readonly pitchTarget = PITCH_RECOMMENDED_LENGTH;
  protected readonly inviteLimit = LINKEDIN_CONNECTION_LIMIT;
  protected readonly previewOptions = PREVIEW_CATEGORIES.map((c) => TEMPLATE_CATEGORY_META[c]);

  protected readonly language = signal<TemplateLanguage>(this.store.settings().templateLanguage);
  protected readonly previewCategory = signal<TemplateCategory>('first_message');

  private textGroup() {
    return this.fb.group({
      pitch: ['', [Validators.maxLength(PROFILE_LIMITS.pitch)]],
      summary: ['', [Validators.maxLength(PROFILE_LIMITS.summary)]],
      highlights: ['', [Validators.maxLength(PROFILE_LIMITS.highlights)]],
    });
  }

  protected readonly form = this.fb.group({
    candidateName: ['', [Validators.maxLength(200)]],
    portfolioUrl: ['', [AppValidators.url()]],
    skills: ['', [Validators.maxLength(2000)]],
    pt: this.textGroup(),
    en: this.textGroup(),
  });

  private readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Profile as it would be saved right now (drives readiness and the preview). */
  protected readonly draft = computed<CandidateProfile>(() => {
    const value = this.value();
    return normalizeProfile({
      portfolioUrl: value.portfolioUrl,
      skills: value.skills,
      pt: value.pt,
      en: value.en,
    });
  });

  protected readonly ready = computed(() => ({
    pt: isProfileReady(this.draft(), 'pt'),
    en: isProfileReady(this.draft(), 'en'),
  }));
  protected readonly pitchLength = computed(() => this.draft()[this.language()].pitch.length);
  protected readonly skillCount = computed(() => this.draft().skills.length);

  /** Most recent open application, so the preview speaks about a real job. */
  private readonly previewJob = computed(() => {
    const latest = [...this.store.applications()]
      .filter((a) => !a.archived)
      .sort((a, b) => (b.appliedAt ?? '').localeCompare(a.appliedAt ?? ''))[0];
    return latest
      ? {
          companyName: this.store.companyName(latest.companyId),
          jobTitle: latest.jobTitle,
          techStack: latest.techStack,
          appliedAt: latest.appliedAt,
        }
      : SAMPLE_JOB;
  });
  protected readonly previewJobLabel = computed(
    () => `${this.previewJob().jobTitle} — ${this.previewJob().companyName}`,
  );

  protected readonly preview = computed(() => {
    const language = this.language();
    const category = this.previewCategory();
    const templates = this.store
      .templates()
      .filter((t) => t.category === category && t.language === language);
    const template = templates.find((t) => t.isDefault) ?? templates[0];
    if (!template) return '';
    const job = this.previewJob();
    const profile = this.draft();
    return renderTemplate(template.body, {
      ...profileVariables(profile, language),
      recruiterName: language === 'en' ? 'Sarah' : 'Mariana',
      companyName: job.companyName,
      jobTitle: job.jobTitle,
      applicationDate: formatApplicationDate(job.appliedAt, language),
      candidateName: (this.value().candidateName ?? '').trim(),
      relevantSkills: relevantSkills(job.techStack, profile.skills, language),
    });
  });
  protected readonly previewLength = computed(() => this.preview().length);
  protected readonly isInvite = computed(() => this.previewCategory() === 'linkedin_connection');

  constructor() {
    // Keep the form in sync with external changes (import, other tab) unless the user is editing.
    effect(() => {
      const settings = this.store.settings();
      untracked(() => {
        if (!this.form.dirty) this.form.reset(this.toFormValue(settings));
      });
    });
  }

  private toFormValue(settings: UserSettings) {
    const { profile } = settings;
    return {
      candidateName: settings.candidateName,
      portfolioUrl: profile.portfolioUrl,
      skills: profile.skills.join(', '),
      pt: { ...profile.pt },
      en: { ...profile.en },
    };
  }

  protected textControls(language: TemplateLanguage) {
    return this.form.controls[language].controls;
  }

  protected setLanguage(language: TemplateLanguage): void {
    this.language.set(language);
  }

  protected setPreview(event: Event): void {
    this.previewCategory.set((event.target as HTMLSelectElement).value as TemplateCategory);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.toast.error('Revise os campos destacados.');
      return;
    }
    try {
      this.store.updateSettings({
        candidateName: this.form.controls.candidateName.value.trim(),
        profile: this.draft(),
      });
      this.form.reset(this.toFormValue(this.store.settings()));
      this.toast.success('Perfil salvo. Os modelos de mensagem já usam os novos textos.');
    } catch (error) {
      this.toast.fromError(error);
    }
  }

  protected discard(): void {
    this.form.reset(this.toFormValue(this.store.settings()));
  }

  // ---- Export / import ----

  protected exportProfile(): void {
    const settings = this.store.settings();
    downloadFile(
      'jobtrack-perfil.json',
      buildProfileFile(settings, new Date().toISOString()),
      'application/json;charset=utf-8',
    );
    this.toast.success('Perfil exportado.');
  }

  protected pickFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const imported = parseProfileFile(await readFileAsText(file));
      const current = this.store.settings();
      if (this.form.dirty || !isProfileEmpty(current.profile)) {
        const confirmed = await this.dialogs.confirm({
          title: 'Substituir seu perfil?',
          message: `Os textos do perfil serão trocados pelos de "${file.name}". Candidaturas, contatos e modelos de mensagem não são alterados.`,
          confirmLabel: 'Substituir perfil',
        });
        if (!confirmed) return;
      }
      this.store.updateSettings({
        candidateName: imported.candidateName || current.candidateName,
        profile: imported.profile,
      });
      this.form.reset(this.toFormValue(this.store.settings()));
      this.toast.success('Perfil importado.');
    } catch (error) {
      if (error instanceof ProfileFileError) this.toast.error(error.message);
      else this.toast.fromError(error);
    }
  }
}
